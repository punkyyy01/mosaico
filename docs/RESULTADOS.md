# Resultados (29-12-2026)

## Pruebas automáticas

| Conjunto | Resultado |
|---|---|
| Rust (`build.ps1 test`): persistencia, URL, atajos, descargas | 9/9 |
| TypeScript (`npm test`): modelo, geometría, atajos, restauración | 18/18 |
| Extremo a extremo sobre el `.exe` release (`node tests/e2e.mjs`) | 55/55, dos veces seguidas |
| `svelte-check` | 0 errores, 18 avisos de obsolescencia |

La prueba de extremo a extremo usa un servidor local y datos aislados; maneja la aplicación por el
protocolo de depuración de WebView2 y ventanas Win32. Incluye: restauración, aislamiento del IPC,
popup con `opener`, pestaña nueva, descargas sin sobrescribir, historial, zoom, paneles, arrastre,
menú nativo, atajo desde la página, espacios, suspensión, bandeja, instancia única, cierre forzado,
estado dañado, borrado de datos y persistencia de cookies, localStorage e IndexedDB.
Los arrastres y el teclado son sintéticos, no sustituyen la prueba con ratón y teclado reales.

Fallos reales que encontró y se corrigieron: vistas creadas detrás de la interfaz; zoom no
guardado; vistas sin recrear tras borrar datos; error del teclado con eventos sin elemento;
pestañas ocultas sin poder desplazarse. También se previno la pérdida de foco al renombrar.

## Rendimiento

Condiciones: Windows 11 Pro 10.0.26200, AMD Ryzen 5 7535HS, 15,3 GB de RAM, WebView2 159,
escala 125 %, build release, **sin iniciar sesión** (portadas públicas), 12–40 s tras abrir,
una sola ejecución por escenario. Memoria = suma del conjunto de trabajo **privado** de todo el
árbol de procesos. CPU = % de un núcleo durante 20 s.

| Escenario | Procesos | Memoria privada | Comprometida | CPU |
|---|---|---|---|---|
| Sin pestañas | 7 | 92 MB | 158 MB | 0,9 % |
| 1 pestaña (ChatGPT) | 8 | 172 MB | 282 MB | 2,2 % |
| 4 pestañas cargadas, 1 visible | 14 | 596 MB | 1024 MB | 4,6 % |
| Las mismas, 3 ocultas suspendidas | 14 | 261 MB | 910 MB | 1,8 % |
| 4 paneles visibles | 15 | 890 MB | 1103 MB | 20,6 % |

Desglose sin pestañas: núcleo 4 MB, interfaz (render) 15 MB, navegador 23 MB, GPU 39 MB,
servicios y gestor de fallos 11 MB. La interfaz estaba lista entre 0,63 y 0,71 s (arranque con
el equipo ya caliente; las páginas tardan lo que tarde la red).

El gasto dominante son las páginas. La suspensión reduce la memoria física (conjunto de trabajo),
no tanto la comprometida. El 20 % de CPU con cuatro portadas visibles se debe a lo que ejecutan
esas páginas (no se ha perfilado cuál). Binario: `mosaico.exe` 4,3 MB + `WebView2Loader.dll` 0,16 MB.
