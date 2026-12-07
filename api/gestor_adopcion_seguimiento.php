<?php
/*  =========================================================
    GESTOR DE ADOPCION Y SEGUIMIENTO (ALBERGUE)
    ========================================================= */

   /*POST body: { id_solicitud, id_albergue, accion }

   FASE ENTREVISTA (solicitud APROBADA, adopcion EN_PROCESO, sin fecha_fin_seguimiento):
     CONFIRMAR_ADOPCION  -> inicia el seguimiento de 1 mes:
                            adopcion.fecha_aprobacion = fecha_inicio_seguimiento = hoy
                            adopcion.fecha_fin_seguimiento = hoy + 1 mes
                            mascota.estado = SEGUIMIENTO            (correo: "ven a recogerla")
     RECHAZAR_ENTREVISTA -> solicitud RECHAZADA, la mascota vuelve a DISPONIBLE

   FASE SEGUIMIENTO (con fecha_fin_seguimiento; solo desde que llega esa fecha):
     ADOPTAR             -> mascota.estado = ADOPTADA, id_usuario = adoptante,
                            sale de mascota_rescatada (libera su espacio),
                            adopcion.estado = ADOPTADA,
                            las demás solicitudes PENDIENTE -> RECHAZADA (sin correo)
     RECHAZAR_ADOPCION   -> solicitud RECHAZADA, la mascota vuelve a DISPONIBLE
                            (reaparece la lista de solicitudes y se repite el ciclo)

   Las fechas se calculan con la zona horaria de La Paz.
   éxito: { ok:true, accion, correo_enviado, fecha_fin_seguimiento? } */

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
$id_solicitud = (int) ($input['id_solicitud'] ?? 0);
$id_albergue  = (int) ($input['id_albergue'] ?? 0);
$accion       = strtoupper(trim($input['accion'] ?? ''));

$ACCIONES = ['CONFIRMAR_ADOPCION', 'RECHAZAR_ENTREVISTA', 'ADOPTAR', 'RECHAZAR_ADOPCION'];
if (!$id_solicitud || !$id_albergue || !in_array($accion, $ACCIONES, true)) {
    fallo($pdo, 400, "Datos inválidos.");
}

$tz  = new DateTimeZone('America/La_Paz');
$hoy = (new DateTime('now', $tz))->format('Y-m-d');
$fmt = fn($f) => (new DateTime($f, $tz))->format('d/m/Y');

$fecha_fin_nueva = null;

try {
    $pdo->beginTransaction();

    $st = $pdo->prepare(
        "SELECT s.id_solicitud, s.estado AS sol_estado, s.id_usuario, s.id_adopcion,
                a.estado AS ad_estado, a.id_mascota, a.id_albergue, a.fecha_fin_seguimiento
         FROM solicitud_adopcion s
         JOIN adopcion a ON a.id_adopcion = s.id_adopcion
         WHERE s.id_solicitud = :id FOR UPDATE"
    );
    $st->execute(['id' => $id_solicitud]);
    $r = $st->fetch();

    if (!$r) fallo($pdo, 404, "Solicitud no encontrada.");
    if ((int) $r['id_albergue'] !== $id_albergue) fallo($pdo, 403, "Esta adopción no es de tu albergue.");
    if ($r['sol_estado'] !== 'APROBADA' || $r['ad_estado'] !== 'EN_PROCESO') {
        fallo($pdo, 409, "Esta adopción ya no está en entrevista ni en seguimiento.");
    }

    $enSeguimiento = !empty($r['fecha_fin_seguimiento']);

    if (in_array($accion, ['CONFIRMAR_ADOPCION', 'RECHAZAR_ENTREVISTA'], true) && $enSeguimiento) {
        fallo($pdo, 409, "Esta adopción ya está en seguimiento.");
    }
    if (in_array($accion, ['ADOPTAR', 'RECHAZAR_ADOPCION'], true)) {
        if (!$enSeguimiento) fallo($pdo, 409, "Primero debes confirmar la adopción para iniciar el seguimiento.");
        if ($hoy < $r['fecha_fin_seguimiento']) {
            fallo($pdo, 409, "El seguimiento termina el " . $fmt($r['fecha_fin_seguimiento']) . ". Hasta entonces no puedes decidir.");
        }
    }

    $volverADisponible = function () use ($pdo, $r, $id_solicitud) {
        $pdo->prepare("UPDATE solicitud_adopcion SET estado = 'RECHAZADA' WHERE id_solicitud = :id")
            ->execute(['id' => $id_solicitud]);
        $pdo->prepare(
            "UPDATE adopcion SET estado = 'DISPONIBLE', fecha_aprobacion = NULL,
                    fecha_inicio_seguimiento = NULL, fecha_fin_seguimiento = NULL
             WHERE id_adopcion = :id"
        )->execute(['id' => $r['id_adopcion']]);
        $pdo->prepare("UPDATE mascota SET estado = 'EN_ADOPCION' WHERE id_mascota = :id")
            ->execute(['id' => $r['id_mascota']]);
    };

    if ($accion === 'CONFIRMAR_ADOPCION') {
        $fecha_fin_nueva = (new DateTime($hoy, $tz))->modify('+1 month')->format('Y-m-d');
        // OJO: con prepares nativos no se puede repetir un mismo :nombre, por eso h1/h2.
        $pdo->prepare(
            "UPDATE adopcion SET fecha_aprobacion = :h1, fecha_inicio_seguimiento = :h2,
                    fecha_fin_seguimiento = :fin
             WHERE id_adopcion = :id"
        )->execute(['h1' => $hoy, 'h2' => $hoy, 'fin' => $fecha_fin_nueva, 'id' => $r['id_adopcion']]);
        $pdo->prepare("UPDATE mascota SET estado = 'SEGUIMIENTO' WHERE id_mascota = :id")
            ->execute(['id' => $r['id_mascota']]);

    } elseif ($accion === 'RECHAZAR_ENTREVISTA' || $accion === 'RECHAZAR_ADOPCION') {
        $volverADisponible();

    } else { // ADOPTAR
        $pdo->prepare("UPDATE mascota SET estado = 'ADOPTADA', id_usuario = :u WHERE id_mascota = :m")
            ->execute(['u' => $r['id_usuario'], 'm' => $r['id_mascota']]);
        // Deja de ser del albergue: se libera su espacio.
        $pdo->prepare("DELETE FROM mascota_rescatada WHERE id_mascota = :m")
            ->execute(['m' => $r['id_mascota']]);
        $pdo->prepare("UPDATE adopcion SET estado = 'ADOPTADA' WHERE id_adopcion = :id")
            ->execute(['id' => $r['id_adopcion']]);
        // Los demás interesados quedan como rechazados (siguen viéndolo en "Mis solicitudes").
        $pdo->prepare(
            "UPDATE solicitud_adopcion SET estado = 'RECHAZADA'
             WHERE id_adopcion = :a AND id_solicitud <> :s AND estado = 'PENDIENTE'"
        )->execute(['a' => $r['id_adopcion'], 's' => $id_solicitud]);
    }

    $pdo->commit();

    //Correo al adoptante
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
            $alb = $e($info['albergue']); $mas = $e($info['nombre_mascota']); $nom = $e($info['nombre_real']);

            if ($accion === 'CONFIRMAR_ADOPCION') {
                $asunto = '¡Ya puedes recoger a ' . $info['nombre_mascota'] . '! 🐾';
                $html = html_correo('¡Adopción confirmada, ' . $nom . '!',
                    '<p>El albergue <b>' . $alb . '</b> <b style="color:#4E6B44;">confirmó</b> tu adopción de <b>' . $mas . '</b>.</p>'
                  . '<p>Ya puedes ir a recogerla. Comienza un <b>período de seguimiento de 1 mes</b> (hasta el '
                  . $fmt($fecha_fin_nueva) . '), y al terminar el albergue confirmará la adopción definitiva.</p>');
            } elseif ($accion === 'ADOPTAR') {
                $asunto = '¡Adopción definitiva confirmada! 💚';
                $html = html_correo('¡Felicidades, ' . $nom . '!',
                    '<p>El seguimiento terminó y el albergue <b>' . $alb . '</b> <b style="color:#4E6B44;">confirmó</b> la adopción de <b>'
                  . $mas . '</b>. Ahora es oficialmente parte de tu familia. 🐾</p>');
            } elseif ($accion === 'RECHAZAR_ADOPCION') {
                $asunto = 'Resultado del seguimiento de adopción';
                $html = html_correo('Hola, ' . $nom,
                    '<p>Tras el período de seguimiento, el albergue <b>' . $alb . '</b> <b style="color:#9B3B27;">no pudo confirmar</b> la adopción de <b>'
                  . $mas . '</b>.</p><p>Gracias por tu interés: hay muchas huellitas esperando un hogar en Huellitas. 💚</p>');
            } else { // RECHAZAR_ENTREVISTA
                $asunto = 'Respuesta a tu solicitud de adopción';
                $html = html_correo('Hola, ' . $nom,
                    '<p>Después de la entrevista, el albergue <b>' . $alb . '</b> <b style="color:#9B3B27;">no pudo continuar</b> con la adopción de <b>'
                  . $mas . '</b> en esta ocasión.</p><p>No te desanimes: hay muchas huellitas esperando un hogar en Huellitas. 💚</p>');
            }
            $correo_enviado = enviar_correo($info['correo'], $asunto, $html);
        }
    } catch (\Throwable $mailErr) {
        error_log("gestor_adopcion_seguimiento.php (correo): " . $mailErr->getMessage());
    }

    echo json_encode([
        "ok" => true,
        "accion" => $accion,
        "correo_enviado" => $correo_enviado,
        "fecha_fin_seguimiento" => $fecha_fin_nueva,
    ]);

} catch (\Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    error_log("gestor_adopcion_seguimiento.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["ok" => false, "mensaje" => "No se pudo completar la operación de seguimiento."]);
}
