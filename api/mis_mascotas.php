<?php
/* =========================================================
   CONSULTA DE MASCOTAS DEL USUARIO
   ========================================================= */

ini_set('display_errors', 0);
error_reporting(0);

header('Content-Type: application/json; charset=utf-8');
require_once 'conexion.php';

function edadTexto($edad) {
    $edad = (int) $edad;
    return $edad === 1 ? "1 año" : "$edad años";
}

$id_usuario = isset($_GET['id_usuario']) ? (int) $_GET['id_usuario'] : 0;
if (!$id_usuario) {
    http_response_code(400);
    echo json_encode(["ok" => false, "mensaje" => "Falta id_usuario."]);
    exit;
}

try {
    $stmt = $pdo->prepare(
        "SELECT m.id_mascota, m.nombre_mascota, m.foto, m.especie, m.edad, m.genero, m.estado,
                t.estado AS traspaso_estado, t.fecha_aceptacion,
                a.nombre AS albergue_nombre, a.zona AS albergue_zona
         FROM mascota m
         LEFT JOIN traspaso t ON t.id_traspaso = (
                SELECT MAX(t2.id_traspaso) FROM traspaso t2
                WHERE t2.id_mascota_origen = m.id_mascota AND t2.estado IN ('ACEPTADO','FINALIZADO'))
         LEFT JOIN albergue a ON a.id_albergue = t.id_albergue
         WHERE m.id_usuario = :id_usuario
         ORDER BY m.id_mascota ASC"
    );
    $stmt->execute(['id_usuario' => $id_usuario]);
    $rows = $stmt->fetchAll();

    $gestionadas = ['EN_REGULACION', 'TRASPASADA', 'EN_ADOPCION', 'SEGUIMIENTO'];

    $mascotas = array_map(function ($r) use ($gestionadas) {
        $traspaso = null;
        if (in_array($r['estado'], $gestionadas, true) && !empty($r['traspaso_estado'])) {
            $traspaso = [
                "en_regulacion"    => $r['estado'] === 'EN_REGULACION',
                "fecha_aceptacion" => $r['fecha_aceptacion'],
                "albergue_nombre"  => $r['albergue_nombre'],
                "albergue_zona"    => $r['albergue_zona'],
            ];
        }
        return [
            "id_mascota"     => (int) $r['id_mascota'],
            "nombre_mascota" => $r['nombre_mascota'],
            "foto"           => $r['foto'] ?? null,
            "especie"        => strtolower($r['especie']),
            "edad"           => edadTexto($r['edad']),
            "genero"         => strtolower($r['genero']),
            "estado"         => $r['estado'],
            "traspaso"       => $traspaso,
        ];
    }, $rows);

    echo json_encode(["ok" => true, "mascotas" => $mascotas]);

} catch (\PDOException $e) {
    error_log("mis_mascotas.php: " . $e->getMessage());
    echo json_encode(["ok" => true, "mascotas" => []]);
}
