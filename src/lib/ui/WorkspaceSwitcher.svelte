<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, markOf, startDrag } from "./drag.svelte";
  import { autofocus } from "./focus";
  import Icon from "./Icon.svelte";
  import { workspaceMenu } from "./menus";

  /**
   * Selector de espacios, arriba de la barra lateral. La lista se despliega dentro de la barra,
   * sin tapar las páginas; sirve para cambiar, reordenar y recibir contenido arrastrado.
   */
  let { compact }: { compact: boolean } = $props();
  const active = $derived(model.activeWorkspace(app));
  let root = $state<HTMLDivElement>();

  const open = (id: string) => {
    ui.spacesOpen = false;
    if (id !== app.activeWorkspace) store.switchWorkspace(id);
  };
  const create = () => {
    ui.spacesOpen = false;
    ui.dialog = { kind: "workspace", id: null };
  };

  function finish(id: string, value: string | null) {
    if (ui.renaming !== id) return;
    ui.renaming = null;
    const w = app.workspaces.find((x) => x.id === id);
    if (w && value?.trim()) w.name = value.trim();
    store.focusActiveView();
  }

  // Un clic fuera pliega la lista. Si el foco se va a una página, también.
  const outside = (e: Event) => !drag.source && !root?.contains(e.target as globalThis.Node) && (ui.spacesOpen = false);
</script>

<svelte:window onpointerdown={outside} onblur={() => !drag.source && !ui.renaming && (ui.spacesOpen = false)} onkeydown={(e) => e.key === "Escape" && (ui.spacesOpen = false)} />

<div class="switcher" class:compact bind:this={root} data-spaces>
  <button class="current" data-drop-switcher title="{active.name} · cambiar de espacio" aria-label="Espacio: {active.name}" aria-haspopup="true" aria-expanded={ui.spacesOpen} onclick={() => (ui.spacesOpen = !ui.spacesOpen)} oncontextmenu={(e) => { e.preventDefault(); workspaceMenu(active.id); }}>
    <span class="badge" style:--space={active.color}>{active.icon}</span>
    {#if !compact}
      <span class="name ellipsis">{active.name}</span>
      <span class="chevron"><Icon name="chevronsUpDown" size={14} /></span>
    {/if}
  </button>

  {#if ui.spacesOpen}
    <div class="panel floating" role="menu" aria-label="Espacios de trabajo">
      <div class="head section-label">Espacios</div>
      <div class="list" data-scroll="y">
        {#each app.workspaces as w (w.id)}
          {@const mark = markOf(w.id)}
          {@const count = store.conversationCount(w.id)}
          <div
            class="space"
            class:active={w.id === active.id}
            class:drop-before={mark === "before"}
            class:drop-after={mark === "after"}
            class:drop-into={mark === "into"}
            class:dragged={drag.source?.id === w.id}
            data-drop-workspace={w.id}
            role="menuitem"
            tabindex="0"
            aria-current={w.id === active.id}
            aria-label={w.name}
            title="{w.name} · {count} conversaciones"
            onpointerdown={(e) => !(e.target as HTMLElement).closest("button, input") && startDrag(e, { kind: "workspace", id: w.id, label: w.name })}
            onclick={(e) => !(e.target as HTMLElement).closest("button, input") && open(w.id)}
            ondblclick={(e) => !(e.target as HTMLElement).closest("button") && (ui.renaming = w.id)}
            oncontextmenu={(e) => { e.preventDefault(); e.stopPropagation(); workspaceMenu(w.id, true); }}
            onkeydown={(e) => e.key === "Enter" && e.target === e.currentTarget && open(w.id)}
          >
            <span class="badge small" style:--space={w.color}>{w.icon}</span>
            {#if ui.renaming === w.id}
              <input type="text" data-capture-keys aria-label="Nombre del espacio" maxlength="60" value={w.name} use:autofocus onblur={(e) => finish(w.id, e.currentTarget.value)}
                onkeydown={(e) => { e.stopPropagation(); if (e.key === "Enter") finish(w.id, e.currentTarget.value); if (e.key === "Escape") finish(w.id, null); }} />
            {:else}
              <span class="name ellipsis">{w.name}</span>
            {/if}
            <span class="count">{count || ""}</span>
            <button class="icon more" title="Opciones del espacio" aria-label="Opciones de {w.name}" onclick={() => workspaceMenu(w.id, true)}><Icon name="more" size={14} /></button>
          </div>
        {/each}
      </div>
      <button class="add" onclick={create}><Icon name="plus" size={14} /> Nuevo espacio</button>
    </div>
  {/if}
</div>

<style>
  .switcher { position: relative; flex: 1; min-width: 0; }
  .switcher.compact { flex: none; }
  .current { justify-content: flex-start; width: 100%; height: 32px; padding: 0 var(--space-1); }
  .compact .current { justify-content: center; width: 44px; }
  .badge { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border-radius: var(--radius); background: color-mix(in srgb, var(--space) 22%, transparent); box-shadow: inset 0 0 0 var(--line) color-mix(in srgb, var(--space) 45%, transparent); color: color-mix(in srgb, var(--space) 70%, var(--text)); font-size: var(--text-s); }
  .badge.small { width: 22px; height: 22px; }
  .current .name { flex: 1; text-align: left; font-size: var(--text-l); font-weight: var(--weight-bold); letter-spacing: -0.01em; }
  .chevron { display: grid; color: var(--text-faint); }
  .panel { position: absolute; z-index: 15; top: calc(100% + 6px); left: 0; right: -34px; min-width: 200px; padding: var(--space-1); animation: appear var(--medium) var(--ease); }
  /* Cubre el hueco hasta el botón: al bajar arrastrando no se sale del selector. */
  .panel::before { content: ""; position: absolute; left: 0; right: 0; bottom: 100%; height: 8px; }
  .compact .panel { right: auto; width: 232px; }
  .head { padding: var(--space-1) var(--space-2); }
  .list { display: flex; flex-direction: column; gap: 1px; max-height: min(320px, 50vh); overflow-y: auto; }
  .space { position: relative; display: flex; align-items: center; gap: var(--space-2); flex: none; height: 34px; padding: 0 var(--space-1) 0 var(--space-2); border-radius: var(--radius); }
  .space:hover { background: var(--bg-hover); }
  .space.active { background: var(--bg-active); font-weight: var(--weight-medium); }
  .space.dragged { opacity: 0.35; }
  .space .name { flex: 1; }
  input { flex: 1; min-width: 0; }
  input[type="text"] { height: 24px; padding: 0 var(--space-1); }
  .count { font-size: var(--text-xs); color: var(--text-faint); }
  .more { width: 24px; height: 24px; opacity: 0; }
  .space:hover .more, .space:focus-within .more { opacity: 1; }
  .add { justify-content: flex-start; width: 100%; height: 32px; margin-top: var(--space-1); color: var(--text-dim); }
</style>
