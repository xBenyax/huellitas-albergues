<?php

/* =========================================================
    GESTOR TRASPASO ESTADO
   ========================================================= */

/* =========================================================
   gestor_traspaso_estado.php  (CORREGIDO)
   El ALBERGUE destino gestiona un traspaso que pidió un usuario.
   POST body: { id_traspaso, id_albergue, estado }
     estado: ACEPTADO | RECHAZADO | FINALIZADO

   SOLICITADO -> ACEPTADO   : la mascota (ACTIVA o ADOPTADA) pasa a EN_REGULACION.
                              Sigue siendo del usuario en la BD. Correo 1.
   SOLICITADO -> RECHAZADO  : se rechaza la solicitud; la mascota no cambia.
   ACEPTADO   -> FINALIZADO : la mascota pasa a TRASPASADA, su salud queda
                              EN_OBSERVACION. NO ocupa espacio. Correo 2.
   ACEPTADO   -> RECHAZADO  : la mascota vuelve de EN_REGULACION a ACTIVA
                              y sigue siendo del usuario.
   éxito: { ok:true, correo_enviado, traspaso:{ id_traspaso, estado } }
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
$id_traspaso = (int) ($input['id_traspaso'] ?? 0);
$id_albergue = (int) ($input['id_albergue'] ?? 0);
$estado      = strtoupper(trim($input['estado'] ?? ''));

if (!$id_traspaso || !$id_albergue || !in_array($estado, ['ACEPTADO', 'RECHAZADO', 'FINALIZADO'], true)) {
    fallo($pdo, 400, "Datos inválidos.");
}

$desde = [
    'ACEPTADO'   => ['SOLICITADO'],
    'RECHAZADO'  => ['SOLICITADO', 'ACEPTADO'],
    'FINALIZADO' => ['ACEPTADO'],
];

// Estados de la mascota que pueden iniciar un traspaso.
const ESTADOS_TRASPASABLES = ['ACTIVA', 'ADOPTADA'];

$hoy = (new DateTime('now', new DateTimeZone('America/La_Paz')))->format('Y-m-d');

try {
    $pdo->beginTransaction();

    $st = $pdo->prepare("SELECT * FROM traspaso WHERE id_traspaso = :id FOR UPDATE");
    $st->execute(['id' => $id_traspaso]);
    $t = $st->fetch();

    if (!$t) fallo($pdo, 404, "Traspaso no encontrado.");
    if ((int) $t['id_albergue'] !== $id_albergue) fallo($pdo, 403, "Este traspaso no es de tu albergue.");
    if (empty($t['id_usuario'])) fallo($pdo, 409, "Traspaso antiguo (de albergue a albergue) no soportado.");
    if (!in_array(strtoupper($t['estado']), $desde[$estado], true)) {
        fallo($pdo, 409, "El traspaso está '" . $t['estado'] . "'; no se puede pasar a $estado.");
    }
    $estadoPrevio = strtoupper($t['estado']);

    // La mascota debe seguir siendo del usuario que la entrega.
    $st = $pdo->prepare("SELECT estado, id_usuario FROM mascota WHERE id_mascota = :m FOR UPDATE");
    $st->execute(['m' => $t['id_mascota_origen']]);
    $m = $st->fetch();
    if (!$m || (int) $m['id_usuario'] !== (int) $t['id_usuario']) {
        fallo($pdo, 409, "La mascota ya no pertenece al usuario que solicitó el traspaso.");
    }

    if ($estado === 'ACEPTADO') {
        if (!in_array($m['estado'], ESTADOS_TRASPASABLES, true)) {
            fallo($pdo, 409, "Esta mascota no está disponible para un traspaso (estado actual: " . $m['estado'] . ").");
        }
        // GREATEST evita violar chk_fecha_aceptacion si la solicitud quedó con una fecha posterior (desfase de zona horaria).
        $pdo->prepare("UPDATE traspaso SET estado = 'ACEPTADO', fecha_aceptacion = GREATEST(:f, fecha_solicitud) WHERE id_traspaso = :id")
            ->execute(['f' => $hoy, 'id' => $id_traspaso]);
        $pdo->prepare("UPDATE mascota SET estado = 'EN_REGULACION' WHERE id_mascota = :m")
            ->execute(['m' => $t['id_mascota_origen']]);

    } elseif ($estado === 'RECHAZADO') {
        $pdo->prepare("UPDATE traspaso SET estado = 'RECHAZADO' WHERE id_traspaso = :id")
            ->execute(['id' => $id_traspaso]);
        // Rechazo durante la regulación: la mascota vuelve a ser una mascota normal del usuario.
        if ($estadoPrevio === 'ACEPTADO' && $m['estado'] === 'EN_REGULACION') {
            $pdo->prepare("UPDATE mascota SET estado = 'ACTIVA' WHERE id_mascota = :m")
                ->execute(['m' => $t['id_mascota_origen']]);
        }

    } else { // FINALIZADO
        if ($m['estado'] !== 'EN_REGULACION') fallo($pdo, 409, "La mascota no está en regulación.");
        $pdo->prepare("UPDATE traspaso SET estado = 'FINALIZADO' WHERE id_traspaso = :id")
            ->execute(['id' => $id_traspaso]);
        $pdo->prepare("UPDATE mascota SET estado = 'TRASPASADA' WHERE id_mascota = :m")
            ->execute(['m' => $t['id_mascota_origen']]);

        // Salud: queda "En observación" (se crea la ficha si no existiera).
        $st = $pdo->prepare("SELECT id_salud FROM salud WHERE id_mascota = :m LIMIT 1");
        $st->execute(['m' => $t['id_mascota_origen']]);
        if ($st->fetch()) {
            $pdo->prepare(
                "UPDATE salud SET estado = 'EN_OBSERVACION',
                        tratamientos_vigentes = COALESCE(tratamientos_vigentes, '[]')
                 WHERE id_mascota = :m"
            )->execute(['m' => $t['id_mascota_origen']]);
        } else {
            $pdo->prepare(
                "INSERT INTO salud (id_mascota, estado, tratamientos_vigentes) VALUES (:m, 'EN_OBSERVACION', '[]')"
            )->execute(['m' => $t['id_mascota_origen']]);
        }
    }

    $pdo->commit();

    // ---- Correo al usuario (al aceptar, al finalizar y al rechazar) ----
    $correo_enviado = false;
    try {
        $stInfo = $pdo->prepare(
            "SELECT u.correo, u.nombre_real, m.nombre_mascota, al.nombre AS albergue, al.zona
             FROM traspaso t
             JOIN usuario  u  ON u.id_usuario   = t.id_usuario
             JOIN mascota  m  ON m.id_mascota   = t.id_mascota_origen
             JOIN albergue al ON al.id_albergue = t.id_albergue
             WHERE t.id_traspaso = :id"
        );
        $stInfo->execute(['id' => $id_traspaso]);
        $info = $stInfo->fetch();
        if ($info && !empty($info['correo'])) {
            $e = fn($x) => htmlspecialchars((string) $x, ENT_QUOTES, 'UTF-8');
            $alb = $e($info['albergue']); $mas = $e($info['nombre_mascota']);
            $zona = !empty($info['zona']) ? ' (' . $e($info['zona']) . ')' : '';
            if ($estado === 'ACEPTADO') {
                $asunto = 'Tu solicitud de traspaso fue aceptada 🐾';
                $html = html_correo('¡Buenas noticias, ' . $e($info['nombre_real']) . '!',
                    '<p>El albergue <b>' . $alb . '</b>' . $zona . ' <b style="color:#4E6B44;">aceptó</b> tu solicitud de traspaso de <b>'
                  . $mas . '</b>.</p><p>Por favor, <b>preséntate en el albergue</b> para continuar el proceso. '
                  . 'Mientras el albergue la evalúa, tu mascota queda <b>en regulación</b>.</p>');
            } elseif ($estado === 'RECHAZADO') {
                $asunto = 'Respuesta a tu solicitud de traspaso';
                $detalle = ($estadoPrevio === 'ACEPTADO')
                    ? '<p>Tras evaluar a <b>' . $mas . '</b>, el albergue <b>' . $alb . '</b> <b style="color:#9B3B27;">no pudo recibirla definitivamente</b>.</p>'
                    : '<p>El albergue <b>' . $alb . '</b> <b style="color:#9B3B27;">no pudo aceptar</b> tu solicitud de traspaso de <b>' . $mas . '</b> en esta ocasión.</p>';
                $html = html_correo('Hola, ' . $e($info['nombre_real']),
                    $detalle . '<p><b>' . $mas . '</b> sigue siendo tuya y conserva su perfil en Huellitas. '
                  . 'Si quieres, puedes intentar con otro albergue. 💚</p>');
            } else {
                $asunto = $info['nombre_mascota'] . ' ya pertenece al albergue 💚';
                $html = html_correo('Traspaso completado, ' . $e($info['nombre_real']),
                    '<p>El albergue <b>' . $alb . '</b> aceptó definitivamente a <b>' . $mas . '</b>.</p>'
                  . '<p>Desde ahora <b>' . $mas . '</b> pertenece al albergue y su gestión pasa a ser de ellos. '
                  . 'Gracias por darle un buen lugar. 🐾</p>');
            }
            $correo_enviado = enviar_correo($info['correo'], $asunto, $html);
        }
    } catch (\Throwable $mailErr) {
        error_log("gestor_traspaso_estado.php (correo): " . $mailErr->getMessage());
    }

    echo json_encode([
        "ok" => true,
        "correo_enviado" => $correo_enviado,
        "traspaso" => ["id_traspaso" => $id_traspaso, "estado" => $estado],
    ]);

} catch (\Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log("gestor_traspaso_estado.php: " . $e->getMessage());
    http_response_code(500);
    // DEBUG TEMPORAL: quitar "debug" antes de producción.
    echo json_encode(["ok" => false, "mensaje" => "No se pudo actualizar el traspaso.", "debug" => $e->getMessage()]);
}
