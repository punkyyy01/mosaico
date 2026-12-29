<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, startDrag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import { tabMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";
  import RenameField from "./RenameField.svelte";

  /** `list` en la barra lateral, `rail` en modo compacto y `strip` en pestañas horizontales. */
  let { id, variant, current, insert = false }: { id: string; variant: "list" | "rail" | "strip"; current: boolean; insert?: boolean } = $props();

  const tab = $derived(app.tabs[id]);
  const info = $derived(store.rt(id));
  const title = $derived(model.tabTitle(app, tab));
  const renaming = $derived(ui.renaming === id && variant !== "rail");
  const dragged = $derived(drag.source?.kind === "tab" && drag.source.id === id);
</script>

<div
  class="tab {variant}"
  class:current
  class:insert
  class:dragged
  class:sleeping={!info.loaded || info.suspended}
  data-tab={id}
  role="tab"
  tabindex="0"
  aria-selected={current}
  aria-label={title}
  title="{title}&#10;{tab.url}"
  onpointerdown={(e) => {
    if ((e.target as HTMLElement).closest("button, input")) return;
    if (e.button === 1) return e.preventDefault();
    if (e.button !== 0) return;
    store.activate(id);
    startDrag(e, { kind: "tab", id, label: title });
  }}
  onauxclick={(e) => e.button === 1 && !tab.pinned && store.closeTab(id)}
  oncontextmenu={(e) => { e.preventDefault(); tabMenu(id); }}
  ondblclick={() => variant !== "rail" && (ui.renaming = id)}
  onkeydown={(e) => e.key === "Enter" && !renaming && store.activate(id)}
>
  <span class="lead">
    {#if info.loading}<span class="spinner" aria-label="Cargando"></span>
    {:else if info.error}<span class="error"><Icon name="warning" size={15} /></span>
    {:else}<ProviderIcon providerId={tab.providerId} favicon={tab.favicon} size={15} />{/if}
  </span>
  {#if variant !== "rail"}
    {#if renaming}<RenameField {id} />{:else}<span class="title ellipsis">{title}</span>{/if}
    {#if info.audio}<Icon name="audio" size={13} />{/if}
    {#if info.suspended}<span class="faint" title="Suspendida"><Icon name="moon" size={12} /></span>{/if}
    <span class="end">
      {#if tab.pinned}<span class="pin" title="Fijada"><Icon name="pin" size={12} /></span>{/if}
      <span class="actions">
        {#if variant === "list"}
          <button class="icon" title="Más acciones" aria-label="Más acciones" onclick={() => tabMenu(id)}><Icon name="more" size={14} /></button>
        {/if}
        {#if !tab.pinned}
          <button class="icon x" title="Cerrar pestaña" aria-label="Cerrar pestaña" onclick={() => store.closeTab(id)}><Icon name="close" size={14} /></button>
        {/if}
      </span>
    </span>
  {/if}
</div>

<style>
  .tab { display: flex; align-items: center; gap: var(--space-2); flex: none; height: var(--row); padding: 0 var(--space-1) 0 var(--space-2); border-radius: var(--radius); color: var(--text-dim); transition: background-color var(--fast) var(--ease), color var(--fast) var(--ease); }
  .tab:hover { background: var(--bg-hover); color: var(--text); }
  .tab.current { background: var(--bg-active); color: var(--text); }
  .tab.dragged { opacity: 0.4; }
  .lead { display: grid; place-items: center; flex: none; width: 16px; }
  .sleeping .lead { opacity: 0.6; }
  .title { flex: 1; }
  .end { display: flex; align-items: center; flex: none; }
  .actions { display: none; }
  .actions button { width: 22px; height: 22px; }
  .tab:hover .actions, .tab:focus-within .actions { display: flex; }
  .tab:hover .pin, .tab:focus-within .pin { display: none; }
  .pin, .faint { display: grid; place-items: center; color: var(--text-faint); }
  .pin { width: 22px; }
  .error { color: var(--danger); display: grid; }

  .list.insert { box-shadow: 0 -2px 0 var(--accent); }
  .rail { justify-content: center; width: 36px; height: 34px; padding: 0; }
  .rail.current { box-shadow: inset 2px 0 0 var(--accent); }
  .rail.insert { box-shadow: 0 -2px 0 var(--accent); }
  .strip { flex: 0 1 200px; min-width: 96px; height: var(--control); }
  .strip.current { background: var(--bg-active); }
  .strip.insert { box-shadow: -2px 0 0 var(--accent); }
  .strip .end { min-width: 4px; }
  .strip:not(.current):not(:hover) .actions { display: none; }
  .strip.current .actions { display: flex; }
</style>
