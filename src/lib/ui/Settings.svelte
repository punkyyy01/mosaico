<script lang="ts">
  import { ACTIONS, comboFromEvent, defaultShortcuts, rejectReason } from "../core/shortcuts";
  import * as bridge from "../platform/bridge";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Diagnostics from "./Diagnostics.svelte";
  import Icon from "./Icon.svelte";

  const settings = $derived(app.settings);
  let name = $state("");
  let address = $state("");
  let color = $state("#8b8f98");
  let capturing = $state<string | null>(null);
  let shortcutError = $state("");

  function add(event: SubmitEvent) {
    event.preventDefault();
    if (store.addCustomProvider(name, address, color)) name = address = "";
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
</script>

<div class="screen">
  <header>
    <h1>Configuración</h1>
    <button title="Cerrar (Esc)" onclick={() => { ui.overlay = null; store.focusActiveView(); }}><Icon name="close" size={18} /></button>
  </header>
  <div class="body">
    <section>
      <h2>Inicio y cierre</h2>
      <label>Al iniciar
        <select bind:value={settings.startup}>
          <option value="restore">Restaurar la sesión anterior</option>
          <option value="fresh">Empezar en limpio (conserva espacios y fijadas)</option>
        </select>
      </label>
      <label>Proveedor predeterminado
        <select bind:value={settings.defaultProvider}>
          {#each store.providers() as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
        </select>
      </label>
      <label>Al cerrar la ventana
        <select bind:value={settings.closeAction}>
          <option value="exit">Salir de la aplicación</option>
          <option value="tray">Ocultar en la bandeja del sistema</option>
          <option value="minimize">Minimizar</option>
        </select>
      </label>
    </section>

    <section>
      <h2>Claude Code en este PC</h2>
      <label class="check">
        <input type="checkbox" checked={settings.remoteControl} onchange={(e) => store.setRemote(e.currentTarget.checked)} />
        Abrir Claude Code directamente en una sesión de este PC
      </label>
      <div class="line">
        <span class="ellipsis">Carpeta: {settings.remoteFolder ?? "dev\\remoto (en tu carpeta de usuario)"}</span>
        <button class="secondary" onclick={chooseRemoteFolder}>Cambiar…</button>
      </div>
      <p>Usa Remote Control de Claude Code. Mientras el servidor está encendido, tu cuenta de Claude (web o móvil) puede trabajar en esa carpeta; se piden permisos antes de actuar. Se apaga al salir de la aplicación.</p>
      {#if ui.remote?.error}<p class="error">{ui.remote.error}</p>
      {:else if ui.remote?.running}<p>{ui.remote.sessionUrl ? "Conectado." : "Conectando…"}</p>{/if}
    </section>

    <section>
      <h2>Rendimiento y pestañas inactivas</h2>
      <label>Suspender pestañas ocultas
        <select bind:value={settings.suspendMinutes}>
          <option value={0}>Nunca</option>
          {#each [5, 15, 30, 60, 120] as m (m)}<option value={m}>Tras {m} minutos</option>{/each}
        </select>
      </label>
      <p>Suspender pausa la página sin cerrarla. Nunca se suspende una pestaña con audio, descargas o texto sin enviar. Para liberar más memoria usa «Liberar memoria» en el menú de una pestaña.</p>
      <fieldset>
        <legend>Servicios que nunca se suspenden</legend>
        {#each store.providers() as p (p.id)}
          <label class="check">
            <input type="checkbox" checked={settings.protectedProviders.includes(p.id)} onchange={(e) => toggleProtected(p.id, e.currentTarget.checked)} />{p.name}
          </label>
        {/each}
      </fieldset>
    </section>

    <section>
      <h2>Descargas y enlaces</h2>
      <label>Descargas
        <select bind:value={settings.downloadMode} onchange={() => settings.downloadMode === "folder" && !settings.downloadDir && chooseFolder()}>
          <option value="default">Carpeta Descargas de Windows</option>
          <option value="folder">Una carpeta concreta</option>
          <option value="ask">Preguntar cada vez</option>
        </select>
      </label>
      {#if settings.downloadMode === "folder"}
        <div class="line"><span class="ellipsis">{settings.downloadDir ?? "Sin carpeta"}</span><button class="secondary" onclick={chooseFolder}>Cambiar…</button></div>
      {/if}
      <label>Enlaces a otros sitios que abren ventana nueva
        <select bind:value={settings.externalLinks}>
          <option value="tab">En una pestaña de la aplicación</option>
          <option value="browser">En el navegador predeterminado</option>
        </select>
      </label>
    </section>

    <section>
      <h2>Servicios personalizados</h2>
      {#each app.customProviders as p (p.id)}
        <div class="line"><span class="ellipsis"><b style:color={p.color}>●</b> {p.name} — {p.url}</span><button class="secondary" onclick={() => store.removeCustomProvider(p.id)}>Quitar</button></div>
      {/each}
      <form class="line" onsubmit={add}>
        <input type="text" data-capture-keys placeholder="Nombre" maxlength="40" bind:value={name} />
        <input type="text" data-capture-keys placeholder="https://…" bind:value={address} />
        <input type="color" aria-label="Color" bind:value={color} />
        <button class="primary" type="submit">Añadir</button>
      </form>
    </section>

    <section>
      <h2>Atajos de teclado</h2>
      {#each ACTIONS as a (a.id)}
        <div class="line">
          <span>{a.label}</span>
          <button
            class="secondary combo"
            data-capture-keys
            onclick={() => { capturing = a.id; shortcutError = ""; }}
            onkeydown={(e) => capture(e, a.id)}
            onblur={() => capturing === a.id && (capturing = null)}
          >{capturing === a.id ? "Pulsa la combinación…" : settings.shortcuts[a.id]}</button>
        </div>
      {/each}
      {#if shortcutError}<p class="error">{shortcutError}</p>{/if}
      <button class="secondary" onclick={() => (settings.shortcuts = defaultShortcuts())}>Restaurar atajos</button>
    </section>

    <Diagnostics />

    <section>
      <h2>Datos locales y privacidad</h2>
      <p>No hay telemetría ni servidores propios. Las contraseñas y sesiones las gestiona el motor WebView2; la aplicación solo guarda la distribución, direcciones, títulos y preferencias.</p>
      <div class="buttons">
        <button class="secondary" onclick={() => bridge.openDataDir().catch((e) => store.toast(String(e)))}>Abrir carpeta de datos</button>
        <button class="secondary" onclick={store.clearData}>Borrar datos de navegación…</button>
        <button class="secondary" onclick={store.resetConfiguration}>Restablecer configuración…</button>
      </div>
    </section>
  </div>
</div>

<style>
  .screen { position: fixed; inset: 0; z-index: 10; display: flex; flex-direction: column; background: var(--bg-app); }
  header { display: flex; justify-content: space-between; align-items: center; padding: var(--space-3) var(--space-4); border-bottom: 1px solid var(--border); }
  h1 { margin: 0; font-size: var(--size-l); }
  .body { flex: 1; overflow-y: auto; padding: var(--space-4); }
  .body :global(section) { max-width: 640px; margin: 0 auto var(--space-4); padding: var(--space-4); background: var(--bg-surface); border-radius: var(--radius-l); }
  .body :global(h2) { margin: 0 0 var(--space-3); font-size: var(--size); }
  label { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); margin-bottom: var(--space-2); }
  label.check { justify-content: flex-start; display: inline-flex; margin-right: var(--space-3); }
  select { min-width: 240px; }
  fieldset { border: 1px solid var(--border); border-radius: var(--radius); }
  p { color: var(--text-dim); font-size: var(--size-s); }
  .error { color: var(--danger); }
  .line { display: flex; justify-content: space-between; align-items: center; gap: var(--space-2); margin-bottom: var(--space-2); }
  .line input[type="text"] { flex: 1; min-width: 0; }
  .combo { min-width: 180px; font-family: var(--font-mono); }
  .buttons { display: flex; flex-wrap: wrap; gap: var(--space-2); }
</style>
