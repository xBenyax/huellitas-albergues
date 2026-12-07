<?php

/*  =========================================================
    CERRAR SESIÓN
    ========================================================= */

session_start();
session_unset();
session_destroy();

// Redirige al inicio
header("Location: index.html"); 
exit;
?>