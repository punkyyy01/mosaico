# Cambios

## Sin publicar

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
