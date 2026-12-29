<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, startDrag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import { providerMenu, tabMenu, workspaceMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";

  const workspace = $derived(model.activeWorkspace(app));
  const openIds = $derived(model.panesOf(workspace.root).flatMap((p) => p.tabs));
  const pinned = $derived(openIds.filter((id) => app.tabs[id].pinned));
  const open = $derived(openIds.filter((id) => !app.tabs[id].pinned));
  const recent = $derived(
    Object.values(app.tabs).sort((a, b) => b.lastActive - a.lastActive).slice(0, 6).map((t) => t.id),
  );
  const activeId = $derived(model.activePane(workspace).active);

  function newPanel() {
    store.split(model.activePane(workspace).id, "row");
  }
</script>

{#snippet tabList(title: string, ids: string[])}
  {#if ids.length}
    <details open>
      <summary>{title} <small>{ids.length}</small></summary>
      {#each ids as id (id)}
        {@const t = app.tabs[id]}
        <button
          class="row"
          class:current={id === activeId}
          title={model.tabTitle(app, t)}
          onclick={() => store.activate(id)}
          oncontextmenu={(e) => { e.preventDefault(); tabMenu(id); }}
          onpointerdown={(e) => startDrag(e, { kind: "tab", id, label: model.tabTitle(app, t) })}
        >
          <ProviderIcon providerId={t.providerId} favicon={t.favicon} />
          <span class="ellipsis">{model.tabTitle(app, t)}</span>
        </button>
      {/each}
    </details>
  {/if}
{/snippet}

<aside style:width="{app.sidebar.width}px">
  <header>
    <button class="primary" onclick={() => store.newTab()} title="Con {store.provider(app.settings.defaultProvider).name}">
      <Icon name="plus" /> Nueva conversación
    </button>
    <button title="Ocultar barra lateral" onclick={() => (app.sidebar.visible = false)}><Icon name="sidebar" /></button>
  </header>
  <div class="actions">
    <button class="row" onclick={() => providerMenu()}><Icon name="plus" /><span>Nueva pestaña…</span></button>
    <button class="row" onclick={newPanel}><Icon name="splitRight" /><span>Nuevo panel</span></button>
    <button class="row" onclick={() => store.runAction("search")}><Icon name="search" /><span>Buscar</span></button>
  </div>

  <div class="scroll">
    <details open>
      <summary>Servicios</summary>
      {#each store.providers() as p (p.id)}
        <button class="row" onclick={() => store.newTab(p.id)}><ProviderIcon providerId={p.id} /><span class="ellipsis">{p.name}</span></button>
      {/each}
    </details>

    <details open>
      <summary>Espacios</summary>
      {#each app.workspaces as w (w.id)}
        <button
          class="row"
          class:current={w.id === app.activeWorkspace}
          class:drop={drag.target?.kind === "workspace" && drag.target.id === w.id}
          data-drop-workspace={w.id}
          onclick={() => { app.activeWorkspace = w.id; ui.overlay = null; store.focusActiveView(); }}
          oncontextmenu={(e) => { e.preventDefault(); workspaceMenu(w.id); }}
          onpointerdown={(e) => startDrag(e, { kind: "workspace", id: w.id, label: w.name })}
        >
          <span class="icon" style:color={w.color}>{w.icon}</span>
          <span class="ellipsis">{w.name}</span>
        </button>
      {/each}
      <button class="row dim" onclick={() => (ui.dialog = { kind: "workspace", id: null })}><Icon name="plus" /><span>Nuevo espacio</span></button>
    </details>

    {@render tabList("Fijadas", pinned)}
    {@render tabList("Abiertas", open)}
    {@render tabList("Recientes", recent)}

    {#if app.closed.length}
      <details>
        <summary>Cerradas <small>{app.closed.length}</small></summary>
        {#each app.closed.slice(0, 10) as c, index (c.tab.id)}
          <button class="row dim" title="Recuperar" onclick={() => store.reopen(index)}>
            <ProviderIcon providerId={c.tab.providerId} favicon={c.tab.favicon} />
            <span class="ellipsis">{model.tabTitle(app, c.tab)}</span>
          </button>
        {/each}
      </details>
    {/if}
  </div>

  <button class="row" onclick={() => store.runAction("settings")}><Icon name="settings" /><span>Configuración</span></button>
</aside>

<style>
  aside { display: flex; flex-direction: column; flex: none; min-height: 0; padding: var(--space-2); gap: var(--space-2); background: var(--bg-sidebar); }
  header { display: flex; gap: var(--space-1); }
  header .primary { flex: 1; display: flex; align-items: center; justify-content: center; gap: var(--space-2); padding: 6px var(--space-2); white-space: nowrap; overflow: hidden; }
  .scroll { flex: 1; min-height: 0; overflow-y: auto; }
  details { margin-bottom: var(--space-3); }
  summary { padding: 2px var(--space-2); font-size: var(--size-s); font-weight: 600; color: var(--text-faint); cursor: pointer; }
  .row { display: flex; align-items: center; gap: var(--space-2); width: 100%; text-align: left; }
  .row.current { background: var(--bg-raised); }
  .row.drop { outline: 2px solid var(--accent); }
  .dim { color: var(--text-dim); }
  .icon { width: 14px; text-align: center; flex: none; }
</style>
