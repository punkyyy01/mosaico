# Mosaico (nombre provisional) — 0.1.0-alpha.1

Espacio de trabajo de escritorio para usar varios servicios de IA a la vez (ChatGPT, Codex,
Claude, Claude Code, Gemini, Perplexity y cualquier URL que añadas), en pestañas y paneles,
con las interfaces web oficiales y tus propias cuentas. Windows 11 x64.

## Usar

Ejecuta `release\Mosaico\mosaico.exe`. No necesita servidores ni instalación.
`WebView2Loader.dll` debe estar junto al `.exe`. Requiere el runtime **Microsoft Edge WebView2**
(incluido en Windows 11).

Al no estar firmado, SmartScreen puede avisar la primera vez.

## Claude Code Remote Control

1. En tu sesión local de Claude Code (o Claude Desktop) ejecuta `/remote-control`.
2. En Mosaico abre **Claude Code** e inicia sesión con tu cuenta.
3. Elige la sesión. Puedes abrir varias pestañas independientes.

Archivos, comandos, MCP, skills y permisos los sigue gestionando el proceso local de Claude Code;
Mosaico solo muestra la interfaz web.

## Funciones

- **Pestañas:** crear, cerrar, duplicar, reordenar arrastrando, renombrar (doble clic), fijar,
  recuperar cerradas, título e icono automáticos, estado de carga, error, audio y suspensión.
- **Paneles:** divisiones horizontales, verticales y anidadas; redimensionar; mover pestañas
  (al centro o a un borde de otro panel); intercambiar; expandir y restaurar; cerrar conservando
  las pestañas.
- **Espacios de trabajo:** opcionales, con nombre, color, icono y distribución propia.
- **Barra lateral:** ocultable y redimensionable, con servicios, espacios, fijadas, abiertas,
  recientes y cerradas. Buscador de pestañas, espacios y servicios.
- **Navegación:** atrás, adelante, recarga, dirección editable, zoom por pestaña, popups de
  autenticación, descargas, abrir en el navegador predeterminado.
- **Configuración:** inicio, cierre (salir, bandeja, minimizar), proveedor predeterminado,
  suspensión, descargas, enlaces externos, servicios propios, atajos, diagnóstico de memoria,
  borrado de datos y restablecimiento.

## Atajos por defecto

| Acción | Atajo |
|---|---|
| Nueva / cerrar / reabrir pestaña | Ctrl+T / Ctrl+W / Ctrl+Shift+T |
| Pestaña siguiente / anterior | Ctrl+Tab / Ctrl+Shift+Tab |
| Buscar · Configuración · Barra lateral | Ctrl+Shift+A · Ctrl+, · Ctrl+Shift+B |
| Dividir a la derecha / abajo | Ctrl+Shift+D / Ctrl+Shift+E |
| Expandir panel · Panel siguiente | Ctrl+Shift+Enter · F6 |
| Espacio siguiente / anterior | Ctrl+Shift+AvPág / RePág |

Se cambian en Configuración. Solo actúan con la ventana de Mosaico enfocada.

## Datos

- Estado (distribución, pestañas, preferencias): `%APPDATA%\dev.local.mosaico\state.json`
  (con copia `.bak`).
- Sesiones web (cookies, almacenamiento): perfil WebView2 en `%LOCALAPPDATA%\dev.local.mosaico`.
- La variable `MOSAICO_DATA_DIR` cambia la ubicación de estado y sesiones.

## Compilar y probar

Usa el toolchain portátil Rust + llvm-mingw (por defecto el de
`..\investigacion-gestor-ventanas\toolchain`, en solo lectura; otro con `-Toolchain`) y Node 22+.

```powershell
.\build.ps1 build
.\build.ps1 test
npm test
node tests\e2e.mjs
node tests\measure.mjs
```

`e2e.mjs` abre la aplicación y mueve su ventana durante unos dos minutos.

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md)
- [Limitaciones conocidas](docs/LIMITACIONES.md)
- [Comprobaciones manuales pendientes](docs/PRUEBAS_MANUALES.md)
- [Resultados de pruebas y rendimiento](docs/RESULTADOS.md)
