# Limitaciones conocidas (0.1.0-alpha.1)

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

- Las vistas web son ventanas nativas: bajo diálogos, configuración, buscador y **mientras se
  arrastra** (pestañas, paneles, divisores) se ocultan y se ve el título en su lugar.
- El diseño es provisional. Los menús contextuales usan el estilo de Windows.
- Con muchas pestañas en un panel estrecho, la barra se desplaza con la rueda; no hay menú de
  desbordamiento.

## Suspensión y memoria

- Suspender usa `TrySuspend`: conserva la página, pausa sus scripts; el motor puede negarse.
- La detección de «texto sin enviar» revisa campos de texto del documento principal; no ve
  marcos incrustados de otro origen ni archivos adjuntos sin texto. Por eso Claude Code y Codex
  están excluidos de la suspensión por defecto.
- No se puede saber si una página tiene una tarea en curso. Si un servicio trabaja en segundo
  plano en el navegador, márcalo «No suspender nunca».
- «Liberar memoria» recarga la pestaña al volver (se pierde lo no enviado).

## Sistema

- Ejecutable sin firmar y sin instalador; no hay actualizaciones automáticas.
- Tamaño y posición de la ventana se guardan en `%APPDATA%\dev.local.mosaico`, también si se usa
  `MOSAICO_DATA_DIR`. Probado en un solo monitor.
- WebView2 es un componente de Microsoft con sus propios ajustes de diagnóstico y SmartScreen;
  la aplicación no añade telemetría ni desactiva esas protecciones.
- Si la interfaz propia se bloqueara, cerrar la ventana dos veces fuerza la salida.
- La compilación usa el toolchain portátil del proyecto de investigación anterior.
- `svelte-check`: 0 errores y 18 avisos por sintaxis de Svelte marcada como obsoleta
  (`class:`, `use:`, `{@const}`). Pendiente de migrar.
