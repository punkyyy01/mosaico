# Cambios

## 0.4.0-alpha.2 — 2026-12-30

- Corregido: al volver a la ventana (Alt+Tab o restaurar) el cursor se perdía del cuadro de texto, y
  Intro volvía a pulsar el último botón, cambiando de chat.
- Corregido: al abrir una pestaña aún sin cargar, el teclado no llegaba a la página.
- Los botones pulsados con el ratón ya no se quedan seleccionados.

## 0.4.0-alpha.1 — 2026-12-30

Rediseño completo de la interfaz. Los datos y sesiones se conservan; antes del primer guardado se
copia el estado anterior (`state.rev{N}.json`).

- Sistema visual nuevo, temas Grafito, Terracota, OLED y Claro, y color de acento.
- Barra de título integrada (opcional) con botones de ventana propios.
- Barra lateral con selector de espacio arriba, «Fijadas» y «Abiertas»; compacta rehecha.
- Pantalla de inicio general y paneles vacíos mínimos que abren la conversación en ese panel.
- Selector de distribuciones (dos columnas, dos filas, tres, principal y dos, 2×2, libre) y
  plantillas propias.
- Los accesos rápidos se arrastran a pestañas, grupos, paneles, mosaicos y espacios.
- Arrastre unificado, con previsualización, apertura al detenerse y desplazamiento automático.
- Buscador con acciones recientes; configuración con búsqueda y vista previa; recorrido de bienvenida.

## 0.3.0-alpha.7

- Selector permanente de espacios al pie de la barra lateral: cambiar con un clic, crear, renombrar, reordenar arrastrando y soltar encima conversaciones, paneles o mosaicos.
- Menús más cortos: solo lo aplicable, un único «Mover a» y las acciones de página agrupadas.
- X para cerrar la conversación en la cabecera del panel; «Cerrar panel» y «Cerrar mosaico» tienen iconos propios.
- Cerrar todas las no fijadas de un espacio.
- Al eliminar un espacio se puede trasladar su contenido a otro o cerrarlo.

## 0.3.0-alpha.6

- Corregido: abrir un segundo menú (tres puntos o clic derecho) fallaba con «plugin:resources|close not allowed by ACL».

## 0.3.0-alpha.5

- Ctrl+Tab y Ctrl+Shift+Tab recorren las pestañas del panel activo; si solo tiene una, siguen pasando entre pestañas principales.

## 0.3.0-alpha.4

- Cada panel con conversación muestra un botón «+» para abrir otra pestaña en él (antes solo aparecía con dos o más).
- Soltar una conversación en la cabecera de un panel la añade a sus pestañas; los bordes del contenido siguen dividiendo.
- La barra lateral separa las conversaciones de un mosaico por panel y permite pasar una de un panel a otro.
- El formato de datos no cambia respecto a 0.3.0-alpha.3.

## 0.3.0-alpha.3 — 2026-12-29 (sin publicar)

Las conversaciones dejan de estar atadas a un panel: cada espacio tiene pestañas principales que
pueden ser una conversación o un mosaico.

### Organización
- Pestañas individuales, mosaicos con divisiones libres y anidadas, y paneles con pestañas internas, todo a la vez en un espacio.
- Arrastrar para combinar, dividir, reordenar, extraer, mover entre mosaicos y espacios, combinar mosaicos e intercambiar paneles, con previsualización del resultado; Esc o soltar fuera cancela.
- Al detenerse sobre una pestaña principal durante un arrastre se muestra su contenido.
- Barra lateral con mosaicos plegables, icono según su distribución real, nombre y número de conversaciones. Desaparecen las secciones «Panel 1/2/3».
- Menús propios para pestaña, mosaico, conversación y panel; plantillas de distribución, «Equilibrar tamaños» y «Desagrupar».
- Cerrar un mosaico se puede deshacer entero.
- Buscador con conversaciones, mosaicos, «Desagrupar» y «Equilibrar».
- Atajos: Ctrl+1…9 para elegir pestaña principal y Ctrl+AvPág / RePág para las internas.

### Cambios que notarás
- Una distribución dividida de 0.2 se abre como un mosaico igual; las pestañas de un panel único pasan a ser pestañas independientes.
- Antes de la primera escritura se guarda el estado anterior en `state.rev2.json`.
- Desaparece la opción «Agrupar la lista lateral».
- Ctrl+Tab recorre pestañas principales, no las de un panel.

## Distribución — 29-12-2026

- Instalador de Windows (NSIS, por usuario) publicado en GitHub Releases.
- Licencia MIT.

## 0.2.0-alpha.2 — 2026-12-29

Rediseño completo de la interfaz. Sesiones, pestañas, espacios y preferencias se conservan.

### Interfaz
- Sistema de diseño propio (`docs/DISENO.md`), tipografía Inter local, iconos Lucide y logotipos de proveedor.
- Barra lateral nueva: nueva conversación, buscar, favoritos, selector de espacio y lista sin duplicados; completa, compacta u oculta.
- Pestañas verticales por defecto, agrupables por panel o proveedor; horizontales como opción.
- Cabecera de panel en una fila, con el origen a la vista (resaltado si es externo) y la dirección bajo demanda (Ctrl+L).
- Pantalla de inicio nueva, buscador de comandos (Ctrl+K), configuración por categorías, avisos con «Deshacer» y modo de concentración (Ctrl+Shift+F).
- Las páginas quedan visibles como imagen bajo diálogos y arrastres, con vista previa de dónde caerá la pestaña.
- Barra de título de Windows teñida a juego.

### Proveedores y pestañas
- Ordenar, ocultar, marcar favoritos, editar servicios propios y elegir el predeterminado.
- Copiar enlace y cerrar las demás.

### Cambios que notarás
- El buscador pasa de Ctrl+Shift+A a Ctrl+K (si no lo habías cambiado).
- El nuevo ejecutable está en `release\Mosaico-0.2.0-alpha.2`.
- Antes de la primera escritura se guarda el estado anterior en `state.rev1.json`.

### También desde 0.1

- Claude Code se abre directamente en una sesión de este PC: la aplicación arranca `claude remote-control` en la carpeta elegida (por defecto `dev\remoto`) y la apaga al salir.
- El panel activo se marca solo con una línea superior, y solo si hay varios paneles.
- Codex abre la aplicación (`/codex/cloud`) en lugar de la página comercial.

## 0.1.0-alpha.1 — 2026-12-29

Primera versión funcional.

- Pestañas, paneles divisibles anidados y espacios de trabajo.
- Vistas WebView2 propias por pestaña, con sesiones persistentes y sin IPC hacia la aplicación.
- ChatGPT, Codex, Claude, Claude Code, Gemini, Perplexity y servicios personalizados.
- Persistencia atómica con copia de seguridad y recuperación.
- Configuración, atajos configurables, suspensión, descargas, bandeja y diagnóstico.
- Pruebas unitarias, de extremo a extremo y script de medición.
