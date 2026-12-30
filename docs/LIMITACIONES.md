# Limitaciones conocidas (0.4.0-alpha.1)

## Proveedores y navegador integrado

- **Inicios de sesión sin verificar.** Las portadas de ChatGPT, Claude/Claude Code, Gemini y
  Perplexity cargan, pero ningún inicio de sesión se ha probado. Google en particular puede
  rechazar navegadores integrados. Alternativas: correo/contraseña del propio servicio, o
  «Abrir en el navegador predeterminado». No se suplanta ningún navegador ni se copian cookies.
- Los «passkeys», Windows Hello y extensiones del navegador pueden no estar disponibles.
- Las notificaciones push con la aplicación cerrada no funcionan (WebView2 no las admite); las
  notificaciones de página están sin verificar.
- La segunda descarga automática de una misma página muestra un aviso de Edge pidiendo permiso.
- Los popups de autenticación se abren en ventanas propias de WebView2, fuera de las pestañas.
  Si un sitio abre un popup con dimensiones, se trata como popup aunque no sea de acceso.

## Interfaz

- Las vistas web son ventanas nativas: bajo diálogos, configuración, buscador y arrastres se
  muestra una **imagen fija** de cada página. Tarda unas décimas en abrir; si la captura no llega a
  tiempo, se ve el fondo con el título. Un vídeo o una respuesta en curso no se mueven mientras tanto.
- Los menús contextuales usan el estilo de Windows.
- Los temas cambian la interfaz de Mosaico; cada página de proveedor decide el suyo. Puede que siga
  el esquema claro/oscuro de la ventana al recargar (sin verificar con sesión iniciada).
- El menú de distribuciones de Windows 11 sobre el botón de maximizar integrado: la prueba confirma
  que Windows reconoce el botón y que maximiza, pero el desplegable no se ha comprobado a la vista.
  Si no aparece, Win+Z funciona, o elige la barra de título de Windows en Apariencia.
- Los favoritos son proveedores; para tener a mano una conversación, fíjala.
- En paneles estrechos la cabecera retira controles; siguen en el menú «···».
- Por debajo de 860 px de ancho la barra lateral pasa sola a compacta.

## Mosaicos

- Un panel mide como mínimo 280×190. Un movimiento que no quepa se rechaza; con dos mosaicos grandes
  hace falta una ventana más alta o ancha, u ocultar la barra lateral.
- Si la ventana se hace más pequeña que el mínimo del mosaico, los paneles se encogen en proporción;
  no hay desplazamiento.
- Al recuperar algo cerrado la página se carga de nuevo: vuelven dirección y distribución, no el
  historial ni el texto sin enviar.
- El arrastre es con ratón o lápiz. Con teclado se reorganiza desde los menús y el buscador.
- No se arrastra hacia fuera de la ventana: no hay ventanas separadas.

## Suspensión y memoria

- Suspender usa `TrySuspend`: conserva la página, pausa sus scripts; el motor puede negarse.
- La detección de «texto sin enviar» revisa campos de texto del documento principal; no ve
  marcos incrustados de otro origen ni archivos adjuntos sin texto. Por eso Claude Code y Codex
  están excluidos de la suspensión por defecto.
- No se puede saber si una página tiene una tarea en curso. Si un servicio trabaja en segundo
  plano en el navegador, márcalo «No suspender nunca».
- «Liberar memoria» recarga la pestaña al volver (se pierde lo no enviado).

## Sistema

- Instalador y ejecutable sin firmar; no hay actualizaciones automáticas.
- Tamaño y posición de la ventana se guardan en `%APPDATA%\dev.local.mosaico`, también si se usa
  `MOSAICO_DATA_DIR`. Probado en un solo monitor, al 125 %.
- WebView2 es un componente de Microsoft con sus propios ajustes de diagnóstico y SmartScreen;
  la aplicación no añade telemetría ni desactiva esas protecciones.
- Si la interfaz propia se bloqueara, cerrar la ventana dos veces fuerza la salida.
- La compilación usa el toolchain portátil del proyecto de investigación anterior.
- `svelte-check`: 0 errores y 47 avisos por sintaxis de Svelte marcada como obsoleta
  (`class:`, `use:`, `{@const}`). Pendiente de migrar.
