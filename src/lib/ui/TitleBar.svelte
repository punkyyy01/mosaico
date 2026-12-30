<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Icon from "./Icon.svelte";
  import MainStrip from "./MainStrip.svelte";
  import Toast from "./Toast.svelte";

  /** Barra superior: título de la ventana, pestañas o buscador y avisos (nunca tapados). */
  const workspace = $derived(model.activeWorkspace(app));
  const main = $derived(model.activeMain(workspace));
  const horizontal = $derived(app.settings.tabLayout === "horizontal");
  const sidebar = $derived(app.sidebar.visible && !ui.focusMode);
  const shortcut = (id: string) => app.settings.shortcuts[id]?.replace("Comma", ",");
  const crumb = $derived(ui.home ? "Inicio" : main ? model.mainTitle(app, main) : "Inicio");
</script>

<header class="titlebar" data-tauri-drag-region>
  {#if ui.focusMode}
    <span class="focus" data-tauri-drag-region>Concentración · {crumb}</span>
    <span class="grow" data-tauri-drag-region></span>
    <Toast />
    <button class="exit" onclick={() => store.runAction("focusMode")}>Salir <kbd>{shortcut("focusMode")}</kbd></button>
  {:else}
    {#if !sidebar}
      <button class="icon" title="Mostrar barra lateral" aria-label="Mostrar barra lateral" onclick={() => (app.sidebar.visible = true)}><Icon name="sidebar" /></button>
      <button class="icon" title="Inicio" aria-label="Inicio" onclick={store.toggleHome}><Icon name="home" /></button>
    {/if}
    {#if horizontal}
      <MainStrip />
      <span class="grow" data-tauri-drag-region></span>
      <Toast />
      <button class="icon" title="Buscar ({shortcut('search')})" aria-label="Buscar" onclick={() => store.runAction("search")}><Icon name="search" /></button>
    {:else}
      {#if !sidebar}<button class="icon" title="Nueva conversación" aria-label="Nueva conversación" onclick={() => store.newTab()}><Icon name="newChat" /></button>{/if}
      <span class="crumb ellipsis" data-tauri-drag-region>{crumb}</span>
      <span class="grow" data-tauri-drag-region></span>
      <Toast />
      <button class="search" title="Buscar y ejecutar acciones" onclick={() => store.runAction("search")}>
        <Icon name="search" size={14} /><span>Buscar o ejecutar</span><kbd>{shortcut("search")}</kbd>
      </button>
    {/if}
    {#if !sidebar}
      <button class="icon" title="Configuración" aria-label="Configuración" onclick={() => store.runAction("settings")}><Icon name="settings" /></button>
    {/if}
  {/if}
</header>

<style>
  .titlebar { display: flex; align-items: center; gap: var(--space-1); flex: none; height: var(--titlebar); min-width: 0; padding: 0 var(--space-2) 0 var(--space-1); padding-right: calc(var(--caption, 0px) + var(--space-2)); background: var(--bg-app); }
  .grow { flex: 1; align-self: stretch; min-width: var(--space-6); }
  .crumb { flex: 0 1 auto; padding: 0 var(--space-2); font-weight: var(--weight-medium); color: var(--text-dim); }
  .search { flex: none; justify-content: flex-start; width: clamp(150px, 24vw, 260px); height: 28px; padding: 0 var(--space-1) 0 var(--space-3); border-radius: var(--radius); background: var(--bg-surface); box-shadow: inset 0 0 0 var(--line) var(--border); color: var(--text-faint); font-size: var(--text-s); }
  .search:hover:not(:disabled) { background: var(--bg-raised); color: var(--text-dim); }
  .search span { flex: 1; text-align: left; white-space: nowrap; overflow: hidden; }
  .focus { font-size: var(--text-s); color: var(--text-faint); white-space: nowrap; }
  .exit { height: 24px; font-size: var(--text-s); }
</style>
