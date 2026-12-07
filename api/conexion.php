<?php

//------------------------------
//CONEXION A LA BASE DE DATOS
//------------------------------

$local = __DIR__ . '/config_db.php';
$cfg = file_exists($local) ? require $local : [
    'host' => getenv('DB_HOST'),
    'port' => getenv('DB_PORT') ?: 3306,
    'db'   => getenv('DB_NAME'),
    'user' => getenv('DB_USER'),
    'pass' => getenv('DB_PASS'),
];

$dsn = "mysql:host={$cfg['host']};port={$cfg['port']};dbname={$cfg['db']};charset=utf8mb4";

$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
    PDO::MYSQL_ATTR_SSL_CA       => __DIR__ . '/ca.pem',
    PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT => true,
];

try {
    $pdo = new PDO($dsn, $cfg['user'], $cfg['pass'], $options);
} catch (\PDOException $e) {
    error_log("conexion.php: " . $e->getMessage());
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(["ok" => false, "mensaje" => "No se pudo conectar a la base de datos."]);
    exit;
}
