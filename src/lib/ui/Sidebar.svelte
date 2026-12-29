<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import { closedMenu, providerMenu, workspaceMenu, workspaceSwitcher } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";
  import TabItem from "./TabItem.svelte";
  import Toast from "./Toast.svelte";

  const compact = $derived(app.sidebar.compact);
  const horizontal = $derived(app.settings.tabLayout === "horizontal");
  const workspace = $derived(model.activeWorkspace(app));
  const panes = $derived(model.panesOf(workspace.root));
  const activePane = $derived(model.activePane(workspace));
  const variant = $derived(compact ? "rail" : "list");

  interface Section {
    key: string;
    title: string;
    /** Panel que recibe lo que se suelte aquí. */
    paneId: string;
    ids: string[];
  }

  // Cada pestaña aparece una sola vez: fijadas arriba y el resto agrupado.
  const sections = $derived.by<Section[]>(() => {
    const all = panes.flatMap((p) => p.tabs);
    const pinned = all.filter((id) => app.tabs[id].pinned);
    const out: Section[] = pinned.length ? [{ key: "pinned", title: "Fijadas", paneId: activePane.id, ids: pinned }] : [];
    const rest = (ids: string[]) => ids.filter((id) => !app.tabs[id].pinned);
    if (app.settings.tabGrouping === "provider") {
      const groups = new Map<string, string[]>();
      for (const id of rest(all)) {
        const key = app.tabs[id].providerId;
        groups.set(key, [...(groups.get(key) ?? []), id]);
      }
      for (const [key, ids] of groups) out.push({ key, title: store.provider(key).name, paneId: activePane.id, ids });
    } else if (panes.length > 1) {
      panes.forEach((p, i) => out.push({ key: p.id, title: `Panel ${i + 1}`, paneId: p.id, ids: rest(p.tabs) }));
    } else if (rest(all).length) {
      out.push({ key: "open", title: "Abiertas", paneId: activePane.id, ids: rest(all) });
    }
    return out;
  });

  const isCurrent = (id: string) => activePane.active === id;
  const insertAt = (paneId: string, id: string) =>
    drag.target?.kind === "tabs" && drag.target.paneId === paneId && model.locatePane(app, paneId)?.pane.tabs[drag.target.index] === id;
  const draggingTab = $derived(drag.source?.kind === "tab");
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
    <button class="row" title="Buscar ({shortcut('search')})" aria-label="Buscar" onclick={() => store.runAction("search")}>
      <Icon name="search" />{#if !compact}<span>Buscar</span><kbd>{shortcut("search")}</kbd>{/if}
    </button>
  </nav>

  <div class="favorites">
    {#each store.favorites() as p (p.id)}
      <button class="fav" title="Nueva conversación en {p.name}" aria-label={p.name} onclick={() => store.newTab(p.id)}><ProviderIcon providerId={p.id} size={17} /></button>
    {/each}
    <button class="fav dim" title="Todos los proveedores" aria-label="Todos los proveedores" onclick={() => providerMenu()}><Icon name="plus" /></button>
  </div>

  <!-- Con pestañas horizontales los espacios ya se listan debajo: no se repite el selector. -->
  {#if !horizontal}
  <button
    class="row workspace"
    title="Espacio de trabajo: {workspace.name}"
    aria-label="Espacio de trabajo"
    onclick={workspaceSwitcher}
    oncontextmenu={(e) => { e.preventDefault(); workspaceMenu(workspace.id); }}
  >
    <span class="glyph" style:color={workspace.color}>{workspace.icon}</span>
    {#if !compact}<span class="ellipsis">{workspace.name}</span><Icon name="chevronDown" size={14} />{/if}
  </button>
  {/if}

  <div class="scroll">
    {#if horizontal}
      {#if !compact}<h3>Espacios</h3>{/if}
      {#each app.workspaces as w (w.id)}
        <button class="row" class:current={w.id === workspace.id} title={w.name} onclick={() => store.switchWorkspace(w.id)} oncontextmenu={(e) => { e.preventDefault(); workspaceMenu(w.id); }}>
          <span class="glyph" style:color={w.color}>{w.icon}</span>{#if !compact}<span class="ellipsis">{w.name}</span>{/if}
        </button>
      {/each}
      <button class="row" title="Nuevo espacio" aria-label="Nuevo espacio" onclick={() => (ui.dialog = { kind: "workspace", id: null })}>
        <span class="glyph"><Icon name="plus" size={14} /></span>{#if !compact}<span>Nuevo espacio</span>{/if}
      </button>
    {:else}
      {#each sections as section (section.key)}
        <div class="section" data-drop-tabs={section.paneId} data-axis="y" role="tablist" aria-label={section.title}>
          {#if !compact}<h3>{section.title}</h3>{/if}
          {#each section.ids as id (id)}
            <TabItem {id} {variant} current={isCurrent(id)} insert={insertAt(section.paneId, id)} />
          {:else}
            {#if !compact}<p class="hint">Arrastra aquí una pestaña</p>{/if}
          {/each}
        </div>
      {:else}
        {#if !compact}<p class="hint">No hay pestañas abiertas en este espacio.</p>{/if}
      {/each}
    {/if}
  </div>

  <!-- Debajo de la lista: al aparecer durante el arrastre no desplaza las pestañas. -->
  {#if draggingTab && app.workspaces.length > 1}
    <div class="section targets">
      {#if !compact}<h3>Mover a otro espacio</h3>{/if}
      {#each app.workspaces.filter((w) => w.id !== workspace.id) as w (w.id)}
        <div class="row target" class:over={drag.target?.kind === "workspace" && drag.target.id === w.id} data-drop-workspace={w.id} title={w.name}>
          <span class="glyph" style:color={w.color}>{w.icon}</span>{#if !compact}<span class="ellipsis">{w.name}</span>{/if}
        </div>
      {/each}
    </div>
  {/if}

  {#if !compact}<Toast />{/if}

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
  .row.current { background: var(--bg-active); color: var(--text); }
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
  .workspace { margin-top: var(--space-2); color: var(--text); }
  .workspace :global(svg) { color: var(--text-faint); }
  .glyph { flex: none; width: 16px; text-align: center; font-size: var(--text-s); }
  .scroll { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; margin-top: var(--space-2); }
  .compact .scroll { display: flex; flex-direction: column; align-items: center; width: 100%; border-top: var(--line) solid var(--border); padding-top: var(--space-2); }
  .compact .scroll::-webkit-scrollbar { width: 0; }
  .section { display: flex; flex-direction: column; gap: 1px; margin-bottom: var(--space-3); }
  .compact .section { margin-bottom: var(--space-2); }
  h3 { padding: var(--space-1) var(--space-2); font-size: var(--text-xs); font-weight: var(--weight-medium); color: var(--text-faint); }
  .targets { flex: none; margin: 0 0 var(--space-2); width: 100%; }
  .compact .targets { align-items: center; }
  .hint { padding: var(--space-1) var(--space-2); font-size: var(--text-s); color: var(--text-faint); }
  .target { display: flex; align-items: center; border: var(--line) dashed var(--border-strong); }
  .target.over { border-color: var(--accent); background: var(--accent-soft); color: var(--text); }
  .bottom { padding-top: var(--space-2); border-top: var(--line) solid var(--border); }
  .compact .bottom { align-items: center; width: 100%; }
</style>
