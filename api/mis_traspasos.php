<?php
/* =========================================================
    CONSULTA DE TRASPASOS DEL USUARIO
   ========================================================= */

ini_set('display_errors', 0);
error_reporting(0);

header('Content-Type: application/json; charset=utf-8');
require_once 'conexion.php';

$id_usuario = isset($_GET['id_usuario']) ? (int) $_GET['id_usuario'] : 0;
if (!$id_usuario) {
    http_response_code(400);
    echo json_encode(["ok" => false, "mensaje" => "Falta id_usuario."]);
    exit;
}

try {
    $stmt = $pdo->prepare(
        "SELECT t.id_traspaso, t.estado, t.fecha_solicitud, t.fecha_aceptacion,
                m.id_mascota, m.nombre_mascota AS mascota,
                a.nombre AS albergue_nombre, a.zona AS albergue_zona
         FROM traspaso t
         JOIN mascota m  ON m.id_mascota  = t.id_mascota_origen
         JOIN albergue a ON a.id_albergue = t.id_albergue
         WHERE t.id_usuario = :id_usuario
         ORDER BY t.id_traspaso DESC"
    );
    $stmt->execute(['id_usuario' => $id_usuario]);

    $traspasos = array_map(function ($r) {
        return [
            "id_traspaso"      => (int) $r['id_traspaso'],
            "id_mascota"       => (int) $r['id_mascota'],
            "mascota"          => $r['mascota'],
            "albergue_nombre"  => $r['albergue_nombre'],
            "albergue_zona"    => $r['albergue_zona'],
            "estado"           => $r['estado'],
            "fecha_solicitud"  => $r['fecha_solicitud'],
            "fecha_aceptacion" => $r['fecha_aceptacion'],
        ];
    }, $stmt->fetchAll());

    echo json_encode(["ok" => true, "traspasos" => $traspasos]);

} catch (\PDOException $e) {
    error_log("mis_traspasos.php: " . $e->getMessage());
    http_response_code(500);
    // DEBUG TEMPORAL: quitar "debug" antes de producción.
    echo json_encode(["ok" => false, "mensaje" => "No se pudieron cargar los traspasos.", "debug" => $e->getMessage()]);
}
