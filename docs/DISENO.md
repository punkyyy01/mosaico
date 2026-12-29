# Sistema de diseño

## Dirección
Escritorio cálido y oscuro, superficies continuas y separadores de 1 px. Las páginas de los
proveedores son el contenido; la interfaz propia se queda atrás. Referencia principal: la calma y
la barra lateral de Claude Desktop; de Linear, la precisión y los grupos discretos; de Raycast, el
buscador con teclado. No se copia código, recursos ni composición exacta.

## Tokens
La fuente única es `src/styles/tokens.css`: fondos (`--bg-app` < `--bg-surface` < `--bg-overlay` <
`--bg-raised`), texto en tres niveles, un acento terracota y un color de peligro, escala tipográfica
11/12/13/15/18/24, espaciado en múltiplos de 4, radios 4/7/12, dos sombras (solo flotantes),
duraciones 100/160/220 ms y alturas de control 28, fila 30 y cabecera 40.

No escribas colores, radios ni duraciones sueltos en los componentes. Los anchos propios de una
pieza (paleta, diálogo, columna de inicio) viven en su componente. `--header` debe coincidir con
`PANE_HEADER` en `core/layout.ts`, y los colores de la barra de título se repiten en
`browser/native.rs`.

## Tipografía e iconos
Inter variable local. Se prefirió a Geist y Manrope por su legibilidad en tamaños de 11 a 13 px y
sus cifras tabulares. Iconos Lucide, trazo uniforme, importados uno a uno desde `ui/Icon.svelte`.
Los logotipos de proveedor están en `ui/ProviderIcon.svelte`; un servicio propio usa el icono de su
sitio o su inicial. Sin emojis como iconografía.

## Reglas de composición
- El acento marca lo activo y la acción principal; nunca rellena superficies grandes.
- El panel activo lleva una línea superior solo si hay varios. Sin bordes alrededor de paneles.
- Las acciones secundarias aparecen al pasar el ratón o con el foco.
- Botones sin borde por defecto; `.primary`, `.secondary` y `.danger` en `styles/base.css`.
- Animaciones solo de opacidad y posición corta. La barra lateral no anima su anchura: obligaría a
  redimensionar las vistas web en cada fotograma.
- Con «reducir movimiento» en Windows las duraciones valen 0.

## Mosaicos y arrastre
- El icono de un mosaico se dibuja desde su árbol real (`LayoutIcon`); sin emojis.
- La barra de pestañas internas solo existe con dos o más; con una, la cabecera es el título.
- El destino se ve antes de soltar: rectángulos finales (discontinuos; en acento los que reciben lo
  arrastrado), línea de inserción en listas y una etiqueta que dice lo que va a pasar.
- Los destinos de otros espacios ocupan el pie de la barra para no tapar ni mover la lista.

## Superponer sobre páginas
Las vistas web son ventanas nativas y tapan el HTML. Los menús son nativos. Para buscador,
configuración, diálogos y arrastres se toma una imagen de cada página visible, se oculta la vista y
se dibuja encima (`store.cover`/`uncover`, `browser::snapshot`). Todo elemento flotante nuevo debe
pasar por ahí, o colocarse fuera de la zona de las páginas (como los avisos).
