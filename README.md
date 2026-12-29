# Mosaico (nombre provisional) — 0.2.0-alpha.2

Espacio de trabajo de escritorio para usar varios servicios de IA a la vez (ChatGPT, Codex,
Claude, Claude Code, Gemini, Perplexity y cualquier URL que añadas), en pestañas y paneles,
con las interfaces web oficiales y tus propias cuentas. Windows 11 x64.

## Instalar

1. Descarga **[Mosaico-Setup-0.2.0-alpha.2.exe](https://github.com/punkyyy01/mosaico/releases/download/v0.2.0-alpha.2/Mosaico-Setup-0.2.0-alpha.2.exe)**.
2. Ábrelo y sigue el asistente. Se instala solo para tu usuario, sin permisos de administrador.
3. Abre **Mosaico** desde el menú Inicio.

El instalador no está firmado: si Windows SmartScreen avisa, pulsa **Más información → Ejecutar de todas formas**.
Usa el runtime **Microsoft Edge WebView2** (incluido en Windows 11); si faltara, el instalador lo descarga.

Para desinstalar: Configuración de Windows → Aplicaciones → Mosaico.

## Claude Code Remote Control

Al abrir **Claude Code**, Mosaico arranca `claude remote-control` y carga directamente una sesión que se
ejecuta en este PC. Las pestañas siguientes abren sesiones nuevas en el mismo equipo. El servidor se
apaga al salir.

Requisitos (una sola vez): tener Claude Code (`claude.exe`) con sesión iniciada, haber respondido `y` a
`claude remote-control` en una terminal e iniciar sesión en claude.ai dentro de Mosaico.

La carpeta predeterminada es `%USERPROFILE%\dev\remoto` y se cambia en Configuración. No puede ser una
que la app de Claude ya esté sirviendo. Mientras el servidor está encendido, tu cuenta de Claude puede
trabajar en esa carpeta desde la web o el móvil.

## Funciones

- **Pestañas:** crear, cerrar, duplicar, reordenar arrastrando, renombrar (doble clic), fijar,
  recuperar cerradas, título e icono automáticos, estado de carga, error, audio y suspensión.
- **Paneles:** divisiones horizontales, verticales y anidadas; redimensionar; mover pestañas
  (al centro o a un borde de otro panel); intercambiar; expandir y restaurar; cerrar conservando
  las pestañas.
- **Espacios de trabajo:** opcionales, con nombre, color, icono y distribución propia.
- **Barra lateral:** completa, compacta u oculta; redimensionable. Favoritos, espacios y pestañas
  sin duplicados; cerradas recientemente y configuración abajo.
- **Buscar (Ctrl+K):** pestañas, acciones, servicios, espacios y cerradas, solo por títulos y direcciones.
- **Navegación:** atrás, adelante y recarga en la cabecera, dirección bajo demanda, origen visible,
  zoom, popups de autenticación, descargas, abrir en el navegador predeterminado.
- **Modo de concentración:** oculta la barra y las cabeceras.
- **Configuración:** por categorías, incluido el diagnóstico de memoria y el borrado de datos.

## Atajos por defecto

| Acción | Atajo |
|---|---|
| Nueva / cerrar / reabrir pestaña | Ctrl+T / Ctrl+W / Ctrl+Shift+T |
| Pestaña siguiente / anterior | Ctrl+Tab / Ctrl+Shift+Tab |
| Buscar · Configuración · Barra lateral | Ctrl+K · Ctrl+, · Ctrl+Shift+B |
| Concentración · Ver dirección | Ctrl+Shift+F · Ctrl+L |
| Dividir a la derecha / abajo | Ctrl+Shift+D / Ctrl+Shift+E |
| Expandir panel · Panel siguiente | Ctrl+Shift+Enter · F6 |
| Espacio siguiente / anterior | Ctrl+Shift+AvPág / RePág |

Se cambian en Configuración. Solo actúan con la ventana de Mosaico enfocada.

## Datos

- Estado (distribución, pestañas, preferencias): `%APPDATA%\dev.local.mosaico\state.json`
  (con copia `.bak`).
- Sesiones web (cookies, almacenamiento): perfil WebView2 en `%LOCALAPPDATA%\dev.local.mosaico`.
- La variable `MOSAICO_DATA_DIR` cambia la ubicación de estado y sesiones.

## Compilar y probar

Necesita Node 22+ y Rust (el instalado en el sistema, o un toolchain portátil Rust + llvm-mingw
indicado con `-Toolchain`).

```powershell
.\build.ps1 build
.\build.ps1 test
npm test
node tests\e2e.mjs
node tests\measure.mjs
node tests\visual.mjs <carpeta>
```

`build.ps1 build` deja el instalador en `release\Mosaico-Setup-<versión>.exe` y una copia suelta en
`release\Mosaico-<versión>`. `e2e.mjs` y `visual.mjs` abren la
aplicación con datos aislados y mueven su ventana durante unos minutos.

## Licencia

[MIT](LICENSE). Componentes de terceros y marcas: [docs/TERCEROS.md](docs/TERCEROS.md).

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md)
- [Sistema de diseño](docs/DISENO.md)
- [Componentes de terceros](docs/TERCEROS.md)
- [Limitaciones conocidas](docs/LIMITACIONES.md)
- [Comprobaciones manuales pendientes](docs/PRUEBAS_MANUALES.md)
- [Resultados de pruebas y rendimiento](docs/RESULTADOS.md)
