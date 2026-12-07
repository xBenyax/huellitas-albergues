<?php

/* =========================================================
   CONSULTA DE SOLICITUDES DEL USUARIO
   ========================================================= */

ini_set('display_errors', 0);
error_reporting(0);
header('Content-Type: application/json; charset=utf-8');
require_once 'conexion.php';

$id = isset($_GET['id_usuario']) ? (int)$_GET['id_usuario'] : 0;
if (!$id) { http_response_code(400); echo json_encode(['ok' => false, 'mensaje' => 'Falta el usuario.']); exit; }

try {
    $st = $pdo->prepare(
        "SELECT s.id_solicitud, s.estado, s.fecha_solicitud,
                m.id_mascota, m.nombre_mascota, m.foto, LOWER(m.especie) AS especie,
                COALESCE(al.nombre, 'Usuario particular') AS albergue,
                a.estado AS adopcion_estado, a.fecha_fin_seguimiento
         FROM solicitud_adopcion s
         JOIN adopcion a  ON a.id_adopcion  = s.id_adopcion
         JOIN mascota  m  ON m.id_mascota   = a.id_mascota
         LEFT JOIN albergue al ON al.id_albergue = a.id_albergue
         WHERE s.id_usuario = :u
         ORDER BY s.id_solicitud DESC"
    );
    $st->execute(['u' => $id]);

    // fase (solo para solicitudes APROBADAS): ENTREVISTA | SEGUIMIENTO | ADOPTADA
    $filas = array_map(function ($r) {
        $fase = null;
        if ($r['estado'] === 'APROBADA') {
            if ($r['adopcion_estado'] === 'ADOPTADA')           $fase = 'ADOPTADA';
            elseif (!empty($r['fecha_fin_seguimiento']))        $fase = 'SEGUIMIENTO';
            else                                                $fase = 'ENTREVISTA';
        }
        $r['fase'] = $fase;
        return $r;
    }, $st->fetchAll());
    echo json_encode(['ok' => true, 'solicitudes' => $filas]);
} catch (\PDOException $e) {
    error_log('mis_solicitudes.php: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['ok' => false, 'mensaje' => 'No se pudieron cargar tus solicitudes.']);
}
