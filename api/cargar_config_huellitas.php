<?php

//--------------------------------------------
// CARGA DE CONFIGURACIÓN PARA CORREO DE GMAIL
//--------------------------------------------

$local = __DIR__ . '/config_huellitas.php';
return file_exists($local) ? require $local : [
    'smtp_host' => getenv('SMTP_HOST') ?: 'smtp.gmail.com',
    'smtp_port' => getenv('SMTP_PORT') ?: 587,
    'smtp_user' => getenv('SMTP_USER'),
    'smtp_pass' => getenv('SMTP_PASS'),
    'from_name' => getenv('SMTP_FROM_NAME') ?: 'Huellitas',
    'google_client_id' => getenv('GOOGLE_CLIENT_ID'),
];
