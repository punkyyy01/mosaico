# Sistema de diseño (0.4)

## Dirección
Herramienta de escritorio compacta para usar durante horas: grafito neutro, superficies planas,
un acento terracota y la interfaz propia un paso detrás de las páginas. La identidad sale del logo:
teselas rectangulares separadas por una junta. La ventana es el «mortero» (barra lateral y barra de
título) y la superficie de trabajo son las teselas (paneles con borde de 1 px y 6 px de junta).

Referencias consultadas (diciembre de 2026) y lo tomado de cada una:

| Referencia | Idea adoptada |
|---|---|
| Linear | Cromo atenuado respecto al contenido, pestañas compactas, menos separadores |
| Arc | Selector de espacio arriba, accesos fijos, controles que aparecen al acercarse |
| Zen | Pantalla dividida tratada como un elemento propio, con su distribución visible |
| Raycast | Buscador con secciones, acciones recientes y pie con lo que hará Intro |
| Claude Desktop | Calma, barra lateral sin ruido, barra de título integrada |

No se copia código, recursos ni composición exacta.

## Tokens y temas
La forma vive en `styles/tokens.css` (tipografía 11/12/13/15/20/28, espaciado 4/8/12/16/24/32,
radios 5/7/10/14, duraciones 90/150/220 ms, controles 28, fila 32, cabecera 34). Los colores de cada
tema viven en `core/theme.ts`, que los publica como variables CSS y los manda a Rust para la ventana:

| Tema | Carácter |
|---|---|
| Grafito (por defecto) | Grises neutros |
| Terracota | Grises cálidos |
| OLED | Negro puro |
| Claro | Papel neutro; el acento se oscurece para mantener contraste |

El acento se elige entre los predefinidos o libremente; el texto sobre él se calcula según su
luminancia. No escribas colores, radios ni duraciones sueltos en los componentes. `--header` debe
coincidir con `PANE_HEADER`, y `--border-w` con `PANE_BORDER`, en `core/layout.ts`.

## Jerarquía de la barra lateral
1. Espacio activo (selector superior; también crear, cambiar, renombrar, reordenar y eliminar).
2. Nueva conversación y nuevo mosaico.
3. Accesos rápidos (ocultables y reordenables).
4. «Fijadas» y «Abiertas».
5. Pie: inicio, cerradas, concentración, configuración y ocultar.

Cuatro cosas distintas, cuatro aspectos: conversación (fila con logotipo), grupo de pestañas (bloque
con icono de capas), mosaico (bloque con miniatura de su árbol real) y espacio (selector). No se
repiten contadores ni nombres. Las acciones secundarias aparecen con el ratón o el foco.

## Tipografía e iconos
Inter variable local. Iconos Lucide importados uno a uno desde `ui/Icon.svelte`; logotipos de
proveedor en `ui/ProviderIcon.svelte`. Sin emojis como iconografía.

## Reglas de composición
- El acento marca lo activo y la acción principal; nunca rellena superficies grandes.
- El panel activo lleva borde de acento solo si hay varios.
- La barra de pestañas internas solo existe con dos o más; el «+» va pegado a la última.
- En paneles estrechos se retiran antes los botones de navegación que el dominio.
- Sin degradados, brillos ni transparencias decorativas.
- Animaciones cortas de opacidad y posición. Con «reducir movimiento» las duraciones valen 0.

## Inicio y paneles vacíos
El inicio general (buscador, proveedores, recientes, mosaicos recientes, distribuciones y espacios)
es una pantalla aparte. Un panel vacío solo ofrece abrir, buscar o soltar una conversación, y lo
elegido nace en ese panel.

## Arrastre
Un solo motor (`ui/drag.svelte.ts`) para pestañas, filas, paneles, espacios y accesos rápidos.
- El destino se ve antes de soltar: rectángulos finales, línea de inserción o marca, y una etiqueta
  que dice lo que va a pasar.
- La cabecera de un panel añade pestaña; los bordes del contenido dividen; el centro agrupa.
- El selector de espacios y los grupos plegados se abren al detenerse encima; las listas se
  desplazan al acercarse a sus extremos; Esc o soltar fuera cancela.

## Barra de título
Integrada por defecto (se puede volver a la de Windows en Apariencia). Se conservan arrastrar,
doble clic, maximizar y ajustar: sobre el botón de maximizar hay una ventana nativa transparente
(`chrome.rs`) que responde `HTMAXBUTTON` para que Windows ofrezca sus distribuciones.

## Superponer sobre páginas
Las vistas web son ventanas nativas y tapan el HTML. Los menús son nativos. Para buscador,
configuración, diálogos y arrastres se toma una imagen de cada página visible, se oculta la vista y
se dibuja encima (`store.cover`/`uncover`). Todo elemento flotante nuevo debe pasar por ahí, o
colocarse fuera de la zona de las páginas (como los avisos).
