# 🐾 Huellitas – Sistema de Gestión de Albergues

Aplicación web para administrar albergues de perros y gatos: catálogo de mascotas en adopción, solicitudes y seguimiento de adopciones, control de salud, espacios del albergue y tablón de mascotas extraviadas. Funciona con dos roles: **particulares** (adoptantes) y **gestores de albergue**.

🔗 **Demo en vivo:** https://huellitasusb111.onrender.com
> ⏳ El servicio gratuito de Render se "duerme" por inactividad: la primera carga puede tardar cerca de 1 minuto.

## 📸 Capturas

| Inicio | Gestión del albergue | Salud |
|---|---|---|
| ![Inicio](screenshots/inicio.png) | ![Gestión](screenshots/gestion.png) | ![Salud](screenshots/salud.png) |

## ✨ Funcionalidades

**Para particulares**
- Registro e inicio de sesión (correo con verificación por código de 6 dígitos, o con Google *EN CONSTRUCCION*)
- Catálogo de perros y gatos en adopción con ficha de cada mascota
- Solicitud de adopción y seguimiento de su estado ("Mis solicitudes")
- Registro de mascotas propias, con ficha médica y calendario de vacunas
- Traspaso de una mascota propia a un albergue
- Reporte de mascotas perdidas y de avistamientos en el tablón de extravíos

**Para gestores de albergue**
- Alta de animales y publicación en adopción
- Aprobación o rechazo de solicitudes de adopción
- Seguimiento de la adopción: entrevista → confirmación → 1 mes de seguimiento → adopción definitiva
- Gestión de traspasos recibidos de usuarios
- Control de salud de cada animal (vacunas, tratamientos, observación y alta médica)
- Control de ocupación de los espacios (caniles y gateras)

## 🛠️ Tecnologías

| Capa | Tecnologías |
|---|---|
| Frontend | HTML, CSS, JavaScript (sin frameworks) |
| Backend | PHP 8.2 (PDO), API REST en JSON |
| Base de datos | MySQL (alojada en Aiven, conexión con SSL), administrada con phpMyAdmin |
| Correo | PHPMailer (SMTP de Gmail) |
| Autenticación | Sesiones PHP, contraseñas con hash, Google Identity Services |
| Despliegue | Docker (PHP + Apache) en Render |

## 🗄️ Base de datos

Tablas principales: `usuario`, `albergue`, `espacio`, `mascota`, `mascota_rescatada`, `salud`, `adopcion`, `solicitud_adopcion`, `traspaso`, `mascota_adopcion` y `busqueda`.

- Estructura: [`database/schema.sql`](database/schema.sql)
- Datos de demostración (todo inventado): [`database/seed.sql`](database/seed.sql)

El contrato de la API (endpoints, parámetros y respuestas) está en [`docs/API_CONTRATO.md`](docs/API_CONTRATO.md).

## 🔑 Usuarios de demostración

Para probar la demo, inicia sesión con estos nombres de usuario (no con el correo). Contraseña de ambos: `demo1234`

| Rol | Nombre de usuario |
|---|---|
| Particular | `Demo Particular` |
| Gestor de albergue | `Demo Gestor` |

El gestor pertenece al "Albergue Demo", cuyo código es `DEMO01`.

## 🚀 Instalación local

Requisitos: XAMPP (o Apache + PHP 8.2 con las extensiones `pdo` y `pdo_mysql`), y un servidor MySQL con conexión SSL (por ejemplo, el plan gratuito de Aiven).

1. Clona el repositorio dentro de `htdocs`:
   ```bash
   git clone https://github.com/xBenyax/huellitas-albergues.git
   ```
2. Crea una base de datos llamada `huellitas` e importa `database/schema.sql` y después `database/seed.sql`.
3. En la carpeta `api/`, copia `config_db.example.php` como `config_db.php` y completa los datos de tu servidor MySQL.
4. En la misma carpeta, copia `config_huellitas.example.php` como `config_huellitas.php` y completa los datos de correo (contraseña de aplicación de Gmail) y el ID de cliente de Google.
5. Abre `http://localhost/huellitas-albergues/` en el navegador.

> `api/ca.pem` es el certificado público de Aiven. Si usas otro servidor MySQL, reemplázalo por el tuyo.

## ☁️ Despliegue (Render)

La aplicación se despliega con el `Dockerfile` del repositorio. Las credenciales no están en el código: se cargan como variables de entorno en Render.

`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `SMTP_USER`, `SMTP_PASS`, `GOOGLE_CLIENT_ID`

## 📁 Estructura del proyecto

```
├── index.html, style.css, script.js   → interfaz
├── api/                               → endpoints PHP (JSON)
│   ├── PHPMailer/                     → librería de correo
│   ├── conexion.php                   → conexión a la base de datos
│   └── *.example.php                  → plantillas de configuración
├── database/                          → schema.sql y seed.sql
├── docs/                              → contrato de la API
├── screenshots/                       → capturas para este README
└── Dockerfile                         → imagen para Render
```

## 👥 Equipo

Proyecto desarrollado en grupo.

| Integrante | Rol |
|---|---|
| **Alvaro Benjamin Huanca Grimaldez** · [LinkedIn](https://www.linkedin.com/in/alvaro-huancagb) · [GitHub](https://github.com/xBenyax) | Desarrollo (autor principal del repositorio) |
| **Jesús Adrian Amador Pacaje** | Diseño y Estructura |
| **Humberto Fabricio Rodriguez de la Barra** | Documentación |

## 📄 Créditos

Envío de correos con [PHPMailer](https://github.com/PHPMailer/PHPMailer) (licencia LGPL 2.1).
