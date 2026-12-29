<script lang="ts">
  import { version } from "../../../package.json";
  import * as model from "../core/model";
  import { normalizeUrl } from "../core/providers";
  import { ACTIONS, comboFromEvent, defaultShortcuts, rejectReason } from "../core/shortcuts";
  import type { Provider } from "../core/types";
  import * as bridge from "../platform/bridge";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Diagnostics from "./Diagnostics.svelte";
  import Icon, { type IconName } from "./Icon.svelte";
  import Mark from "./Mark.svelte";
  import ProviderIcon from "./ProviderIcon.svelte";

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

  const count = (id: string) => model.panesOf(app.workspaces.find((w) => w.id === id)!.root).reduce((n, p) => n + p.tabs.length, 0);
</script>

<!-- Fila de preferencia: nombre, explicación opcional y control. -->
{#snippet text(title: string, help?: string)}
  <span class="text"><strong>{title}</strong>{#if help}<small>{help}</small>{/if}</span>
{/snippet}

<div class="screen" role="dialog" aria-modal="true" aria-label="Configuración">
  <nav>
    <button class="back" onclick={store.closeOverlay} title="Volver (Esc)"><Icon name="back" size={15} /> Configuración</button>
    {#each SECTIONS as s (s.id)}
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
              <option value="horizontal">Horizontales, sobre cada panel</option>
            </select>
          </label>
          <label class="row">
            {@render text("Agrupar la lista lateral", "Solo con pestañas verticales.")}
            <select bind:value={settings.tabGrouping} disabled={settings.tabLayout !== "vertical"}>
              <option value="pane">Por panel</option>
              <option value="provider">Por proveedor</option>
            </select>
          </label>
          <p class="note">Para dividir, arrastra una pestaña hasta un borde de un panel. Doble clic en un separador iguala los dos lados.</p>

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
  nav { display: flex; flex-direction: column; gap: 1px; flex: none; width: 232px; padding: var(--space-2); background: var(--bg-app); border-right: var(--line) solid var(--border); overflow-y: auto; }
  nav button { justify-content: flex-start; flex: none; height: var(--row); gap: var(--space-2); color: var(--text-dim); text-align: left; }
  nav .back { margin-bottom: var(--space-3); color: var(--text); font-weight: var(--weight-medium); }
  nav .current { background: var(--bg-active); color: var(--text); }
  .body { flex: 1; min-width: 0; overflow-y: auto; }
  .page { max-width: 680px; margin: 0 auto; padding: var(--space-6) var(--space-5) var(--space-7); animation: appear var(--medium) var(--ease); }
  h1 { margin-bottom: var(--space-4); font-size: var(--text-xl); font-weight: var(--weight-bold); letter-spacing: -0.01em; }
  h2 { margin: var(--space-6) 0 var(--space-2); font-size: var(--text-m); font-weight: var(--weight-bold); }
  .row { display: flex; align-items: center; gap: var(--space-3); min-height: 52px; padding: var(--space-2) 0; border-bottom: var(--line) solid var(--border); }
  .row.compact { min-height: 40px; }
  .text { display: flex; flex-direction: column; flex: 1; min-width: 0; }
  strong { font-weight: var(--weight-medium); }
  small { font-size: var(--text-s); color: var(--text-dim); }
  select { flex: none; width: 260px; max-width: 50%; }
  .note { margin: var(--space-2) 0; font-size: var(--text-s); color: var(--text-dim); }
  .error { color: var(--danger); }
  .provider.hidden :global(.mark), .provider.hidden .text { opacity: 0.45; }
  .badge { flex: none; padding: 1px var(--space-2); border-radius: var(--radius-s); background: var(--accent-soft); color: var(--accent); font-size: var(--text-xs); }
  .link { flex: none; font-size: var(--text-s); color: var(--text-dim); }
  .icon.on { color: var(--accent); }
  .icon.on :global(svg) { fill: currentColor; }
  .edit { flex-wrap: wrap; }
  .edit input[type="text"] { width: 140px; }
  .edit .grow { flex: 1; min-width: 180px; }
  .glyph { flex: none; width: 18px; text-align: center; }
  .add { margin-top: var(--space-4); }
  .combo { min-width: 170px; font-family: var(--font-mono); font-size: var(--text-s); }
  .about { display: flex; align-items: center; gap: var(--space-4); margin-bottom: var(--space-4); }
  .about p { font-size: var(--text-s); color: var(--text-dim); }
  @media (max-width: 820px) {
    nav { width: 52px; }
    nav span, nav .back { font-size: 0; }
    nav button { justify-content: center; }
    .page { padding-inline: var(--space-4); }
    .provider { flex-wrap: wrap; }
  }
</style>
