# Arquitectura

## Decisión principal

Una ventana Win32 (Tauri 2) contiene:

1. **La interfaz propia**: un WebView de Tauri (Svelte 5 + TypeScript) con contenido local.
2. **Una vista por pestaña**: `CoreWebView2Controller` creado directamente desde Rust, cada uno en
   su ventana anfitriona (`STATIC` hija), colocada por encima de la interfaz.

Se descartó el «multiwebview» de Tauri (marcado como inestable). Con controllers propios:

- Las páginas externas **no son webviews de Tauri**: no existe IPC, ni scripts inyectados, ni
  objetos host. El aislamiento no depende de una lista de permisos.
- Hay acceso completo a la API de WebView2 (popups, descargas, suspensión, audio, iconos, atajos).
- Interfaz y páginas comparten **un solo entorno** (un único proceso de navegador); las páginas
  usan el perfil separado `web`.

Tauri frente a alternativas: el núcleo en reposo ocupa unos 4 MB de memoria privada
(ver RESULTADOS), por lo que no había motivo para cambiar de tecnología. La persistencia es un
JSON con escritura atómica en lugar de SQLite: el estado pesa unos KB y se guarda entero.

## Capas

```
src/lib/core/       Lógica pura (sin DOM ni Tauri), con pruebas
  model.ts            pestañas principales, mosaicos, movimientos, invariantes y migración
  layout.ts           árbol de paneles -> rectángulos
  shortcuts.ts        acciones y combinaciones
  providers.ts        registro de proveedores
src/lib/state/      store.svelte.ts: estado reactivo, casos de uso, persistencia, eventos
src/lib/platform/   bridge.ts: única frontera con Rust
src/lib/ui/         Componentes (solo presentación y entrada del usuario)
src/styles/         tokens.css: colores, tipografía, espaciado, radios

src-tauri/src/
  shell.rs            ventana principal, bandeja, cierre
  commands.rs         superficie IPC (17 comandos)
  browser/mod.rs      ciclo de vida, posición, suspensión y borrado de datos de las vistas
  browser/events.rs   eventos WebView2 -> `view-event`
  browser/native.rs   ShellExecute y diálogos de archivo
  persistence.rs      JSON atómico con copia de seguridad
  security.rs         validación de URL y hosts
  keys.rs             nombre canónico de atajos
  downloads.rs        nombres de archivo seguros
  diagnostics.rs      memoria por proceso
```

Dependencias en una sola dirección: `ui -> state -> core` y `state -> platform`.

## Modelo

```
AppState
  conversations{}                  id -> proveedor, dirección, título, zoom
  workspaces[] > tabs[] (MainTab)  > root: Node = Split(dir, ratio, a, b) | Pane(tabs: id[], active)
  closed[]                         conversaciones sueltas o mosaicos enteros
```

Una pestaña individual es una `MainTab` con un solo panel y una conversación; no hay dos motores.
Toda reorganización pasa por `move(origen, destino)`, que valida antes de mutar; `normalize`
quita paneles y pestañas vacíos y `checkInvariants` las comprueba en las pruebas. La
previsualización aplica el mismo movimiento a una copia, así que lo que se ve es lo que ocurre.

Cada vista nativa se identifica por el id de su conversación: cambiarla de sitio solo cambia su
rectángulo en `views_sync`, sin recrearla.

**Versión del estado.** `version: 2`, `revision: 4` (añade tema, acento, barra de título y plantillas). `readState` lee también el formato de 0.1/0.2, repara ids
repetidos y referencias rotas y declara lo que tocó; en ese caso se copia antes el archivo
(`state.preserved-*.json`). Si no se puede leer ni copiar, la aplicación no escribe.

## Flujo

- El modelo vive en TypeScript. Un efecto calcula **qué vistas deben verse y dónde**
  (`visibleViews`) y lo envía con `views_sync`. Rust crea las que falten (carga diferida), coloca
  las pedidas y oculta el resto. Es declarativo: no hay secuencias de órdenes que desincronizar.
- Rust devuelve hechos (título, URL, carga, descargas…) como `view-event`.
- Las vistas nativas tapan el HTML: bajo un diálogo, la configuración, el buscador o un arrastre
  se capturan, se ocultan y se pinta la imagen (ver `DISENO.md`).
  Los menús son nativos para no tener que ocultarlas.
- La barra de título integrada quita la decoración de Windows; `chrome.rs` aplica tema, color y
  la ventana transparente del botón de maximizar.

## Hilos

Los objetos COM viven en el hilo principal (`thread_local`). Los comandos son síncronos y se
ejecutan en él. Regla: **no mantener prestado el gestor mientras se llama a COM** (puede reentrar).

## Seguridad

- CSP estricta en la interfaz; sin recursos remotos (los iconos llegan como data URL).
- ACL de comandos generada en `build.rs`; solo la ventana `main`.
- En las páginas: sin objetos host, sin mensajería web, sin autoguardado de contraseñas ni
  autocompletado; se bloquea la navegación a los hosts internos de Tauri.
- Solo URL `http`/`https` desde la interfaz. Los permisos (cámara, micrófono…) los pregunta
  WebView2; no se conceden automáticamente. No se falsifica el agente de usuario.

## Añadir un proveedor

Una entrada en `providers.ts`. El usuario puede añadir URL propias desde Configuración.

## Preparado para más adelante

Una integración con Claude Code CLI o Codex CLI sería un tipo de panel nuevo junto a `Pane`
en el árbol (`Node`) y un módulo Rust propio; no se ha implementado nada de ello.
