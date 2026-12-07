-- Huellitas: datos de DEMOSTRACIÓN (todo es inventado)
-- Importar DESPUÉS de schema.sql.
--
-- Usuarios de prueba (contraseña de ambos: demo1234):
--   Particular -> nombre de usuario: Demo Particular
--   Gestor     -> nombre de usuario: Demo Gestor   (código de albergue: DEMO01)

SET FOREIGN_KEY_CHECKS = 0;
SET NAMES utf8mb4;

INSERT INTO `albergue` (`id_albergue`, `nombre`, `zona`, `codigo_acceso`) VALUES
(1, 'Albergue Demo', 'Sopocachi', 'DEMO01');

INSERT INTO `usuario` (`id_usuario`, `nombre_real`, `zona`, `contrasena`, `rol`, `id_albergue`, `correo`, `correo_verificado`, `token_verificacion`) VALUES
(1, 'Demo Particular', 'Sopocachi', '$2y$12$P/YUT4LRZVIEdvTZ2FNKsukCI6iMWMHQSA2Rewmz3bUGBVm93iVKK', 'PARTICULAR', NULL, 'demo.particular@example.com', 1, NULL),
(2, 'Demo Gestor', 'Sopocachi', '$2y$12$P/YUT4LRZVIEdvTZ2FNKsukCI6iMWMHQSA2Rewmz3bUGBVm93iVKK', 'GESTOR_ALBERGUE', 1, 'demo.gestor@example.com', 1, NULL);

INSERT INTO `espacio` (`id_espacio`, `tipo`, `numero`, `capacidad`, `id_albergue`) VALUES
(1, 'PERROS', 1, 5, 1),
(2, 'PERROS', 2, 5, 1),
(3, 'GATOS', 3, 5, 1),
(4, 'GATOS', 4, 5, 1);

INSERT INTO `mascota` (`id_mascota`, `nombre_mascota`, `foto`, `especie`, `edad`, `genero`, `estado`, `id_usuario`) VALUES
(1, 'Rocky', NULL, 'PERRO', 3, 'MACHO', 'ACTIVA', NULL),
(2, 'Kira', NULL, 'PERRO', 2, 'HEMBRA', 'ACTIVA', NULL),
(3, 'Toby', NULL, 'PERRO', 1, 'MACHO', 'EN_ADOPCION', NULL),
(4, 'Lola', NULL, 'PERRO', 4, 'HEMBRA', 'EN_ADOPCION', NULL),
(5, 'Max', NULL, 'PERRO', 5, 'MACHO', 'EN_ADOPCION', NULL),
(6, 'Canela', NULL, 'PERRO', 2, 'HEMBRA', 'EN_ADOPCION', NULL),
(7, 'Bruno', NULL, 'PERRO', 6, 'MACHO', 'ACTIVA', NULL),
(8, 'Nina', NULL, 'PERRO', 1, 'HEMBRA', 'ACTIVA', NULL),
(9, 'Thor', NULL, 'PERRO', 3, 'MACHO', 'ACTIVA', NULL),
(10, 'Pelusa', NULL, 'PERRO', 7, 'HEMBRA', 'ACTIVA', NULL),
(11, 'Mishi', NULL, 'GATO', 2, 'HEMBRA', 'ACTIVA', NULL),
(12, 'Tigre', NULL, 'GATO', 3, 'MACHO', 'ACTIVA', NULL),
(13, 'Cleo', NULL, 'GATO', 1, 'HEMBRA', 'EN_ADOPCION', NULL),
(14, 'Simba', NULL, 'GATO', 4, 'MACHO', 'EN_ADOPCION', NULL),
(15, 'Nube', NULL, 'GATO', 2, 'HEMBRA', 'EN_ADOPCION', NULL),
(16, 'Salem', NULL, 'GATO', 5, 'MACHO', 'ACTIVA', NULL),
(17, 'Mora', NULL, 'GATO', 3, 'HEMBRA', 'ACTIVA', NULL),
(18, 'Félix', NULL, 'GATO', 1, 'MACHO', 'ACTIVA', NULL),
(19, 'Canelo', NULL, 'GATO', 6, 'MACHO', 'ACTIVA', NULL),
(20, 'Greta', NULL, 'GATO', 2, 'HEMBRA', 'ACTIVA', NULL);

INSERT INTO `mascota_rescatada` (`id_mascota`, `id_albergue`, `id_espacio`) VALUES
(1, 1, 1),
(2, 1, 1),
(3, 1, 1),
(4, 1, 1),
(5, 1, 1),
(6, 1, 2),
(7, 1, 2),
(8, 1, 2),
(9, 1, 2),
(10, 1, 2),
(11, 1, 3),
(12, 1, 3),
(13, 1, 3),
(14, 1, 3),
(15, 1, 3),
(16, 1, 4),
(17, 1, 4),
(18, 1, 4),
(19, 1, 4),
(20, 1, 4);

INSERT INTO `salud` (`id_salud`, `tratamientos_vigentes`, `id_mascota`, `estado`) VALUES
(1, NULL, 1, 'SALUDABLE'),
(2, '[{"tipo":"Tratamiento","nombre":"Antibiótico","fecha_inicio":"2026-11-25","fecha_fin":"2026-12-10","fecha_proxima":null,"observaciones":"Una dosis cada 12 horas"}]', 2, 'EN_TRATAMIENTO'),
(3, NULL, 3, 'SALUDABLE'),
(4, NULL, 4, 'SALUDABLE'),
(5, NULL, 5, 'SALUDABLE'),
(6, NULL, 6, 'SALUDABLE'),
(7, NULL, 7, 'SALUDABLE'),
(8, NULL, 8, 'SALUDABLE'),
(9, '[{"tipo":"Vacuna","nombre":"Antirrábica","fecha_inicio":"2026-11-20","fecha_fin":null,"fecha_proxima":"2027-11-20","observaciones":"Refuerzo anual"}]', 9, 'EN_OBSERVACION'),
(10, NULL, 10, 'SALUDABLE'),
(11, NULL, 11, 'SALUDABLE'),
(12, '[{"tipo":"Tratamiento","nombre":"Desparasitante","fecha_inicio":"2026-12-01","fecha_fin":"2026-12-15","fecha_proxima":null,"observaciones":"Control en dos semanas"}]', 12, 'EN_TRATAMIENTO'),
(13, NULL, 13, 'SALUDABLE'),
(14, NULL, 14, 'SALUDABLE'),
(15, NULL, 15, 'SALUDABLE'),
(16, NULL, 16, 'SALUDABLE'),
(17, NULL, 17, 'EN_OBSERVACION'),
(18, NULL, 18, 'SALUDABLE'),
(19, NULL, 19, 'SALUDABLE'),
(20, NULL, 20, 'SALUDABLE');

INSERT INTO `adopcion` (`id_adopcion`, `descripcion`, `fecha_publicacion`, `estado`, `fecha_aprobacion`, `fecha_inicio_seguimiento`, `fecha_fin_seguimiento`, `id_mascota`, `id_albergue`) VALUES
(1, 'Toby es un cachorro juguetón y curioso, con sus vacunas al día. Listo para su nuevo hogar.', '2026-12-01', 'DISPONIBLE', NULL, NULL, NULL, 3, 1),
(2, 'Lola es una perrita tranquila y cariñosa, esterilizada y con todas sus vacunas.', '2026-12-01', 'DISPONIBLE', NULL, NULL, NULL, 4, 1),
(3, 'Max es un perro leal y protector, se lleva bien con niños y otros perros.', '2026-12-01', 'DISPONIBLE', NULL, NULL, NULL, 5, 1),
(4, 'Canela es muy juguetona y activa, ideal para una familia con patio.', '2026-12-01', 'EN_PROCESO', NULL, NULL, NULL, 6, 1),
(5, 'Cleo es una gatita curiosa y sociable, desparasitada y vacunada.', '2026-12-01', 'DISPONIBLE', NULL, NULL, NULL, 13, 1),
(6, 'Simba es un gato independiente y cariñoso, ideal para departamento.', '2026-12-01', 'DISPONIBLE', NULL, NULL, NULL, 14, 1),
(7, 'Nube es una gata dulce y tranquila, le encanta dormir al sol.', '2026-12-01', 'EN_PROCESO', NULL, NULL, NULL, 15, 1);

INSERT INTO `solicitud_adopcion` (`id_solicitud`, `fecha_solicitud`, `estado`, `id_usuario`, `id_adopcion`) VALUES
(1, '2026-12-03', 'PENDIENTE', 1, 4),
(2, '2026-12-04', 'PENDIENTE', 1, 7);

SET FOREIGN_KEY_CHECKS = 1;
