# Resultados de 0.2.0-alpha.2 (29-12-2026)

## Pruebas automáticas

| Conjunto | Resultado |
|---|---|
| Rust (`build.ps1 test`) | 13/13 |
| TypeScript (`npm test`) | 26/26 |
| Extremo a extremo sobre el `.exe` release (`node tests/e2e.mjs`) | 77/77 |
| `svelte-check` | 0 errores, 26 avisos de obsolescencia |

La prueba de extremo a extremo usa un servidor local, datos aislados, un sustituto de `claude.exe` y
ratón y teclado sintéticos. No sustituye la prueba con hardware real.

Fallos reales que encontró y se corrigieron en esta etapa: «Deshacer» no hacía nada; los destinos de
otros espacios desplazaban la lista durante el arrastre; en paneles estrechos las pestañas
horizontales quedaban con anchura cero. La revisión de capturas encontró además: fondo negro bajo
buscador y diálogos en páginas reales, y el selector de espacio duplicado en modo horizontal.

## Revisión visual
`node tests/visual.mjs` con datos ficticios, sin iniciar sesión, al 125 %: 1366×728 y 900×600
píxeles físicos. Sin revisar: 100 %, 150 %, ventana maximizada y segundo monitor.

## Rendimiento

Windows 11 Pro 26200, Ryzen 5 7535HS, 15,3 GB, escala 125 %, portadas públicas sin sesión, una
ejecución por escenario. Memoria = conjunto de trabajo privado de todo el árbol de procesos.

| Escenario | Memoria 0.1 | Memoria 0.2 | CPU 0.1 | CPU 0.2 |
|---|---|---|---|---|
| Sin pestañas | 92 MB | 99 MB | 0,9 % | 0,2 % |
| 1 pestaña (ChatGPT) | 172 MB | 192 MB | 2,2 % | 1,5 % |
| 4 pestañas, 1 visible | 596 MB | 680 MB | 4,6 % | 5,9 % |
| Las mismas, 3 suspendidas | 261 MB | 340 MB | 1,8 % | 2,3 % |
| 4 paneles visibles | 890 MB | 913 MB | 20,6 % | 16,3 % |

CPU en % de un núcleo. Las cifras de 0.1 son de una medición anterior, no de la misma sesión (la 0.1
no se pudo ejecutar en paralelo sin interferir con la aplicación en uso), y las portadas pueden
haber cambiado: las diferencias no son atribuibles solo a la interfaz. Interfaz lista en 0,52–0,87 s
(0.1: 0,63–0,71 s). `mosaico.exe`: 4,50 → 4,96 MB (fuente, logotipos e iconos).
