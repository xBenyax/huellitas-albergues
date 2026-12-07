# 🐾 Huellitas – Sistema de Gestión de Albergues

Aplicación web para administrar perros y gatos en albergues: registro, estados
de cada animal y control de acceso por roles.

🔗 **Demo en vivo:** https://TU-APP.onrender.com
> ⏳ El servicio gratuito de Render "duerme" por inactividad: la primera carga puede tardar ~1 minuto.

**Usuarios de demostración**

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | admin@demo.com | demo1234 |
| (otro rol) | usuario@demo.com | demo1234 |

## 📸 Capturas
![Inicio de sesión](screenshots/login.png)
![Panel principal](screenshots/panel.png)

## ✨ Funcionalidades
- Registro, edición y baja de perros y gatos
- Estados de cada animal (ej. en adopción, adoptado, en tratamiento…)
- Roles de usuario con distintos permisos
- Inicio de sesión con Google
- Envío de correos automáticos (SMTP)
- (agrega aquí las demás)

## 🛠️ Tecnologías
HTML · CSS · JavaScript · PHP (PDO) · MySQL (Aiven) · phpMyAdmin · Docker · Render

## 🚀 Instalación local
1. Clona el repositorio:
   ```bash
   git clone https://github.com/TU_USUARIO/NOMBRE-REPO.git
   ```
2. Crea una base de datos MySQL e importa `database/schema.sql`.
3. Copia `config_db.example.php` como `config_db.php` y completa tus datos.
4. Copia `config_huellitas.example.php` como `config_huellitas.php` (carpeta `api/`) y completa tus datos.
5. Ejecuta con XAMPP (carpeta `htdocs`) o con:
   ```bash
   php -S localhost:8000
   ```

## ☁️ Despliegue
- **Aplicación:** Render (Docker)
- **Base de datos:** Aiven (MySQL, conexión con SSL)
- **Variables de entorno en Render:** `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`,
  `SMTP_USER`, `SMTP_PASS`, `GOOGLE_CLIENT_ID`

## 🗄️ Base de datos
(Aquí va tu diagrama ER: `docs/diagrama-er.png`)

## 👤 Autor
**TU NOMBRE** · [LinkedIn](https://linkedin.com/in/TU-PERFIL) · [GitHub](https://github.com/TU_USUARIO)
