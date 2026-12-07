-- Huellitas: estructura de la base de datos (sin datos)
-- Importar en una base MySQL 8 vacía llamada `huellitas`.

SET FOREIGN_KEY_CHECKS = 0;
-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Base de datos: `huellitas`
--

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `adopcion`
--

CREATE TABLE `adopcion` (
  `id_adopcion` int NOT NULL,
  `descripcion` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `fecha_publicacion` date NOT NULL,
  `estado` enum('DISPONIBLE','EN_PROCESO','ADOPTADA','CANCELADA') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DISPONIBLE',
  `fecha_aprobacion` date DEFAULT NULL,
  `fecha_inicio_seguimiento` date DEFAULT NULL,
  `fecha_fin_seguimiento` date DEFAULT NULL,
  `id_mascota` int NOT NULL,
  `id_albergue` int DEFAULT NULL
) ;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `albergue`
--

CREATE TABLE `albergue` (
  `id_albergue` int NOT NULL,
  `nombre` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `zona` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `codigo_acceso` varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `busqueda`
--

CREATE TABLE `busqueda` (
  `id_busqueda` int NOT NULL,
  `zona_perdida` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `fecha_perdida` date NOT NULL,
  `descripcion` text COLLATE utf8mb4_unicode_ci,
  `contacto` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `estado` enum('DESAPARECIDA','RECUPERADA') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DESAPARECIDA',
  `id_usuario` int NOT NULL,
  `id_mascota` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `espacio`
--

CREATE TABLE `espacio` (
  `id_espacio` int NOT NULL,
  `tipo` enum('PERROS','GATOS') COLLATE utf8mb4_unicode_ci NOT NULL,
  `numero` int NOT NULL,
  `capacidad` int NOT NULL,
  `id_albergue` int NOT NULL
) ;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `mascota`
--

CREATE TABLE `mascota` (
  `id_mascota` int NOT NULL,
  `nombre_mascota` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `foto` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `especie` enum('PERRO','GATO') COLLATE utf8mb4_unicode_ci NOT NULL,
  `edad` int NOT NULL,
  `genero` enum('MACHO','HEMBRA') COLLATE utf8mb4_unicode_ci NOT NULL,
  `estado` enum('ACTIVA','TRASPASADA','EN_REGULACION','EN_ADOPCION','ADOPTADA','SEGUIMIENTO') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVA',
  `id_usuario` int DEFAULT NULL
) ;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `mascota_adopcion`
--

CREATE TABLE `mascota_adopcion` (
  `id_mascota` int NOT NULL,
  `id_albergue` int NOT NULL,
  `fecha_traspaso` date NOT NULL,
  `fecha_fin_regulacion` date DEFAULT NULL
) ;

-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `mascota_rescatada`
--

CREATE TABLE `mascota_rescatada` (
  `id_mascota` int NOT NULL,
  `id_albergue` int NOT NULL,
  `id_espacio` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `salud`
--

CREATE TABLE `salud` (
  `id_salud` int NOT NULL,
  `tratamientos_vigentes` text COLLATE utf8mb4_unicode_ci,
  `id_mascota` int NOT NULL,
  `estado` enum('EN_TRATAMIENTO','EN_OBSERVACION','SALUDABLE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EN_OBSERVACION'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `solicitud_adopcion`
--

CREATE TABLE `solicitud_adopcion` (
  `id_solicitud` int NOT NULL,
  `fecha_solicitud` date NOT NULL,
  `estado` enum('PENDIENTE','APROBADA','RECHAZADA') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDIENTE',
  `id_usuario` int NOT NULL,
  `id_adopcion` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `traspaso`
--

CREATE TABLE `traspaso` (
  `id_traspaso` int NOT NULL,
  `fecha_solicitud` date NOT NULL,
  `fecha_aceptacion` date DEFAULT NULL,
  `estado` enum('SOLICITADO','ACEPTADO','RECHAZADO','FINALIZADO','CANCELADO') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'SOLICITADO',
  `id_mascota_origen` int NOT NULL,
  `id_mascota_destino` int DEFAULT NULL,
  `id_albergue` int NOT NULL,
  `id_usuario` int DEFAULT NULL
) ;


-- --------------------------------------------------------

--
-- Estructura de tabla para la tabla `usuario`
--

CREATE TABLE `usuario` (
  `id_usuario` int NOT NULL,
  `nombre_real` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `zona` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `contrasena` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `rol` enum('PARTICULAR','GESTOR_ALBERGUE') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PARTICULAR',
  `id_albergue` int DEFAULT NULL,
  `correo` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `correo_verificado` tinyint(1) NOT NULL DEFAULT '0',
  `token_verificacion` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


--
-- Índices para tablas volcadas
--

--
-- Indices de la tabla `adopcion`
--
ALTER TABLE `adopcion`
  ADD PRIMARY KEY (`id_adopcion`),
  ADD UNIQUE KEY `uq_adopcion_mascota` (`id_mascota`),
  ADD KEY `fk_adopcion_albergue2` (`id_albergue`);

--
-- Indices de la tabla `albergue`
--
ALTER TABLE `albergue`
  ADD PRIMARY KEY (`id_albergue`),
  ADD UNIQUE KEY `codigo_acceso` (`codigo_acceso`);

--
-- Indices de la tabla `busqueda`
--
ALTER TABLE `busqueda`
  ADD PRIMARY KEY (`id_busqueda`),
  ADD KEY `fk_busqueda_usuario` (`id_usuario`),
  ADD KEY `fk_busqueda_mascota` (`id_mascota`);

--
-- Indices de la tabla `espacio`
--
ALTER TABLE `espacio`
  ADD PRIMARY KEY (`id_espacio`),
  ADD UNIQUE KEY `uq_espacio_albergue_numero` (`id_albergue`,`numero`);

--
-- Indices de la tabla `mascota`
--
ALTER TABLE `mascota`
  ADD PRIMARY KEY (`id_mascota`),
  ADD KEY `fk_mascota_usuario` (`id_usuario`);

--
-- Indices de la tabla `mascota_adopcion`
--
ALTER TABLE `mascota_adopcion`
  ADD PRIMARY KEY (`id_mascota`),
  ADD KEY `fk_adopcion_albergue` (`id_albergue`);

--
-- Indices de la tabla `mascota_rescatada`
--
ALTER TABLE `mascota_rescatada`
  ADD PRIMARY KEY (`id_mascota`),
  ADD KEY `fk_rescatada_albergue` (`id_albergue`),
  ADD KEY `fk_rescatada_espacio` (`id_espacio`);

--
-- Indices de la tabla `salud`
--
ALTER TABLE `salud`
  ADD PRIMARY KEY (`id_salud`),
  ADD KEY `fk_salud_mascota` (`id_mascota`);

--
-- Indices de la tabla `solicitud_adopcion`
--
ALTER TABLE `solicitud_adopcion`
  ADD PRIMARY KEY (`id_solicitud`),
  ADD UNIQUE KEY `uq_usuario_adopcion` (`id_usuario`,`id_adopcion`),
  ADD KEY `fk_solicitud_adopcion` (`id_adopcion`);

--
-- Indices de la tabla `traspaso`
--
ALTER TABLE `traspaso`
  ADD PRIMARY KEY (`id_traspaso`),
  ADD KEY `fk_traspaso_origen` (`id_mascota_origen`),
  ADD KEY `fk_traspaso_destino` (`id_mascota_destino`),
  ADD KEY `fk_traspaso_albergue` (`id_albergue`),
  ADD KEY `idx_traspaso_usuario` (`id_usuario`);

--
-- Indices de la tabla `usuario`
--
ALTER TABLE `usuario`
  ADD PRIMARY KEY (`id_usuario`),
  ADD UNIQUE KEY `uq_usuario_correo` (`correo`),
  ADD KEY `fk_usuario_albergue` (`id_albergue`),
  ADD KEY `idx_usuario_token` (`token_verificacion`);

--
-- AUTO_INCREMENT de las tablas volcadas
--

--
-- AUTO_INCREMENT de la tabla `adopcion`
--
ALTER TABLE `adopcion`
  MODIFY `id_adopcion` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `albergue`
--
ALTER TABLE `albergue`
  MODIFY `id_albergue` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT de la tabla `busqueda`
--
ALTER TABLE `busqueda`
  MODIFY `id_busqueda` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT de la tabla `espacio`
--
ALTER TABLE `espacio`
  MODIFY `id_espacio` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `mascota`
--
ALTER TABLE `mascota`
  MODIFY `id_mascota` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `salud`
--
ALTER TABLE `salud`
  MODIFY `id_salud` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=52;

--
-- AUTO_INCREMENT de la tabla `solicitud_adopcion`
--
ALTER TABLE `solicitud_adopcion`
  MODIFY `id_solicitud` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=27;

--
-- AUTO_INCREMENT de la tabla `traspaso`
--
ALTER TABLE `traspaso`
  MODIFY `id_traspaso` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de la tabla `usuario`
--
ALTER TABLE `usuario`
  MODIFY `id_usuario` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=28;

--
-- Restricciones para tablas volcadas
--

--
-- Filtros para la tabla `adopcion`
--
ALTER TABLE `adopcion`
  ADD CONSTRAINT `fk_adopcion_albergue2` FOREIGN KEY (`id_albergue`) REFERENCES `albergue` (`id_albergue`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_adopcion_mascota2` FOREIGN KEY (`id_mascota`) REFERENCES `mascota` (`id_mascota`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `busqueda`
--
ALTER TABLE `busqueda`
  ADD CONSTRAINT `fk_busqueda_mascota` FOREIGN KEY (`id_mascota`) REFERENCES `mascota` (`id_mascota`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_busqueda_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuario` (`id_usuario`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `espacio`
--
ALTER TABLE `espacio`
  ADD CONSTRAINT `fk_espacio_albergue` FOREIGN KEY (`id_albergue`) REFERENCES `albergue` (`id_albergue`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `mascota`
--
ALTER TABLE `mascota`
  ADD CONSTRAINT `fk_mascota_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuario` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Filtros para la tabla `mascota_adopcion`
--
ALTER TABLE `mascota_adopcion`
  ADD CONSTRAINT `fk_adopcion_albergue` FOREIGN KEY (`id_albergue`) REFERENCES `albergue` (`id_albergue`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_adopcion_mascota` FOREIGN KEY (`id_mascota`) REFERENCES `mascota` (`id_mascota`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `mascota_rescatada`
--
ALTER TABLE `mascota_rescatada`
  ADD CONSTRAINT `fk_rescatada_albergue` FOREIGN KEY (`id_albergue`) REFERENCES `albergue` (`id_albergue`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_rescatada_espacio` FOREIGN KEY (`id_espacio`) REFERENCES `espacio` (`id_espacio`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_rescatada_mascota` FOREIGN KEY (`id_mascota`) REFERENCES `mascota` (`id_mascota`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `salud`
--
ALTER TABLE `salud`
  ADD CONSTRAINT `fk_salud_mascota` FOREIGN KEY (`id_mascota`) REFERENCES `mascota` (`id_mascota`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `salud_ibfk_1` FOREIGN KEY (`id_salud`) REFERENCES `mascota` (`id_mascota`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `solicitud_adopcion`
--
ALTER TABLE `solicitud_adopcion`
  ADD CONSTRAINT `fk_solicitud_adopcion` FOREIGN KEY (`id_adopcion`) REFERENCES `adopcion` (`id_adopcion`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_solicitud_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `usuario` (`id_usuario`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Filtros para la tabla `traspaso`
--
ALTER TABLE `traspaso`
  ADD CONSTRAINT `fk_traspaso_albergue` FOREIGN KEY (`id_albergue`) REFERENCES `albergue` (`id_albergue`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_traspaso_destino` FOREIGN KEY (`id_mascota_destino`) REFERENCES `mascota` (`id_mascota`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `fk_traspaso_origen` FOREIGN KEY (`id_mascota_origen`) REFERENCES `mascota` (`id_mascota`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `traspaso_ibfk_3` FOREIGN KEY (`id_usuario`) REFERENCES `usuario` (`id_usuario`);

--
-- Filtros para la tabla `usuario`
--
ALTER TABLE `usuario`
  ADD CONSTRAINT `fk_usuario_albergue` FOREIGN KEY (`id_albergue`) REFERENCES `albergue` (`id_albergue`) ON DELETE SET NULL ON UPDATE CASCADE;
COMMIT;
SET FOREIGN_KEY_CHECKS = 1;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
