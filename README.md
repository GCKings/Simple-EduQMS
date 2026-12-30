# Simple Edu-QMS

Sistema de gestión de calidad educativa (ISO 9001 + CAF) desarrollado por **GCKings**.

## Bases técnicas

- **Frontend:** React 19 + Vite + React Router.
- **Backend:** Node.js + Express 5 + Socket.IO (tiempo real).
- **Base de datos:** SQLite local (`better-sqlite3`), creada y sembrada automáticamente en `database.sqlite` al iniciar el servidor.
- **Autenticación:** Sesión por cookie segura `HttpOnly` (`qms_session`) con JWT (`HS256`) y contraseñas cifradas con `bcryptjs`.
- **Opcional:** Empaquetado de escritorio con Electron y túnel público mediante Ngrok desde Configuración.

## Cómo ejecutar el programa

1. **Requisitos:** Node.js 20+ (o Bun).
2. **Instalar dependencias:**
   ```bash
   npm install
   ```
3. **Iniciar la aplicación (servidor + frontend en puerto 3000):**
   ```bash
   npm run dev
   ```
4. **Abrir en el navegador:**
   `http://localhost:3000`

### Compilación para producción

```bash
npm run build
NODE_ENV=production npm run server
```

## Primer acceso (Login)

Por seguridad (especialmente en repositorios públicos), el proyecto **no incluye una contraseña fija predeterminada**.

- **Opción 1 — Configuración desde la pantalla inicial (recomendada):**
  1. Al abrir la app con una base de datos nueva aparecerá **Configuración inicial de la cuenta de Administrador**.
  2. Los datos genéricos iniciales vienen precargados (puedes editarlos):
     - **Nombre:** `Administrador`
     - **Correo:** `admin@institucion.edu`
     - **Contraseña:** *(la defines tú en ese momento, mínimo 8 caracteres)*
  3. Pulse **Crear Administrador** para iniciar sesión automáticamente.
  Una vez creado el administrador, esa pantalla queda bloqueada de forma permanente.

- **Opción 2 — Variables de entorno (opcional):**
  Copie `.env.example` a `.env` y defina:
  - `ADMIN_NAME` (ej. `Administrador`)
  - `ADMIN_EMAIL` (ej. `admin@institucion.edu`)
  - `ADMIN_PASSWORD` (mínimo 8 caracteres)
  - `NGROK_AUTHTOKEN` (opcional, para compartir por túnel público)
  - `ALLOWED_ORIGINS` (opcional, orígenes extra separados por coma)

> **Nota sobre usuarios de ejemplo:** Los perfiles iniciales (`Docente`, `Comité de Calidad`, etc.) se crean sin contraseña y **no pueden iniciar sesión** hasta que un administrador les asigne acceso desde **Configuración → Usuarios**.

## Cómo reiniciar la base de datos local

Si necesita empezar desde cero o perdió la contraseña del administrador local:

1. Detenga el servidor (`Ctrl + C`).
2. Elimine los archivos `database.sqlite`, `database.sqlite-wal` y `database.sqlite-shm` del directorio raíz.
3. Inicie nuevamente con `npm run dev`.
4. Se recrearán los datos base y volverá a aparecer la pantalla para crear el administrador.

## Módulos incluidos

- **Dashboard:** Indicadores generales del centro.
- **Estrategia:** Misión, visión, valores, FODA, partes interesadas y objetivos.
- **Procesos:** Mapa y fichas de procesos con indicadores.
- **Mejora y Riesgos:** Acciones correctivas/preventivas, Ishikawa y matriz de riesgos.
- **Evaluación:** Autoevaluación CAF, auditorías y encuestas.
- **Formación:** Plan y registro de capacitaciones y participantes.
- **Documentos:** Control documental con enlaces externos seguros (`http`/`https`).
- **Configuración:** Datos institucionales, usuarios, respaldos JSON/SQLite y acceso compartido (red local / Ngrok).

---

© 2026 Simple Edu-QMS — GCKings
