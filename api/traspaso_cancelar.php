<?php
/* =========================================================
    CANCELACIÓN DE TRASPASO
   ========================================================= */

ini_set('display_errors', 0);
error_reporting(0);

header('Content-Type: application/json; charset=utf-8');
require_once 'conexion.php';

$input = json_decode(file_get_contents('php://input'), true);

$id_traspaso = isset($input['id_traspaso']) ? (int) $input['id_traspaso'] : 0;
$id_usuario  = isset($input['id_usuario'])  ? (int) $input['id_usuario']  : 0;

if (!$id_traspaso || !$id_usuario) {
    http_response_code(400);
    echo json_encode(["ok" => false, "mensaje" => "Faltan datos obligatorios."]);
    exit;
}

try {
    $stmt = $pdo->prepare(
        "UPDATE traspaso SET estado = 'CANCELADO'
         WHERE id_traspaso = :t AND id_usuario = :u AND estado = 'SOLICITADO'"
    );
    $stmt->execute(['t' => $id_traspaso, 'u' => $id_usuario]);

    if ($stmt->rowCount() === 0) {
        http_response_code(409);
        echo json_encode(["ok" => false, "mensaje" => "Solo puedes cancelar traspasos que aún están en proceso."]);
        exit;
    }

    echo json_encode(["ok" => true]);

} catch (\PDOException $e) {
    error_log("traspaso_cancelar.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["ok" => false, "mensaje" => "No se pudo cancelar el traspaso.", "debug" => $e->getMessage()]);
}
