<script lang="ts">
  import { flip } from "svelte/animate";
  import * as model from "../core/model";
  import type { MainTab } from "../core/types";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Icon from "./Icon.svelte";
  import { closedMenu, providerMenu } from "./menus";
  import QuickAccess from "./QuickAccess.svelte";
  import TabItem from "./TabItem.svelte";
  import WorkspaceSwitcher from "./WorkspaceSwitcher.svelte";

  let { compact }: { compact: boolean } = $props();

  const horizontal = $derived(app.settings.tabLayout === "horizontal");
  const workspace = $derived(model.activeWorkspace(app));
  const active = $derived(store.activeTabId());
  const variant = $derived(compact ? "rail" : "list");
  const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160;

  // Fijadas arriba y el resto en su orden; la distribución visible no influye.
  const sections = $derived(
    [
      { key: "pinned", title: "Fijadas", tabs: workspace.tabs.filter((t) => t.pinned) },
      { key: "open", title: "Abiertas", tabs: workspace.tabs.filter((t) => !t.pinned) },
    ].filter((g) => g.tabs.length),
  );

  const current = (t: MainTab) => !ui.home && workspace.activeTab === t.id;
  const grouped = (t: MainTab) => model.isMosaic(t);
  // Las conversaciones de un grupo, separadas por el panel en el que están.
  const panes = (t: MainTab) => (compact || t.collapsed || !grouped(t) ? [] : model.panesOf(t.root).filter((p) => p.tabs.length));
  const shortcut = (id: string) => app.settings.shortcuts[id]?.replace("Comma", ",");
</script>

<aside class:compact style:width={compact ? undefined : `${app.sidebar.width}px`}>
  <div class="top" data-tauri-drag-region>
    <WorkspaceSwitcher {compact} />
    {#if !compact}
      <button class="icon" title="Contraer barra lateral" aria-label="Contraer barra lateral" onclick={() => (app.sidebar.compact = true)}><Icon name="sidebar" /></button>
    {/if}
  </div>

  <div class="create">
    <button class="new" title="Nueva conversación con {store.provider(app.settings.defaultProvider).name} ({shortcut('newTab')})" aria-label="Nueva conversación" onclick={() => store.newTab()}>
      <Icon name="newChat" size={15} />{#if !compact}<span>Nueva conversación</span>{/if}
    </button>
    {#if !compact}
      <button class="choose" title="Elegir proveedor" aria-label="Elegir proveedor" onclick={() => providerMenu()}><Icon name="chevronDown" size={14} /></button>
      <button class="mosaic" title="Nuevo mosaico: elegir distribución" aria-label="Nuevo mosaico" onclick={() => (ui.dialog = { kind: "layouts" })}><Icon name="mosaic" size={15} /></button>
    {/if}
  </div>
  {#if compact}
    <button class="icon" title="Nuevo mosaico: elegir distribución" aria-label="Nuevo mosaico" onclick={() => (ui.dialog = { kind: "layouts" })}><Icon name="mosaic" /></button>
    <button class="icon" title="Buscar ({shortcut('search')})" aria-label="Buscar" onclick={() => store.runAction("search")}><Icon name="search" /></button>
  {:else if app.settings.showQuickAccess}
    <QuickAccess />
  {/if}

  <div class="scroll" data-scroll="y">
    {#if !horizontal}
      <div class="list" role="tablist" aria-label="Pestañas y mosaicos" data-drop-list={workspace.id}>
        {#each sections as section (section.key)}
          <div class="section">
            {#if !compact}
              <h3 class="section-label">
                <span>{section.title}</span>
                {#if section.key === "open"}
                  <button class="icon" title="Cerrar todas las no fijadas" aria-label="Cerrar todas las no fijadas" onclick={() => store.closeUnpinned(workspace.id)}><Icon name="closeAll" size={13} /></button>
                {/if}
              </h3>
            {/if}
            {#each section.tabs as t (t.id)}
              <div class="entry" class:block={grouped(t) && !compact} class:on={grouped(t) && current(t)} animate:flip={{ duration }}>
                <TabItem main={t.id} {variant} current={current(t)} />
                {#if panes(t).length}
                  <div class="members">
                    {#each panes(t) as pane (pane.id)}
                      <div class="pane" class:stacked={pane.tabs.length > 1 && model.panesOf(t.root).length > 1}>
                        {#each pane.tabs as id (id)}
                          <TabItem conversation={id} variant="child" current={current(t) && active === id} />
                        {/each}
                      </div>
                    {/each}
                  </div>
                {/if}
              </div>
            {/each}
          </div>
        {:else}
          {#if !compact}<p class="hint">Este espacio está vacío. Abre un acceso rápido o arrástralo hasta aquí.</p>{/if}
        {/each}
      </div>
    {:else if !compact}
      <p class="hint">Las pestañas están arriba. Arrastra un acceso rápido hasta ellas o hasta un panel.</p>
    {/if}
  </div>

  {#if !compact && !app.settings.welcomed}
    <div class="welcome">
      <strong>Mosaico, renovado</strong>
      <p>Arrastra los accesos rápidos a cualquier panel, elige distribuciones y busca con {shortcut("search")}.</p>
      <div>
        <button class="secondary" onclick={() => (ui.dialog = { kind: "welcome" })}>Ver recorrido</button>
        <button onclick={() => (app.settings.welcomed = true)}>Ahora no</button>
      </div>
    </div>
  {/if}

  <div class="bottom">
    <button class="icon" class:active={ui.home} title="Inicio" aria-label="Inicio" aria-pressed={ui.home} onclick={store.toggleHome}><Icon name="home" /></button>
    <button class="icon" title="Cerradas recientemente" aria-label="Cerradas recientemente" onclick={closedMenu}><Icon name="history" /></button>
    <button class="icon" title="Modo de concentración ({shortcut('focusMode')})" aria-label="Modo de concentración" onclick={() => store.runAction("focusMode")}><Icon name="focus" /></button>
    {#if !compact}<span class="grow"></span>{/if}
    <button class="icon" title="Configuración ({shortcut('settings')})" aria-label="Configuración" onclick={() => store.runAction("settings")}><Icon name="settings" /></button>
    {#if compact && !ui.narrow}
      <button class="icon" title="Ampliar barra lateral" aria-label="Contraer barra lateral" onclick={() => (app.sidebar.compact = false)}><Icon name="sidebar" /></button>
    {:else if !compact}
      <button class="icon" title="Ocultar barra lateral ({shortcut('toggleSidebar')})" aria-label="Ocultar barra lateral" onclick={() => (app.sidebar.visible = false)}><Icon name="close" /></button>
    {/if}
  </div>
</aside>

<style>
  aside { display: flex; flex-direction: column; gap: var(--space-2); flex: none; min-height: 0; padding: 0 var(--space-2) var(--space-2); background: var(--bg-app); }
  aside.compact { width: var(--rail); align-items: center; gap: var(--space-1); padding-inline: 0; }
  .top { display: flex; align-items: center; gap: var(--space-1); flex: none; height: var(--titlebar); }
  .create { display: flex; gap: 1px; flex: none; }
  .create button { height: 34px; background: var(--bg-raised); box-shadow: inset 0 var(--line) 0 var(--border); }
  .create button:hover:not(:disabled) { background: color-mix(in srgb, var(--bg-raised), var(--text) 7%); }
  .new { flex: 1; min-width: 0; justify-content: flex-start; padding: 0 var(--space-3); border-radius: var(--radius) 0 0 var(--radius); font-weight: var(--weight-medium); white-space: nowrap; overflow: hidden; }
  .new :global(svg) { color: var(--accent-fg); }
  .choose { width: 26px; padding: 0; border-radius: 0 var(--radius) var(--radius) 0; color: var(--text-dim); }
  .mosaic { width: 34px; margin-left: var(--space-1); padding: 0; color: var(--text-dim); }
  .compact .create button { width: 44px; justify-content: center; padding: 0; border-radius: var(--radius); }
  .scroll { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; margin: 0 calc(var(--space-1) * -1); padding: 0 var(--space-1); }
  .compact .scroll { width: 100%; margin: var(--space-1) 0 0; padding: var(--space-1) 0 0; border-top: var(--line) solid var(--border); }
  .compact .scroll::-webkit-scrollbar { width: 0; }
  .list { display: flex; flex-direction: column; min-height: 100%; padding-bottom: var(--space-6); }
  .compact .list { align-items: center; }
  .section { display: flex; flex-direction: column; gap: 2px; margin-bottom: var(--space-3); }
  .compact .section { margin-bottom: var(--space-2); }
  .compact .section + .section { padding-top: var(--space-2); border-top: var(--line) solid var(--border); }
  h3 { display: flex; align-items: center; height: 24px; padding: 0 var(--space-1) 0 var(--space-2); }
  h3 span { flex: 1; }
  h3 button { width: 22px; height: 20px; color: var(--text-faint); opacity: 0; }
  .section:hover h3 button, h3 button:focus-visible { opacity: 1; }
  .entry { display: flex; flex-direction: column; }
  /* Un mosaico es un bloque: se distingue de un vistazo de una conversación suelta. */
  .entry.block { border-radius: var(--radius-l); background: color-mix(in srgb, var(--text) 3%, transparent); box-shadow: inset 0 0 0 var(--line) var(--border); }
  .entry.block.on { box-shadow: inset 0 0 0 var(--line) var(--accent-line); }
  .members { display: flex; flex-direction: column; gap: 2px; margin: 0 var(--space-1) var(--space-1); padding-left: var(--space-3); }
  .pane { display: flex; flex-direction: column; gap: 1px; }
  /* Pestañas que comparten panel: un corchete las une. */
  .pane.stacked { position: relative; }
  .pane.stacked::after { content: ""; position: absolute; left: -7px; top: 6px; bottom: 6px; width: 4px; border: var(--line) solid var(--border-strong); border-right: 0; border-radius: 3px 0 0 3px; pointer-events: none; }
  .hint { padding: var(--space-2); font-size: var(--text-s); color: var(--text-faint); }
  .welcome { flex: none; padding: var(--space-3); border-radius: var(--radius-l); background: var(--accent-soft); box-shadow: inset 0 0 0 var(--line) var(--accent-line); font-size: var(--text-s); }
  .welcome p { margin: 2px 0 var(--space-2); color: var(--text-dim); }
  .welcome div { display: flex; gap: var(--space-1); }
  .welcome button { height: 26px; }
  .bottom { display: flex; align-items: center; gap: 2px; flex: none; padding-top: var(--space-2); border-top: var(--line) solid var(--border); }
  .compact .bottom { flex-direction: column; width: 100%; }
  .grow { flex: 1; }
  .icon.active { background: var(--accent-soft); color: var(--accent-fg); }
</style>
