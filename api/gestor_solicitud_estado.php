<?php
/* =========================================================
    GESTOR SOLICITUD ESTADO
   ========================================================= */
   
    /* =========================================================
   - APROBADA  = el albergue acepta la solicitud -> ENTREVISTA.
                 La mascota pasa a adopcion.estado = EN_PROCESO (sin fechas todavía).
                 Las demás solicitudes quedan PENDIENTE en espera.
                 Las fechas de seguimiento se guardan después, al CONFIRMAR la
                 adopción (ver gestor_adopcion_seguimiento.php).
   - RECHAZADA = solo rechaza esa solicitud pendiente.
   éxito: { ok:true, correo_enviado, solicitud:{...} }
   ========================================================= */

ini_set('display_errors', 0);
error_reporting(0);

header('Content-Type: application/json; charset=utf-8');
require_once 'conexion.php';
require_once 'enviar_correo.php';

function fallo($pdo, $code, $msg) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    http_response_code($code);
    echo json_encode(["ok" => false, "mensaje" => $msg]);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);

$id_solicitud = isset($input['id_solicitud']) ? (int) $input['id_solicitud'] : 0;
$id_albergue  = isset($input['id_albergue'])  ? (int) $input['id_albergue']  : 0;
$estado       = strtoupper(trim($input['estado'] ?? ''));

if (!$id_solicitud || !in_array($estado, ['APROBADA', 'RECHAZADA'])) {
    fallo($pdo, 400, "Datos inválidos.");
}

try {
    $pdo->beginTransaction();

    // Bloqueamos solicitud + adopción para que dos clics seguidos no aprueben a dos personas.
    $stmtSol = $pdo->prepare(
        "SELECT s.id_solicitud, s.estado, s.id_adopcion,
                a.estado AS adopcion_estado, a.id_albergue
         FROM solicitud_adopcion s
         JOIN adopcion a ON a.id_adopcion = s.id_adopcion
         WHERE s.id_solicitud = :id FOR UPDATE"
    );
    $stmtSol->execute(['id' => $id_solicitud]);
    $solicitud = $stmtSol->fetch();

    if (!$solicitud) fallo($pdo, 404, "Solicitud no encontrada.");
    if ($id_albergue && (int) $solicitud['id_albergue'] !== $id_albergue) {
        fallo($pdo, 403, "Esta solicitud no es de tu albergue.");
    }
    // Solo se puede resolver una solicitud pendiente (evita correos duplicados).
    if ($solicitud['estado'] !== 'PENDIENTE') {
        fallo($pdo, 409, "Esta solicitud ya fue resuelta.");
    }

    if ($estado === 'APROBADA') {
        // Solo un adoptante a la vez por mascota.
        if ($solicitud['adopcion_estado'] !== 'DISPONIBLE') {
            fallo($pdo, 409, "Esta mascota ya tiene un adoptante en entrevista o seguimiento. La solicitud queda en espera.");
        }
        $pdo->prepare("UPDATE solicitud_adopcion SET estado = 'APROBADA' WHERE id_solicitud = :id")
            ->execute(['id' => $id_solicitud]);
        $pdo->prepare("UPDATE adopcion SET estado = 'EN_PROCESO' WHERE id_adopcion = :id")
            ->execute(['id' => $solicitud['id_adopcion']]);
    } else {
        $pdo->prepare("UPDATE solicitud_adopcion SET estado = 'RECHAZADA' WHERE id_solicitud = :id")
            ->execute(['id' => $id_solicitud]);
    }

    $pdo->commit();

    // Correo al adoptante (si falla, la decisión del albergue ya quedó guardada).
    $correo_enviado = false;
    try {
        $stInfo = $pdo->prepare(
            "SELECT u.correo, u.nombre_real, m.nombre_mascota, al.nombre AS albergue
             FROM solicitud_adopcion s
             JOIN usuario  u  ON u.id_usuario   = s.id_usuario
             JOIN adopcion a  ON a.id_adopcion  = s.id_adopcion
             JOIN mascota  m  ON m.id_mascota   = a.id_mascota
             JOIN albergue al ON al.id_albergue = a.id_albergue
             WHERE s.id_solicitud = :id"
        );
        $stInfo->execute(['id' => $id_solicitud]);
        $info = $stInfo->fetch();
        if ($info && !empty($info['correo'])) {
            $e = fn($t) => htmlspecialchars($t, ENT_QUOTES, 'UTF-8');
            if ($estado === 'APROBADA') {
                $asunto = '¡Tu solicitud de adopción fue aceptada! 🐾';
                $html = html_correo('¡Buenas noticias, ' . $e($info['nombre_real']) . '!',
                    '<p>El albergue <b>' . $e($info['albergue']) . '</b> <b style="color:#4E6B44;">aceptó</b> tu solicitud de adopción de <b>'
                  . $e($info['nombre_mascota']) . '</b>.</p><p>Ahora sigue una <b>entrevista</b>: el albergue se pondrá en contacto contigo para coordinarla.</p>');
            } else {
                $asunto = 'Respuesta a tu solicitud de adopción';
                $html = html_correo('Hola, ' . $e($info['nombre_real']),
                    '<p>El albergue <b>' . $e($info['albergue']) . '</b> <b style="color:#9B3B27;">no pudo aceptar</b> tu solicitud de adopción de <b>'
                  . $e($info['nombre_mascota']) . '</b> en esta ocasión.</p><p>No te desanimes: hay muchas huellitas esperando un hogar en Huellitas. 💚</p>');
            }
            $correo_enviado = enviar_correo($info['correo'], $asunto, $html);
        }
    } catch (\Throwable $mailErr) {
        error_log("gestor_solicitud_estado.php (correo): " . $mailErr->getMessage());
    }

    echo json_encode([
        "ok" => true,
        "correo_enviado" => $correo_enviado,
        "solicitud" => [
            "id_solicitud" => $id_solicitud,
            "estado"       => $estado,
        ]
    ]);

} catch (\PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log("gestor_solicitud_estado.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["ok" => false, "mensaje" => "No se pudo actualizar la solicitud."]);
}
