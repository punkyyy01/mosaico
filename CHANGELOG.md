# Cambios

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
