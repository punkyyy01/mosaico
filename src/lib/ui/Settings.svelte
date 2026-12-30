<script lang="ts">
  import { version } from "../../../package.json";
  import * as model from "../core/model";
  import { normalizeUrl } from "../core/providers";
  import { fold } from "../core/search";
  import { ACTIONS, comboFromEvent, defaultShortcuts, rejectReason } from "../core/shortcuts";
  import { ACCENTS, THEMES, themeOf } from "../core/theme";
  import type { Provider } from "../core/types";
  import * as bridge from "../platform/bridge";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Diagnostics from "./Diagnostics.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import Mark from "./Mark.svelte";
  import ProviderIcon from "./ProviderIcon.svelte";
  import ShapePreview from "./ShapePreview.svelte";

  const SECTIONS: { id: string; label: string; icon: IconName }[] = [
    { id: "general", label: "General", icon: "sliders" },
    { id: "appearance", label: "Apariencia", icon: "palette" },
    { id: "navigation", label: "Navegación", icon: "navigation" },
    { id: "tabs", label: "Pestañas y paneles", icon: "panels" },
    { id: "providers", label: "Proveedores", icon: "globe" },
    { id: "workspaces", label: "Espacios de trabajo", icon: "layers" },
    { id: "performance", label: "Rendimiento", icon: "performance" },
    { id: "privacy", label: "Privacidad", icon: "shield" },
    { id: "shortcuts", label: "Atajos de teclado", icon: "keyboard" },
    { id: "about", label: "Acerca de Mosaico", icon: "info" },
  ];

  // Índice del buscador de ajustes: texto visible y sección donde está.
  const INDEX: [string, string, string?][] = [
    ["Al iniciar", "general", "restaurar sesión limpio"],
    ["Proveedor predeterminado", "general", "nueva conversación"],
    ["Al cerrar la ventana", "general", "bandeja minimizar salir"],
    ["Tema", "appearance", "grafito terracota oled claro oscuro color"],
    ["Color de acento", "appearance", "personalizar color"],
    ["Barra de título", "appearance", "integrada windows marco"],
    ["Barra lateral compacta", "appearance", "iconos"],
    ["Mostrar barra lateral", "appearance"],
    ["Accesos rápidos", "appearance", "favoritos fila"],
    ["Bienvenida", "appearance", "recorrido tutorial ayuda"],
    ["Descargas", "navigation", "carpeta archivos"],
    ["Enlaces que abren ventana nueva", "navigation", "externos navegador"],
    ["Claude Code en este PC", "navigation", "remote control carpeta"],
    ["Posición de las pestañas", "tabs", "horizontal vertical"],
    ["Plantillas de distribución", "tabs", "mosaico guardar"],
    ["Proveedores y favoritos", "providers", "añadir ocultar ordenar servicio"],
    ["Espacios de trabajo", "workspaces", "color icono"],
    ["Suspender pestañas ocultas", "performance", "memoria"],
    ["Diagnóstico", "performance", "procesos memoria"],
    ["Borrar datos de navegación", "privacy", "cookies sesiones caché"],
    ["Restablecer configuración", "privacy"],
    ["Carpeta de datos", "privacy"],
    ["Atajos de teclado", "shortcuts", "combinaciones"],
    ["Versión y licencias", "about"],
  ];
  let query = $state("");
  const found = $derived(
    query.trim() ? INDEX.filter(([title, , extra]) => fold(query).split(/\s+/).every((w) => fold(`${title} ${extra ?? ""}`).includes(w))) : [],
  );
  function go(title: string, section: string) {
    ui.settingsSection = section;
    query = "";
    // Lleva a la vista la fila buscada y la señala un instante.
    setTimeout(() => {
      const row = [...document.querySelectorAll<HTMLElement>(".screen .page strong, .screen .page h2")].find((e) => e.textContent === title);
      const target = row?.closest<HTMLElement>(".row, h2") ?? row;
      target?.scrollIntoView({ block: "center" });
      target?.classList.add("flash");
      setTimeout(() => target?.classList.remove("flash"), 1400);
    }, 30);
  }

  const theme = $derived(themeOf(app.settings.theme));
  const accent = $derived(app.settings.accent ?? theme.accent);

  const settings = $derived(app.settings);
  const current = $derived(SECTIONS.find((s) => s.id === ui.settingsSection) ?? SECTIONS[0]);

  let name = $state("");
  let address = $state("");
  let color = $state("#8b8f98");
  let editing = $state<Provider | null>(null);
  let capturing = $state<string | null>(null);
  let shortcutError = $state("");

  function add(event: SubmitEvent) {
    event.preventDefault();
    if (store.addCustomProvider(name, address, color)) name = address = "";
  }

  function saveProvider(event: SubmitEvent) {
    event.preventDefault();
    if (!editing) return;
    const url = normalizeUrl(editing.url);
    if (!editing.name.trim() || !url) return store.toast("Indica un nombre y una dirección web válida.");
    const target = app.customProviders.find((p) => p.id === editing!.id);
    if (target) Object.assign(target, { name: editing.name.trim(), url, color: editing.color });
    editing = null;
  }

  function removeProvider(p: Provider) {
    ui.dialog = {
      kind: "confirm",
      title: `Quitar «${p.name}»`,
      message: "Dejará de aparecer en la lista. Las pestañas abiertas y tu sesión en el sitio se conservan.",
      confirm: "Quitar",
      run: () => store.removeCustomProvider(p.id),
    };
  }

  function capture(event: KeyboardEvent, id: string) {
    if (capturing !== id) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") return (capturing = null);
    const combo = comboFromEvent(event);
    if (!combo) return;
    const clash = ACTIONS.find((a) => a.id !== id && settings.shortcuts[a.id] === combo);
    shortcutError = rejectReason(combo) ?? (clash ? `Ya está asignada a «${clash.label}».` : "");
    if (shortcutError) return;
    settings.shortcuts[id] = combo;
    capturing = null;
  }

  async function chooseFolder() {
    const folder = await bridge.pickFolder().catch((e) => (store.toast(String(e)), null));
    if (folder) {
      settings.downloadDir = folder;
      settings.downloadMode = "folder";
    } else if (!settings.downloadDir) settings.downloadMode = "default";
  }

  async function chooseRemoteFolder() {
    const folder = await bridge.pickFolder().catch((e) => (store.toast(String(e)), null));
    if (folder) store.setRemote(settings.remoteControl, folder);
  }

  function toggleProtected(id: string, on: boolean) {
    settings.protectedProviders = on ? [...settings.protectedProviders, id] : settings.protectedProviders.filter((p) => p !== id);
  }

  const count = (id: string) => app.workspaces.find((w) => w.id === id)!.tabs.reduce((n, t) => n + model.conversationsOf(t.root).length, 0);
</script>

<!-- Fila de preferencia: nombre, explicación opcional y control. -->
{#snippet text(title: string, help?: string)}
  <span class="text"><strong>{title}</strong>{#if help}<small>{help}</small>{/if}</span>
{/snippet}

<div class="screen" role="dialog" aria-modal="true" aria-label="Configuración">
  <nav>
    <button class="back" onclick={store.closeOverlay} title="Volver (Esc)"><Icon name="back" size={15} /> <span>Configuración</span></button>
    <input type="search" data-capture-keys placeholder="Buscar ajustes" aria-label="Buscar ajustes" bind:value={query} onkeydown={(e) => { if (e.key === "Enter" && found[0]) go(found[0][0], found[0][1]); if (e.key === "Escape") query ? (query = "") : store.closeOverlay(); }} />
    {#if query.trim()}
      {#each found as [title, section] (title)}
        <button class="item result" onclick={() => go(title, section)}><span class="ellipsis">{title}</span><small>{SECTIONS.find((s) => s.id === section)?.label}</small></button>
      {:else}
        <p class="note">Ningún ajuste coincide.</p>
      {/each}
    {/if}
    {#each query.trim() ? [] : SECTIONS as s (s.id)}
      <button class="item" class:current={s.id === current.id} aria-current={s.id === current.id} onclick={() => (ui.settingsSection = s.id)}>
        <Icon name={s.icon} size={15} /><span>{s.label}</span>
      </button>
    {/each}
  </nav>

  <div class="body">
    {#key current.id}
      <div class="page">
        <h1>{current.label}</h1>

        {#if current.id === "general"}
          <label class="row">
            {@render text("Al iniciar")}
            <select bind:value={settings.startup}>
              <option value="restore">Restaurar la sesión anterior</option>
              <option value="fresh">Empezar en limpio (conserva espacios y fijadas)</option>
            </select>
          </label>
          <label class="row">
            {@render text("Proveedor predeterminado", "El que abre «Nueva conversación».")}
            <select bind:value={settings.defaultProvider}>
              {#each store.providers() as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
            </select>
          </label>
          <label class="row">
            {@render text("Al cerrar la ventana")}
            <select bind:value={settings.closeAction}>
              <option value="exit">Salir de la aplicación</option>
              <option value="tray">Ocultar en la bandeja del sistema</option>
              <option value="minimize">Minimizar</option>
            </select>
          </label>

        {:else if current.id === "appearance"}
          <h2 class="first">Tema</h2>
          <div class="themes">
            {#each THEMES as t (t.id)}
              <button class="theme" aria-pressed={settings.theme === t.id} onclick={() => (settings.theme = t.id)}>
                <!-- Miniatura de la aplicación con los colores del tema. -->
                <svg viewBox="0 0 120 72" aria-hidden="true">
                  <rect width="120" height="72" fill={t.bg} />
                  <rect x="6" y="8" width="22" height="5" rx="2" fill={t.text} opacity="0.7" />
                  <rect x="6" y="19" width="26" height="7" rx="2" fill={t.text} opacity="0.12" />
                  <rect x="6" y="30" width="20" height="4" rx="2" fill={t.text} opacity="0.3" />
                  <rect x="6" y="39" width="24" height="4" rx="2" fill={t.text} opacity="0.3" />
                  <rect x="38" y="12" width="38" height="54" rx="3" fill={t.surface} stroke={settings.accent ?? t.accent} />
                  <rect x="79" y="12" width="35" height="54" rx="3" fill={t.surface} />
                  <rect x="44" y="18" width="20" height="4" rx="2" fill={t.text} opacity="0.6" />
                  <rect x="44" y="55" width="26" height="6" rx="3" fill={settings.accent ?? t.accent} />
                </svg>
                <strong>{t.name}</strong><small>{t.help}</small>
              </button>
            {/each}
          </div>
          <div class="row">
            {@render text("Color de acento", "Selección, panel activo y acciones principales.")}
            <div class="swatches">
              <button class="swatch auto" aria-pressed={!settings.accent} title="El del tema" aria-label="Acento del tema" style:--swatch={theme.accent} onclick={() => (settings.accent = null)}></button>
              {#each ACCENTS as c (c)}
                <button class="swatch" aria-pressed={settings.accent === c} aria-label="Acento {c}" style:--swatch={c} onclick={() => (settings.accent = c)}></button>
              {/each}
              <input type="color" aria-label="Color de acento personalizado" value={accent} onchange={(e) => (settings.accent = e.currentTarget.value)} />
            </div>
          </div>
          <div class="preview" aria-label="Vista previa">
            <span class="section-label">Vista previa</span>
            <span class="sample">Conversación activa</span>
            <button class="primary" tabindex="-1">Acción principal</button>
            <input type="checkbox" class="switch" checked tabindex="-1" aria-label="Interruptor de ejemplo" />
          </div>
          <h2>Ventana y barra lateral</h2>
          <label class="row">
            {@render text("Barra de título", "Integrada ahorra altura y conserva ajustar, maximizar y arrastrar.")}
            <select bind:value={settings.titleBar}>
              <option value="integrated">Integrada en Mosaico</option>
              <option value="system">La de Windows</option>
            </select>
          </label>
          <label class="row">
            {@render text("Accesos rápidos", "La fila de proveedores favoritos. Se eligen y ordenan en Proveedores.")}
            <input type="checkbox" class="switch" bind:checked={settings.showQuickAccess} />
          </label>
          <div class="row">
            {@render text("Bienvenida", "Las funciones principales en cuatro puntos.")}
            <button class="secondary" onclick={() => (ui.dialog = { kind: "welcome" })}>Ver recorrido</button>
          </div>
          <label class="row">
            {@render text("Barra lateral compacta", "Solo iconos.")}
            <input type="checkbox" class="switch" bind:checked={app.sidebar.compact} />
          </label>
          <label class="row">
            {@render text("Mostrar barra lateral", `Atajo: ${settings.shortcuts.toggleSidebar}`)}
            <input type="checkbox" class="switch" bind:checked={app.sidebar.visible} />
          </label>
          <p class="note">Las animaciones se desactivan solas si Windows tiene reducidos los efectos de animación.</p>

        {:else if current.id === "navigation"}
          <label class="row">
            {@render text("Descargas")}
            <select bind:value={settings.downloadMode} onchange={() => settings.downloadMode === "folder" && !settings.downloadDir && chooseFolder()}>
              <option value="default">Carpeta Descargas de Windows</option>
              <option value="folder">Una carpeta concreta</option>
              <option value="ask">Preguntar cada vez</option>
            </select>
          </label>
          {#if settings.downloadMode === "folder"}
            <div class="row">{@render text("Carpeta de descargas", settings.downloadDir ?? "Sin elegir")}<button class="secondary" onclick={chooseFolder}>Cambiar…</button></div>
          {/if}
          <label class="row">
            {@render text("Enlaces a otros sitios que abren ventana nueva")}
            <select bind:value={settings.externalLinks}>
              <option value="tab">En una pestaña de Mosaico</option>
              <option value="browser">En el navegador predeterminado</option>
            </select>
          </label>
          <h2>Claude Code en este PC</h2>
          <label class="row">
            {@render text("Abrir en una sesión de este equipo", "Usa Remote Control de Claude Code. Mientras está encendido, tu cuenta de Claude puede trabajar en la carpeta elegida; se pide permiso antes de actuar.")}
            <input type="checkbox" class="switch" checked={settings.remoteControl} onchange={(e) => store.setRemote(e.currentTarget.checked)} />
          </label>
          <div class="row">
            {@render text("Carpeta de trabajo", settings.remoteFolder ?? "dev\\remoto, en tu carpeta de usuario")}
            <button class="secondary" onclick={chooseRemoteFolder}>Cambiar…</button>
          </div>
          {#if ui.remote?.error}<p class="note error">{ui.remote.error}</p>
          {:else if ui.remote?.running}<p class="note">{ui.remote.sessionUrl ? "Conectado." : "Conectando…"}</p>{/if}

        {:else if current.id === "tabs"}
          <label class="row">
            {@render text("Posición de las pestañas")}
            <select bind:value={settings.tabLayout}>
              <option value="vertical">Verticales, en la barra lateral</option>
              <option value="horizontal">Horizontales, sobre la superficie</option>
            </select>
          </label>
          <p class="note">Para combinar, arrastra una pestaña sobre otra o hasta el borde de un panel; en el centro queda como pestaña interna. Doble clic en un separador iguala los dos lados.</p>
          <h2>Plantillas de distribución</h2>
          {#each app.templates as t (t.id)}
            <div class="row">
              <span class="thumb"><ShapePreview shape={t.shape} width={44} height={28} /></span>
              <input type="text" data-capture-keys class="grow" aria-label="Nombre de la plantilla" maxlength="40" value={t.name} onchange={(e) => { const v = e.currentTarget.value.trim(); if (v) t.name = v; else e.currentTarget.value = t.name; }} />
              <button class="link" onclick={() => (app.templates = app.templates.filter((x) => x.id !== t.id))}>Eliminar</button>
            </div>
          {:else}
            <p class="note">Aún no hay ninguna. Desde un mosaico: «Distribución → Guardar como plantilla».</p>
          {/each}

        {:else if current.id === "providers"}
          <p class="note">La estrella los muestra como acceso rápido; el ojo los oculta de las listas.</p>
          {#each store.allProvidersOrdered() as p, index (p.id)}
            {@const hidden = settings.hiddenProviders.includes(p.id)}
            {@const favorite = settings.favoriteProviders.includes(p.id)}
            {@const custom = app.customProviders.some((c) => c.id === p.id)}
            {#if editing?.id === p.id}
              <form class="row edit" onsubmit={saveProvider}>
                <input type="text" data-capture-keys aria-label="Nombre" maxlength="40" bind:value={editing.name} />
                <input type="text" data-capture-keys aria-label="Dirección" class="grow" bind:value={editing.url} />
                <input type="color" aria-label="Color" bind:value={editing.color} />
                <button type="button" class="secondary" onclick={() => (editing = null)}>Cancelar</button>
                <button type="submit" class="primary">Guardar</button>
              </form>
            {:else}
              <div class="row provider" class:hidden>
                <ProviderIcon providerId={p.id} size={18} />
                <span class="text"><strong class="ellipsis">{p.name}</strong>{#if custom}<small class="ellipsis">{p.url}</small>{/if}</span>
                {#if settings.defaultProvider === p.id}<span class="badge">Predeterminado</span>
                {:else if !hidden}<button class="link" onclick={() => (settings.defaultProvider = p.id)}>Usar por defecto</button>{/if}
                {#if custom}
                  <button class="link" onclick={() => (editing = { ...p })}>Editar</button>
                  <button class="link" onclick={() => removeProvider(p)}>Quitar</button>
                {/if}
                <button class="icon" class:on={favorite} aria-pressed={favorite} title={favorite ? "Quitar de favoritos" : "Marcar como favorito"} aria-label="Favorito {p.name}" onclick={() => store.toggleFavorite(p.id)}><Icon name="star" size={15} /></button>
                <button class="icon" aria-pressed={hidden} title={hidden ? "Mostrar" : "Ocultar"} aria-label="Ocultar {p.name}" onclick={() => store.toggleHidden(p.id)}><Icon name={hidden ? "eyeOff" : "eye"} size={15} /></button>
                <button class="icon" title="Subir" aria-label="Subir {p.name}" disabled={index === 0} onclick={() => store.moveProvider(p.id, -1)}><Icon name="chevronUp" size={15} /></button>
                <button class="icon" title="Bajar" aria-label="Bajar {p.name}" disabled={index === store.allProvidersOrdered().length - 1} onclick={() => store.moveProvider(p.id, 1)}><Icon name="chevronDown" size={15} /></button>
              </div>
            {/if}
          {/each}
          <h2>Añadir un servicio</h2>
          <form class="row edit" onsubmit={add}>
            <input type="text" data-capture-keys placeholder="Nombre" maxlength="40" bind:value={name} />
            <input type="text" data-capture-keys placeholder="https://…" class="grow" bind:value={address} />
            <input type="color" aria-label="Color" bind:value={color} />
            <button class="secondary" type="submit">Añadir</button>
          </form>

        {:else if current.id === "workspaces"}
          {#each app.workspaces as w, index (w.id)}
            <div class="row">
              <span class="glyph" style:color={w.color}>{w.icon}</span>
              <span class="text"><strong class="ellipsis">{w.name}</strong><small>{count(w.id)} {count(w.id) === 1 ? "pestaña" : "pestañas"}</small></span>
              <button class="link" onclick={() => (ui.dialog = { kind: "workspace", id: w.id })}>Editar</button>
              <button class="link" disabled={app.workspaces.length === 1} onclick={() => store.removeWorkspace(w.id)}>Eliminar</button>
              <button class="icon" title="Subir" aria-label="Subir {w.name}" disabled={index === 0} onclick={() => model.moveWorkspace(app, w.id, index - 1)}><Icon name="chevronUp" size={15} /></button>
              <button class="icon" title="Bajar" aria-label="Bajar {w.name}" disabled={index === app.workspaces.length - 1} onclick={() => model.moveWorkspace(app, w.id, index + 1)}><Icon name="chevronDown" size={15} /></button>
            </div>
          {/each}
          <button class="secondary add" onclick={() => (ui.dialog = { kind: "workspace", id: null })}><Icon name="plus" size={15} /> Nuevo espacio</button>

        {:else if current.id === "performance"}
          <label class="row">
            {@render text("Suspender pestañas ocultas", "Pausa la página sin cerrarla. No se suspende una pestaña con audio, descargas o texto sin enviar.")}
            <select bind:value={settings.suspendMinutes}>
              <option value={0}>Nunca</option>
              {#each [5, 15, 30, 60, 120] as m (m)}<option value={m}>Tras {m} minutos</option>{/each}
            </select>
          </label>
          <h2>Servicios que nunca se suspenden</h2>
          {#each store.providers() as p (p.id)}
            <label class="row compact">
              <ProviderIcon providerId={p.id} />{@render text(p.name)}
              <input type="checkbox" class="switch" checked={settings.protectedProviders.includes(p.id)} onchange={(e) => toggleProtected(p.id, e.currentTarget.checked)} />
            </label>
          {/each}
          <h2>Diagnóstico</h2>
          <Diagnostics />

        {:else if current.id === "privacy"}
          <p class="note">No hay telemetría ni servidores propios. Las contraseñas y las sesiones las gestiona el motor WebView2; Mosaico solo guarda la distribución, direcciones, títulos y preferencias. Al abrir un diálogo se toma una imagen de las páginas que permanece en memoria y se descarta al cerrarlo.</p>
          <div class="row">{@render text("Carpeta de datos")}<button class="secondary" onclick={() => bridge.openDataDir().catch((e) => store.toast(String(e)))}>Abrir</button></div>
          <div class="row">{@render text("Datos de navegación", "Cookies, almacenamiento y caché de todos los servicios. Cierra las sesiones.")}<button class="danger" onclick={store.clearData}>Borrar…</button></div>
          <div class="row">{@render text("Configuración", "Espacios, pestañas y preferencias. Las sesiones se conservan.")}<button class="danger" onclick={store.resetConfiguration}>Restablecer…</button></div>

        {:else if current.id === "shortcuts"}
          <p class="note">Funcionan también con el foco en una página y tienen prioridad sobre los atajos del sitio.</p>
          {#each ACTIONS as a (a.id)}
            <div class="row compact">
              {@render text(a.label)}
              <button
                class="secondary combo"
                data-capture-keys
                onclick={() => { capturing = a.id; shortcutError = ""; }}
                onkeydown={(e) => capture(e, a.id)}
                onblur={() => capturing === a.id && (capturing = null)}
              >{capturing === a.id ? "Pulsa la combinación…" : settings.shortcuts[a.id].replace("Comma", ",")}</button>
            </div>
          {/each}
          {#if shortcutError}<p class="note error">{shortcutError}</p>{/if}
          <button class="secondary add" onclick={() => (settings.shortcuts = defaultShortcuts())}>Restaurar atajos</button>

        {:else}
          <div class="about">
            <Mark size={40} />
            <div>
              <strong>Mosaico</strong>
              <p>Versión {version} · nombre provisional</p>
            </div>
          </div>
          <p class="note">Un espacio de trabajo para servicios de IA con sus propias interfaces web oficiales. No está afiliado a OpenAI, Anthropic, Google ni Perplexity; sus nombres y logotipos pertenecen a sus propietarios.</p>
          <h2>Componentes de terceros</h2>
          <p class="note">Tauri y Microsoft Edge WebView2 · Svelte · Inter (SIL OFL 1.1) · Lucide (ISC) · LobeHub Icons (MIT)</p>
        {/if}
      </div>
    {/key}
  </div>
</div>

<style>
  .screen { position: fixed; inset: 0; z-index: 10; display: flex; background: var(--bg-surface); animation: fade var(--medium) var(--ease); }
  nav { display: flex; flex-direction: column; gap: 2px; flex: none; width: 248px; padding: var(--space-2); background: var(--bg-app); border-right: var(--line) solid var(--border); overflow-y: auto; }
  nav button { justify-content: flex-start; flex: none; height: var(--row); gap: var(--space-2); color: var(--text-dim); text-align: left; }
  nav .back { margin-bottom: var(--space-2); color: var(--text); font-size: var(--text-l); font-weight: var(--weight-bold); }
  nav input { flex: none; margin-bottom: var(--space-3); }
  nav .current { background: var(--bg-active); color: var(--text); }
  nav .current :global(svg) { color: var(--accent-fg); }
  nav .result { flex-direction: column; align-items: flex-start; gap: 0; height: auto; padding-block: var(--space-1); color: var(--text); }
  .body { flex: 1; min-width: 0; overflow-y: auto; }
  .page { max-width: 700px; margin: 0 auto; padding: var(--space-7) var(--space-5) var(--space-7); animation: appear var(--medium) var(--ease); }
  h1 { margin-bottom: var(--space-4); font-size: var(--text-2xl); font-weight: var(--weight-bold); letter-spacing: -0.025em; }
  h2 { margin: var(--space-6) 0 var(--space-2); font-size: var(--text-m); font-weight: var(--weight-bold); }
  h2.first { margin-top: 0; }
  .row { display: flex; align-items: center; gap: var(--space-3); min-height: 56px; padding: var(--space-2) 0; border-bottom: var(--line) solid var(--border); }
  .row.compact { min-height: 40px; }
  .screen :global(.flash) { animation: flash 1.4s var(--ease); }
  @keyframes flash { 0%, 60% { background: var(--accent-soft); } 100% { background: transparent; } }
  .text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
  strong { font-weight: var(--weight-medium); }
  small { font-size: var(--text-s); color: var(--text-dim); }
  select { flex: none; width: 260px; max-width: 50%; }
  .themes { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: var(--space-2); }
  .theme { flex-direction: column; align-items: flex-start; gap: 0; min-width: 0; padding: var(--space-2); border-radius: var(--radius-l); box-shadow: inset 0 0 0 var(--line) var(--border); text-align: left; }
  .theme[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--accent); }
  .theme svg { width: 100%; margin-bottom: var(--space-2); border-radius: var(--radius); box-shadow: 0 0 0 var(--line) var(--border-strong); }
  .theme small { white-space: normal; font-size: var(--text-xs); }
  .swatches { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 2px; max-width: 60%; }
  .swatch { width: 26px; height: 26px; padding: 0; border-radius: 50%; }
  .swatch::before { content: ""; width: 16px; height: 16px; border-radius: 5px; background: var(--swatch); }
  .swatch.auto::before { border-radius: 50%; }
  .swatch[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--text); }
  .swatches input { width: 34px; height: 26px; }
  .preview { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); margin-top: var(--space-3); padding: var(--space-3); border-radius: var(--radius-l); background: var(--bg-app); pointer-events: none; }
  .preview .sample { padding: var(--space-1) var(--space-3); border: 1px solid var(--accent-line); border-radius: var(--radius); background: var(--bg-surface); }
  .thumb { display: grid; flex: none; color: var(--text-faint); }
  .note { margin: var(--space-2) 0; font-size: var(--text-s); color: var(--text-dim); }
  .error { color: var(--danger); }
  .provider.hidden :global(.mark), .provider.hidden .text { opacity: 0.45; }
  .badge { flex: none; padding: 1px var(--space-2); border-radius: var(--radius-s); background: var(--accent-soft); color: var(--accent-fg); font-size: var(--text-xs); }
  .link { flex: none; font-size: var(--text-s); color: var(--text-dim); }
  .icon.on { color: var(--accent); }
  .icon.on :global(svg) { fill: currentColor; }
  .edit { flex-wrap: wrap; }
  .edit input[type="text"] { width: 140px; }
  .edit .grow { flex: 1; min-width: 180px; }
  .row > .grow { flex: 1; min-width: 0; }
  .glyph { flex: none; width: 18px; text-align: center; }
  .add { margin-top: var(--space-4); }
  .combo { min-width: 170px; font-family: var(--font-mono); font-size: var(--text-s); }
  .about { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-4); }
  .about p { font-size: var(--text-s); color: var(--text-dim); }
  @media (max-width: 820px) {
    nav { width: 52px; }
    nav span, nav input, nav .result, nav p { display: none; }
    nav button { justify-content: center; }
    .page { padding-inline: var(--space-4); }
    .provider { flex-wrap: wrap; }
  }
</style>
