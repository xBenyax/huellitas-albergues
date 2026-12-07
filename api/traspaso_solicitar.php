<?php
/* =========================================================
   SOLICITUD DE TRASPASO
   ========================================================= */

ini_set('display_errors', 0);
error_reporting(0);

header('Content-Type: application/json; charset=utf-8');
require_once 'conexion.php';

function fallo($code, $msg) {
    http_response_code($code);
    echo json_encode(["ok" => false, "mensaje" => $msg]);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);

$id_usuario  = isset($input['id_usuario'])          ? (int) $input['id_usuario']          : 0;
$id_mascota  = isset($input['id_mascota'])          ? (int) $input['id_mascota']          : 0;
$id_albergue = isset($input['id_albergue_destino']) ? (int) $input['id_albergue_destino'] : 0;

if (!$id_usuario || !$id_mascota || !$id_albergue) {
    fallo(400, "Faltan datos obligatorios.");
}

try {
    // La mascota debe ser del usuario y estar libre
    $st = $pdo->prepare("SELECT estado FROM mascota WHERE id_mascota = :m AND id_usuario = :u");
    $st->execute(['m' => $id_mascota, 'u' => $id_usuario]);
    $mascota = $st->fetch();
    if (!$mascota) fallo(403, "Esa mascota no te pertenece.");
    if (!in_array($mascota['estado'], ['ACTIVA', 'ADOPTADA'], true)) {
        fallo(409, "Esa mascota no se puede traspasar en su estado actual.");
    }

    // El albergue debe existir.
    $st = $pdo->prepare("SELECT 1 FROM albergue WHERE id_albergue = :a");
    $st->execute(['a' => $id_albergue]);
    if (!$st->fetch()) fallo(404, "El albergue no existe.");

    // Sin traspasos activos duplicados para la misma mascota
    $st = $pdo->prepare(
        "SELECT 1 FROM traspaso
         WHERE id_mascota_origen = :m AND estado IN ('SOLICITADO','ACEPTADO')"
    );
    $st->execute(['m' => $id_mascota]);
    if ($st->fetch()) fallo(409, "Esa mascota ya tiene un traspaso en curso.");

    // Fecha de La Paz (CURDATE() usa la hora del servidor MySQL, que puede ir adelantada).
    $hoy = (new DateTime('now', new DateTimeZone('America/La_Paz')))->format('Y-m-d');

    $pdo->prepare(
        "INSERT INTO traspaso (fecha_solicitud, estado, id_mascota_origen, id_albergue, id_usuario)
         VALUES (:hoy, 'SOLICITADO', :m, :a, :u)"
    )->execute(['hoy' => $hoy, 'm' => $id_mascota, 'a' => $id_albergue, 'u' => $id_usuario]);

    echo json_encode([
        "ok" => true,
        "traspaso" => ["id_traspaso" => (int) $pdo->lastInsertId(), "estado" => "SOLICITADO"]
    ]);

} catch (\PDOException $e) {
    error_log("traspaso_solicitar.php: " . $e->getMessage());
    http_response_code(500);
    // DEBUG TEMPORAL: quitar "debug" antes de producción
    echo json_encode(["ok" => false, "mensaje" => "No se pudo solicitar el traspaso.", "debug" => $e->getMessage()]);
}
