<?php
/* =========================================================
   GESTOR PANEL DE CONTROL (ALBERGUE)
   ========================================================= */

ini_set('display_errors', 0);
error_reporting(0);

header('Content-Type: application/json; charset=utf-8');
require_once 'conexion.php';

const ESTADO_TEXTO = [
    'ACTIVA'         => 'Activa',
    'TRASPASADA'     => 'Traspasada',
    'EN_REGULACION'  => 'En regulación',
    'EN_ADOPCION'    => 'En adopción',
    'SEGUIMIENTO'    => 'En seguimiento',
    'ADOPTADA'       => 'Adoptada',
];

function edadTexto($edad) {
    $edad = (int) $edad;
    return $edad === 1 ? "1 año" : "$edad años";
}

$id_albergue = isset($_GET['id_albergue']) ? (int) $_GET['id_albergue'] : 0;
if (!$id_albergue) {
    http_response_code(400);
    echo json_encode(["ok" => false, "mensaje" => "Falta id_albergue."]);
    exit;
}

try {
    $stmtAlb = $pdo->prepare("SELECT id_albergue, nombre, zona FROM albergue WHERE id_albergue = :id");
    $stmtAlb->execute(['id' => $id_albergue]);
    $albergue = $stmtAlb->fetch();
    if (!$albergue) {
        http_response_code(404);
        echo json_encode(["ok" => false, "mensaje" => "Albergue no encontrado."]);
        exit;
    }

    // Animales del albergue (via mascota_rescatada), con su adopción actual si tiene
    $stmtAnimales = $pdo->prepare(
        "SELECT m.id_mascota, m.nombre_mascota, m.foto, m.especie, m.edad, m.genero, m.estado,
                a.id_adopcion, a.estado AS adopcion_estado, a.descripcion AS adopcion_descripcion,
                s.id_salud, s.tratamientos_vigentes,
                EXISTS(SELECT 1 FROM traspaso t
                       WHERE t.id_mascota_origen = m.id_mascota
                         AND t.id_albergue = r.id_albergue
                         AND t.estado = 'FINALIZADO') AS es_traspasada
         FROM mascota_rescatada r
         JOIN mascota m ON m.id_mascota = r.id_mascota
         LEFT JOIN adopcion a ON a.id_mascota = m.id_mascota
         LEFT JOIN salud s ON s.id_mascota = m.id_mascota
         WHERE r.id_albergue = :id_albergue AND m.estado <> 'ADOPTADA'
         ORDER BY m.id_mascota DESC"
    );
    $stmtAnimales->execute(['id_albergue' => $id_albergue]);
    $animales = $stmtAnimales->fetchAll();

    // Mascotas entregadas por usuarios: EN_REGULACION (traspaso ACEPTADO) o
    // TRASPASADAS (traspaso FINALIZADO). No ocupan espacio, por eso no están en mascota_rescatada
    $stmtTrasp = $pdo->prepare(
        "SELECT m.id_mascota, m.nombre_mascota, m.foto, m.especie, m.edad, m.genero, m.estado,
                a.id_adopcion, a.estado AS adopcion_estado, a.descripcion AS adopcion_descripcion,
                s.id_salud, s.tratamientos_vigentes,
                t.id_traspaso, t.estado AS traspaso_estado, t.fecha_aceptacion,
                u.nombre_real AS usuario_nombre,
                1 AS es_traspasada
         FROM traspaso t
         JOIN mascota m ON m.id_mascota = t.id_mascota_origen
         LEFT JOIN usuario u ON u.id_usuario = t.id_usuario
         LEFT JOIN adopcion a ON a.id_mascota = m.id_mascota
         LEFT JOIN salud s ON s.id_mascota = m.id_mascota
         WHERE t.id_albergue = :id_albergue
           AND t.id_usuario IS NOT NULL
           AND ( (t.estado = 'ACEPTADO'   AND m.estado = 'EN_REGULACION')
              OR (t.estado = 'FINALIZADO' AND m.estado <> 'ADOPTADA') )
         ORDER BY t.id_traspaso DESC"
    );
    $stmtTrasp->execute(['id_albergue' => $id_albergue]);
    $yaListadas = array_flip(array_column($animales, 'id_mascota'));
    foreach ($stmtTrasp->fetchAll() as $row) {
        if (isset($yaListadas[$row['id_mascota']])) continue;
        $yaListadas[$row['id_mascota']] = true;
        $animales[] = $row;
    }

    $formatAnimal = function ($row) {
        $a = [
            "id_mascota"     => (int) $row['id_mascota'],
            "nombre_mascota" => $row['nombre_mascota'],
            "foto"           => $row['foto'],
            "especie"        => strtolower($row['especie']),
            "edad"           => edadTexto($row['edad']),
            "genero"         => strtolower($row['genero']),
            "estado"         => $row['estado'],
            "estado_texto"   => ESTADO_TEXTO[$row['estado']] ?? $row['estado'],
            "adopcion"       => null,
            "salud"          => $row['id_salud'] ? [
                "id_salud"              => (int) $row['id_salud'],
                "tratamientos_vigentes" => $row['tratamientos_vigentes'],
            ] : null,
        ];
        if (!empty($row['id_adopcion'])) {
            $a['adopcion'] = [
                "id_adopcion" => (int) $row['id_adopcion'],
                "estado"      => $row['adopcion_estado'],
                "descripcion" => $row['adopcion_descripcion'],
            ];
        }
        // Objeto que usa el front para pintar la tarjeta amarilla (en regulación)
        if (isset($row['traspaso_estado'])) {
            $a['traspaso'] = [
                "id_traspaso"      => (int) $row['id_traspaso'],
                "en_regulacion"    => $row['traspaso_estado'] === 'ACEPTADO',
                "fecha_aceptacion" => $row['fecha_aceptacion'],
                "usuario"          => $row['usuario_nombre'],
            ];
        }
        return $a;
    };

    $propios     = array_filter($animales, fn($r) => !(int) $r['es_traspasada']);
    $traspasadas = array_filter($animales, fn($r) => (int) $r['es_traspasada']);

    $perros = array_values(array_map($formatAnimal, array_filter($propios, fn($r) => $r['especie'] === 'PERRO')));
    $gatos  = array_values(array_map($formatAnimal, array_filter($propios, fn($r) => $r['especie'] === 'GATO')));
    $perros_traspasados = array_values(array_map($formatAnimal, array_filter($traspasadas, fn($r) => $r['especie'] === 'PERRO')));
    $gatos_traspasados  = array_values(array_map($formatAnimal, array_filter($traspasadas, fn($r) => $r['especie'] === 'GATO')));

    $hoy = (new DateTime('now', new DateTimeZone('America/La_Paz')))->format('Y-m-d');

    // Solicitudes PENDIENTES (las aprobadas pasan a Seguimiento; las rechazadas ya no se muestran)
    // en_espera = la mascota ya tiene un adoptante en entrevista/seguimiento
    $stmtSol = $pdo->prepare(
        "SELECT s.id_solicitud, s.estado, s.fecha_solicitud, s.id_adopcion,
                m.nombre_mascota, u.nombre_real, a.estado AS adopcion_estado
         FROM solicitud_adopcion s
         JOIN adopcion a ON a.id_adopcion = s.id_adopcion
         JOIN mascota m ON m.id_mascota = a.id_mascota
         JOIN usuario u ON u.id_usuario = s.id_usuario
         WHERE a.id_albergue = :id_albergue AND s.estado = 'PENDIENTE'
         ORDER BY s.fecha_solicitud DESC, s.id_solicitud DESC"
    );
    $stmtSol->execute(['id_albergue' => $id_albergue]);
    $solicitudes = array_map(fn($r) => [
        "id_solicitud"    => (int) $r['id_solicitud'],
        "estado"          => $r['estado'],
        "fecha_solicitud" => $r['fecha_solicitud'],
        "id_adopcion"     => (int) $r['id_adopcion'],
        "mascota"         => $r['nombre_mascota'],
        "usuario"         => $r['nombre_real'],
        "en_espera"       => $r['adopcion_estado'] !== 'DISPONIBLE',
    ], $stmtSol->fetchAll());

    // Seguimiento: mascotas con un adoptante aceptado (entrevista) o ya confirmado (1 mes)
    // Sin fecha_fin_seguimiento = ENTREVISTA; con fecha = SEGUIMIENTO.
    $stmtSeg = $pdo->prepare(
        "SELECT a.id_adopcion, a.fecha_fin_seguimiento,
                m.id_mascota, m.nombre_mascota, m.foto, m.especie,
                s.id_solicitud, s.fecha_solicitud, u.nombre_real
         FROM adopcion a
         JOIN mascota m ON m.id_mascota = a.id_mascota
         JOIN solicitud_adopcion s ON s.id_adopcion = a.id_adopcion AND s.estado = 'APROBADA'
         JOIN usuario u ON u.id_usuario = s.id_usuario
         WHERE a.id_albergue = :id_albergue AND a.estado = 'EN_PROCESO'
         ORDER BY a.fecha_fin_seguimiento IS NOT NULL, a.fecha_fin_seguimiento ASC, s.id_solicitud DESC"
    );
    $stmtSeg->execute(['id_albergue' => $id_albergue]);
    $seguimiento = array_map(function ($r) use ($hoy) {
        $enSeg = !empty($r['fecha_fin_seguimiento']);
        return [
            "id_adopcion"           => (int) $r['id_adopcion'],
            "id_solicitud"          => (int) $r['id_solicitud'],
            "id_mascota"            => (int) $r['id_mascota'],
            "nombre_mascota"        => $r['nombre_mascota'],
            "foto"                  => $r['foto'],
            "especie"               => strtolower($r['especie']),
            "usuario"               => $r['nombre_real'],
            "fecha_solicitud"       => $r['fecha_solicitud'],
            "fase"                  => $enSeg ? 'SEGUIMIENTO' : 'ENTREVISTA',
            "fecha_fin_seguimiento" => $r['fecha_fin_seguimiento'],
            // En entrevista siempre se puede decidir; en seguimiento solo al llegar la fecha fin
            "puede_resolver"        => !$enSeg || $hoy >= $r['fecha_fin_seguimiento'],
        ];
    }, $stmtSeg->fetchAll());

    // Traspasos ENTRANTES: usuarios que quieren entregar una mascota a este albergue
    // traspaso.id_albergue = albergue destino; traspaso.id_usuario = quien la entrega
    // El front solo muestra botones en los SOLICITADO, los demás son historial
    $traspasos = [];
    try {
        $stmtTr = $pdo->prepare(
            "SELECT t.id_traspaso, t.estado, t.fecha_solicitud, t.id_mascota_origen,
                    m.nombre_mascota, m.especie, u.nombre_real AS usuario_nombre
             FROM traspaso t
             JOIN mascota m ON m.id_mascota = t.id_mascota_origen
             LEFT JOIN usuario u ON u.id_usuario = t.id_usuario
             WHERE t.id_albergue = :id_albergue
             ORDER BY t.id_traspaso DESC"
        );
        $stmtTr->execute(['id_albergue' => $id_albergue]);
        $traspasos = array_map(fn($r) => [
            "id_traspaso"     => (int) $r['id_traspaso'],
            "estado"          => $r['estado'],
            "fecha_solicitud" => $r['fecha_solicitud'],
            "id_mascota"      => (int) $r['id_mascota_origen'],
            "mascota"         => $r['nombre_mascota'],
            "especie"         => strtolower($r['especie']),
            "usuario"         => $r['usuario_nombre'],
        ], $stmtTr->fetchAll());

    } catch (\PDOException $e) {
        error_log("gestor_panel.php traspasos: " . $e->getMessage());
    }

    // Espacios (caniles/gateras) y su ocupación actual
    $stmtEsp = $pdo->prepare(
        "SELECT e.id_espacio, e.tipo, e.numero, e.capacidad,
                (SELECT COUNT(*) FROM mascota_rescatada r WHERE r.id_espacio = e.id_espacio) AS ocupacion
         FROM espacio e
         WHERE e.id_albergue = :id_albergue
         ORDER BY e.tipo, e.numero"
    );
    $stmtEsp->execute(['id_albergue' => $id_albergue]);
    $espacios = array_map(fn($r) => [
        "id_espacio" => (int) $r['id_espacio'],
        "tipo"       => $r['tipo'],
        "numero"     => (int) $r['numero'],
        "capacidad"  => (int) $r['capacidad'],
        "ocupacion"  => (int) $r['ocupacion'],
    ], $stmtEsp->fetchAll());

    echo json_encode([
        "ok" => true,
        "albergue"    => $albergue,
        "perros"      => $perros,
        "gatos"       => $gatos,
        "perros_traspasados" => $perros_traspasados,
        "gatos_traspasados"  => $gatos_traspasados,
        "solicitudes" => $solicitudes,
        "seguimiento" => $seguimiento,
        "hoy"         => $hoy,
        "traspasos"   => $traspasos,
        "espacios"    => $espacios,
    ]);

} catch (\PDOException $e) {
    error_log("gestor_panel.php: " . $e->getMessage());
    http_response_code(500);
    echo json_encode(["ok" => false, "mensaje" => "No se pudo cargar el panel del albergue.", "debug" => $e->getMessage()]);
}
