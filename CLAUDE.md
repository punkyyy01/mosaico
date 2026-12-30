# Mosaico (nombre provisional)

Gestor de escritorio de servicios de IA web en pestañas y paneles. Tauri 2 + Rust + Svelte 5 +
WebView2, solo Windows 11 x64. Versión 0.4.0-alpha.2. Responder en español.

## Estado y fases
1. Base funcional — entregada (29-12-2026).
2. Rediseño de la interfaz (0.2.0-alpha.2) — **entregado** (29-12-2026); sistema en `docs/DISENO.md`.
3. Mosaicos y pestañas principales (0.3.0-alpha.3) — entregado (29-12-2026), sin publicar.
   Estabilización con uso real — siguiente. Ver `docs/PRUEBAS_MANUALES.md`.
4. Rediseño completo de UI/UX (0.4.0-alpha.1) — implementado y probado (30-12-2026), publicado
   como release; pendiente de feedback de uso.
5. Instalador y publicación en GitHub — entregados. Falta nombre definitivo, identidad y firma.

## Reglas del proyecto
- Solo interfaces web oficiales: sin APIs privadas, scraping, suplantación de navegador ni
  extracción de cookies o credenciales. Sin telemetría ni servidores propios.
- No orquestar agentes ni crear Remote Control propio.
- Repo público: `github.com/punkyyy01/mosaico` (MIT). Commits solo a nombre del autor, sin
  `Co-Authored-By`. Publicar (push, releases) solo cuando se pida.
- `..\investigacion-gestor-ventanas` es referencia histórica: no modificar (solo se lee su toolchain).
- No declarar hecha una función sin conectarla y probarla.

## Comandos
- `.\build.ps1 build` → `release\Mosaico-<versión>\` · `.\build.ps1 test` · `npm test` · `npm run check`
- `node tests\e2e.mjs` · `node tests\e2e-mosaic.mjs` · `node tests\visual.mjs <carpeta>` · `node tests\measure.mjs`
- Las pruebas usan `MOSAICO_DATA_DIR` (que además desactiva la instancia única) y el puerto 9333;
  la app del usuario puede seguir abierta. No la cierres ni sobrescribas su carpeta de `release`.

## Trampas conocidas
- Las vistas van en ventanas anfitrionas con `HWND_TOP`; la captura `PrintWindow` sin eso engaña.
- Cargo no está en el PATH: usar `build.ps1`. Enlazado estático de libunwind vía `crt-static`.
- Comando IPC nuevo: añadirlo en `build.rs`, `lib.rs` y `capabilities/main.json`.
- Atajos: `core/shortcuts.ts` y `src-tauri/src/keys.rs` deben nombrar las teclas igual.
- Las pruebas de arrastre con conversaciones nuevas comparan ids reales: el alias por dirección
  las llama a todas `c0`.
- wry lleva el foco a la interfaz en `WM_SETFOCUS`; `browser/mod.rs` lo devuelve a la vista que lo
  tenía (`keyboard`). Lo cubre `node tests\e2e-focus.mjs` (necesita primer plano).
- WebView2 no emite cambio de zoom cuando se asigna por código.
- `CapturePreview` tarda 1,5 s en páginas reales: la imagen de fondo usa `Page.captureScreenshot`
  con `fromSurface: false` (200 ms). Con las vistas ya ocultas la captura sale vacía.
- Una `{@const}` de un estado que se anula en el mismo clic se recalcula y falla: captura antes.
- Las vistas van por id de conversación: mover nunca recrea; una recuperada recibe id nuevo.
- Reorganizar solo con `model.move` (valida antes de mutar); la previsualización lo aplica a una copia.
- El menú nativo de `e2e.mjs` solo se deja teclear con la ventana en primer plano.
- No mantener prestado `MANAGER` mientras se llama a COM.

Más en `docs/ARQUITECTURA.md`.
