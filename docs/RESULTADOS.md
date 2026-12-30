# Resultados de 0.4.0-alpha.1 (30-12-2026)

| Conjunto | Resultado |
|---|---|
| Rust (`build.ps1 test`) | 14/14 |
| TypeScript (`npm test`) | 42/42 |
| `node tests/e2e.mjs` | 80/80 |
| `node tests/e2e-mosaic.mjs` | 49/49 |
| `svelte-check` | 0 errores, 47 avisos de obsolescencia |

Revisión visual con `tests/visual.mjs` (datos ficticios, sin sesión, 125 %): 1600×900, 1366×728 y
900×600 px, los temas Grafito, Claro, Terracota y OLED, barra compacta y pestañas horizontales.

Rendimiento, una ejecución por escenario (mismas condiciones que en secciones anteriores):

| Escenario | Memoria | CPU |
|---|---|---|
| Sin pestañas | 100 MB | 0,3 % |
| 1 pestaña (ChatGPT) | 192 MB | 2,0 % |
| 4 pestañas, 1 visible | 702 MB | 7,3 % |
| Las mismas, 3 suspendidas | 363 MB | 1,1 % |
| 4 paneles visibles | 892 MB | 11,1 % |

Interfaz lista en 0,57–0,61 s.

---

# Resultados de 0.3.0-alpha.3 (29-12-2026)

## Pruebas automáticas

| Conjunto | Resultado |
|---|---|
| Rust (`build.ps1 test`) | 14/14 |
| TypeScript (`npm test`), con 60 000 operaciones aleatorias e invariantes | 38/38 |
| Mosaicos sobre el `.exe` (`node tests/e2e-mosaic.mjs`) | 42/42 |
| General sobre el `.exe` (`node tests/e2e.mjs`) | 76/77 |
| `svelte-check` | 0 errores, avisos de obsolescencia |

La única que falla es «Duplicar» desde el menú nativo: el menú se abre (se capturaron los de pestaña,
mosaico y conversación), pero ignora las teclas simuladas cuando la ventana de prueba no está en
primer plano. Pasó en las primeras ejecuciones del día. «Renombrar» falló una vez de forma aislada.

`e2e-mosaic.mjs` organiza 15 conversaciones con gestos de ratón sobre un servidor local y comprueba
que las 15 vistas conservan marca, texto sin enviar y posición de desplazamiento tras los
movimientos (no se recrean). Claude Code se prueba con un sustituto de `claude.exe`: **Remote
Control real no se ha vuelto a comprobar**. Sin probar: 100 %, 150 %, pantalla completa, segundo
monitor. `visual.mjs` no se ejecutó en esta etapa.

Fallos que encontraron las pruebas y se corrigieron: ids repetidos al duplicar un mosaico; un panel
vacío al dividir en una pestaña no visible; el destino se quedaba en la fila anterior al arrastrar
entre filas iguales; los paneles de arriba no se podían intercambiar; los destinos de otros espacios
tapaban las últimas filas; combinar dos mosaicos que no cabían al lado no probaba a apilarlos.

## Rendimiento

Windows 11 Pro 26200, Ryzen 5 7535HS, 15,3 GB, escala 125 %. Una ejecución por escenario.

| Escenario (portadas públicas, sin sesión) | Memoria 0.2 | Memoria 0.3 | CPU 0.3 |
|---|---|---|---|
| Sin pestañas | 99 MB | 96 MB | 0,6 % |
| 1 pestaña (ChatGPT) | 192 MB | 184 MB | 2,1 % |
| 4 pestañas, 1 visible | 680 MB | 714 MB | 14,8 % |
| Las mismas, 3 suspendidas | 340 MB | 340 MB | 2,0 % |
| Mosaico 2×2 | 913 MB | 947 MB | 32,6 % |

Memoria = conjunto de trabajo privado; CPU en % de un núcleo y muy sensible a lo que estén haciendo
las portadas en ese momento. Interfaz lista en 0,81–1,02 s (0.2: 0,52–0,87 s).

Con páginas locales: cambiar de mosaico 21–27 ms de media hasta tener los paneles; un paso al
redimensionar 16–20 ms de mediana, 38–46 ms en el percentil 90. `mosaico.exe` 4,97 MB; instalador
2,0 MB.

---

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
