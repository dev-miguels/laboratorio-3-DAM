# laboratorio-3-DAM

# Agenda U

Aplicación web y de escritorio para gestionar notas rápidas y actividades académicas por materia, desarrollada en arquitectura monorepo con React, Node.js/Express, MongoDB y Electron.

## Enlaces del proyecto

- **Versión web en línea:** [https://agenda-u-web.onrender.com](https://agenda-u-web.onrender.com)
- **API desplegada:** [https://agenda-u-api.onrender.com](https://agenda-u-api.onrender.com)

## Características principales

- **Autenticación de usuarios:** registro de cuenta y cierre/inicio de sesión.
- **Gestión de actividades y notas rápidas:** creación, edición, cambio rápido de estado (`Pendiente`, `En progreso`, `Hecho`), eliminación y filtrado por materia, estado o prioridad (`Baja`, `Media`, `Alta`).
- **Persistencia de datos:** almacenamiento en base de datos para conservar usuarios, materias, actividades y cambios al recargar o reabrir la aplicación.
- **Doble formato:** accesible desde navegador web y como aplicación de escritorio mediante Electron.

## Estructura del monorepo

- `client/`: interfaz frontend construida con React y Vite.
- `server/`: backend API en Node.js y Express conectada a la base de datos.
- `electron/`: contenedor de aplicación de escritorio con Electron.

## Requisitos previos

- **Node.js** (versión 20 o superior recomendada; en despliegue se utiliza Node 24).
- **pnpm** (gestor de paquetes del workspace).
- Acceso a una base de datos **MongoDB** (por ejemplo, MongoDB Atlas).

## Configuración de variables de entorno

No incluyas archivos `.env`, contraseñas reales ni credenciales privadas en el repositorio.

Configura las variables necesarias en tu entorno local (por ejemplo en `server/.env` según lo que requiera tu servidor) antes de iniciar el backend:

- `MONGODB_URI`: cadena de conexión a tu base de datos MongoDB.
- `PORT` / `WEB_ORIGIN`: configuración del puerto del servidor y del origen permitido según tu entorno.

## Ejecución en local

Instala las dependencias desde la raíz del monorepo:

```bash
pnpm install
```

Para ejecutar la aplicación completa en desarrollo, abre tres terminales desde la raíz del proyecto:

1. Iniciar el servidor (server):

```bash
pnpm dev:server
```

2. Iniciar el cliente web (client):

```bash
pnpm dev:client
```

3. Abrir la versión de escritorio (electron):

```bash
pnpm dev:electron
```

*(Asegúrate de tener levantados el servidor y el cliente antes de abrir la ventana de Electron para probar el flujo completo).*

## Generar instalable / ejecutable para Windows

Para compilar el instalador de Windows (`.exe`) de la aplicación de escritorio con `electron-builder`:

1. Asegúrate de contar con el archivo `.npmrc` en la raíz del proyecto con las opciones de hoisting para monorepos con `pnpm`:

```ini
node-linker=hoisted
shamefully-hoist=true
```

2. Desde la raíz del monorepo, ejecuta:

```bash
pnpm install
pnpm --filter @agenda/electron run build:win
```

3. Al finalizar, encontrarás el instalador `.exe` en `electron/dist-electron/` (por ejemplo, `Agenda U Setup 0.1.0.exe`), usando el ícono configurado en `electron/assets/icon.ico`. No subas `dist-electron/` ni archivos `.exe` al repositorio.
