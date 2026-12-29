<script lang="ts">
  import * as model from "../core/model";
  import type { MainTab } from "../core/types";
  import * as store from "../state/store.svelte";
  import { app } from "../state/store.svelte";
  import Icon from "./Icon.svelte";
  import { closedMenu, favoriteMenu, providerMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";
  import TabItem from "./TabItem.svelte";
  import Toast from "./Toast.svelte";
  import WorkspaceBar from "./WorkspaceBar.svelte";

  const compact = $derived(app.sidebar.compact);
  const horizontal = $derived(app.settings.tabLayout === "horizontal");
  const workspace = $derived(model.activeWorkspace(app));
  const active = $derived(store.activeTabId());
  const variant = $derived(compact ? "rail" : "list");

  // Fijadas arriba y el resto en su orden; la distribución visible no influye.
  const sections = $derived(
    [
      { key: "pinned", title: "Fijadas", tabs: workspace.tabs.filter((t) => t.pinned) },
      { key: "open", title: "Abiertas", tabs: workspace.tabs.filter((t) => !t.pinned) },
    ].filter((g) => g.tabs.length),
  );

  const current = (t: MainTab) => workspace.activeTab === t.id;
  // Las conversaciones de un mosaico, agrupadas por el panel en el que están.
  const groups = (t: MainTab) => (compact || t.collapsed || !model.isMosaic(t) ? [] : model.panesOf(t.root).filter((p) => p.tabs.length));
  // La separación solo aporta algo si algún panel reúne varias pestañas.
  const grouped = (t: MainTab) => model.panesOf(t.root).some((p) => p.tabs.length > 1);
  const shortcut = (id: string) => app.settings.shortcuts[id]?.replace("Comma", ",");
</script>

<aside class:compact style:width={compact ? undefined : `${app.sidebar.width}px`}>
  <div class="top">
    <button class="icon" title={compact ? "Ampliar barra lateral" : "Contraer barra lateral"} aria-label="Contraer barra lateral" onclick={() => (app.sidebar.compact = !compact)}>
      <Icon name="sidebar" />
    </button>
    {#if !compact}
      <span class="grow"></span>
      <button class="icon" title="Modo de concentración ({shortcut('focusMode')})" aria-label="Modo de concentración" onclick={() => store.runAction("focusMode")}><Icon name="focus" /></button>
      <button class="icon" title="Ocultar barra lateral ({shortcut('toggleSidebar')})" aria-label="Ocultar barra lateral" onclick={() => (app.sidebar.visible = false)}><Icon name="close" /></button>
    {/if}
  </div>

  <nav>
    <div class="split">
      <button class="row new" title="Nueva conversación con {store.provider(app.settings.defaultProvider).name} ({shortcut('newTab')})" aria-label="Nueva conversación" onclick={() => store.newTab()}>
        <Icon name="newChat" />{#if !compact}<span>Nueva conversación</span>{/if}
      </button>
      {#if !compact}
        <button class="icon choose" title="Elegir proveedor" aria-label="Elegir proveedor" onclick={() => providerMenu()}><Icon name="chevronDown" size={14} /></button>
      {/if}
    </div>
    <button class="row" title="Nuevo mosaico: dos paneles para rellenar" aria-label="Nuevo mosaico" onclick={store.newMosaic}>
      <Icon name="panels" />{#if !compact}<span>Nuevo mosaico</span>{/if}
    </button>
    <button class="row" title="Buscar ({shortcut('search')})" aria-label="Buscar" onclick={() => store.runAction("search")}>
      <Icon name="search" />{#if !compact}<span>Buscar</span><kbd>{shortcut("search")}</kbd>{/if}
    </button>
  </nav>

  <div class="favorites">
    {#each store.favorites() as p (p.id)}
      <button class="fav" title="Nueva conversación en {p.name} · clic derecho: más opciones" aria-label={p.name} onclick={() => store.newTab(p.id)} oncontextmenu={(e) => { e.preventDefault(); favoriteMenu(p.id); }}><ProviderIcon providerId={p.id} size={17} /></button>
    {/each}
    <button class="fav dim" title="Todos los proveedores" aria-label="Todos los proveedores" onclick={() => providerMenu()}><Icon name="plus" /></button>
  </div>

  <div class="scroll">
    {#if !horizontal}
      <div class="list" role="tablist" aria-label="Pestañas y mosaicos" data-drop-list={workspace.id}>
        {#each sections as section (section.key)}
          <div class="section">
            {#if !compact}
              <h3>
                <span>{section.title}</span>
                {#if section.key === "open"}
                  <button class="icon" title="Cerrar todas las no fijadas" aria-label="Cerrar todas las no fijadas" onclick={() => store.closeUnpinned(workspace.id)}><Icon name="closeAll" size={13} /></button>
                {/if}
              </h3>
            {/if}
            {#each section.tabs as t (t.id)}
              <TabItem main={t.id} {variant} current={current(t)} />
              {#each groups(t) as pane, i (pane.id)}
                <div class="group" class:apart={i > 0 && grouped(t)}>
                  {#each pane.tabs as id (id)}
                    <TabItem conversation={id} variant="child" current={current(t) && active === id} />
                  {/each}
                </div>
              {/each}
            {/each}
          </div>
        {:else}
          {#if !compact}<p class="hint">No hay pestañas abiertas en este espacio.</p>{/if}
        {/each}
      </div>
    {/if}
  </div>

  {#if !compact}<Toast />{/if}

  <WorkspaceBar />

  <div class="bottom">
    <button class="row" title="Cerradas recientemente" aria-label="Cerradas recientemente" onclick={closedMenu}>
      <Icon name="history" />{#if !compact}<span>Cerradas recientemente</span>{/if}
    </button>
    <button class="row" title="Configuración ({shortcut('settings')})" aria-label="Configuración" onclick={() => store.runAction("settings")}>
      <Icon name="settings" />{#if !compact}<span>Configuración</span>{/if}
    </button>
  </div>
</aside>

<style>
  aside { display: flex; flex-direction: column; flex: none; min-height: 0; padding: var(--space-1) var(--space-2) var(--space-2); background: var(--bg-app); }
  aside.compact { width: var(--rail); align-items: center; padding-inline: 0; }
  .top { display: flex; align-items: center; height: var(--header); flex: none; }
  .grow { flex: 1; }
  nav, .bottom { display: flex; flex-direction: column; gap: 1px; flex: none; }
  .row { display: flex; align-items: center; justify-content: flex-start; gap: var(--space-2); flex: none; width: 100%; height: var(--row); padding: 0 var(--space-2); text-align: left; color: var(--text-dim); }
  .row:hover { color: var(--text); }
  .row > span:not(.glyph) { flex: 1; }
  .compact .row { justify-content: center; width: 36px; padding: 0; }
  .split { display: flex; gap: 1px; }
  .new { color: var(--text); font-weight: var(--weight-medium); }
  .new :global(svg) { color: var(--accent); }
  .choose { height: var(--row); }
  .favorites { display: flex; flex-wrap: wrap; gap: 2px; flex: none; margin-top: var(--space-3); padding: var(--space-3) 0 0; border-top: var(--line) solid var(--border); }
  .compact .favorites { flex-direction: column; align-items: center; margin-top: var(--space-2); padding-top: var(--space-2); }
  .fav { width: 34px; height: 30px; padding: 0; }
  .fav.dim { color: var(--text-faint); }
  .scroll { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; margin-top: var(--space-2); }
  .compact .scroll { display: flex; flex-direction: column; align-items: center; width: 100%; border-top: var(--line) solid var(--border); padding-top: var(--space-2); }
  .compact .scroll::-webkit-scrollbar { width: 0; }
  .list { display: flex; flex-direction: column; min-height: 100%; padding-bottom: var(--space-6); }
  .compact .list { align-items: center; }
  .group { display: flex; flex-direction: column; gap: 1px; }
  .group.apart { position: relative; padding-top: var(--space-1); }
  .group.apart::before { content: ""; position: absolute; top: 1px; left: calc(var(--space-5) + var(--space-2)); right: var(--space-2); height: var(--line); background: var(--border); }
  .section { display: flex; flex-direction: column; gap: 1px; margin-bottom: var(--space-3); }
  .compact .section { margin-bottom: var(--space-2); }
  h3 { display: flex; align-items: center; height: 22px; padding: 0 var(--space-1) 0 var(--space-2); font-size: var(--text-xs); font-weight: var(--weight-medium); color: var(--text-faint); }
  h3 span { flex: 1; }
  h3 button { width: 22px; height: 20px; color: var(--text-faint); }
  .hint { padding: var(--space-1) var(--space-2); font-size: var(--text-s); color: var(--text-faint); }
  .bottom { padding-top: var(--space-2); border-top: var(--line) solid var(--border); }
  .compact .bottom { align-items: center; width: 100%; }
</style>
