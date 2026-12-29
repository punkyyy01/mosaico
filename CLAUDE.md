# Mosaico (nombre provisional)

Gestor de escritorio de servicios de IA web en pestañas y paneles. Tauri 2 + Rust + Svelte 5 +
WebView2, solo Windows 11 x64. Versión 0.1.0-alpha.1. Responder en español.

## Estado y fases
1. Base funcional — **entregada** (29-12-2026).
2. Estabilización con uso real — siguiente. Ver `docs/PRUEBAS_MANUALES.md`.
3. Diseño visual, nombre e identidad (referencia: minimalismo de Claude Desktop, identidad propia).
4. Pulido, distribución e instalador.

## Reglas del proyecto
- Solo interfaces web oficiales: sin APIs privadas, scraping, suplantación de navegador ni
  extracción de cookies o credenciales. Sin telemetría ni servidores propios.
- No orquestar agentes ni crear Remote Control propio.
- Sin repositorios remotos ni publicación sin que se pida.
- `..\investigacion-gestor-ventanas` es referencia histórica: no modificar (solo se lee su toolchain).
- No declarar hecha una función sin conectarla y probarla.

## Comandos
- `.\build.ps1 build` → `release\Mosaico\` · `.\build.ps1 test` · `npm test` · `npm run check`
- `node tests\e2e.mjs` (cerrar antes cualquier Mosaico abierto: usa instancia única y el puerto 9333)

## Trampas conocidas
- Las vistas van en ventanas anfitrionas con `HWND_TOP`; la captura `PrintWindow` sin eso engaña.
- Cargo no está en el PATH: usar `build.ps1`. Enlazado estático de libunwind vía `crt-static`.
- Comando IPC nuevo: añadirlo en `build.rs`, `lib.rs` y `capabilities/main.json`.
- Atajos: `core/shortcuts.ts` y `src-tauri/src/keys.rs` deben nombrar las teclas igual.
- WebView2 no emite cambio de zoom cuando se asigna por código.
- No mantener prestado `MANAGER` mientras se llama a COM.

Más en `docs/ARQUITECTURA.md`.
