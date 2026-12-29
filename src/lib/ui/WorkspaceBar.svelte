<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, startDrag } from "./drag.svelte";
  import { autofocus } from "./focus";
  import Icon from "./Icon.svelte";
  import { workspaceMenu } from "./menus";

  /** Selector permanente de espacios: cambiar, reordenar y recibir contenido arrastrado. */
  const compact = $derived(app.sidebar.compact);
  const active = $derived(model.activeWorkspace(app).id);
  let list = $state<HTMLDivElement>();

  $effect(() => {
    const id = active;
    app.workspaces.length;
    queueMicrotask(() => list?.querySelector(`[data-drop-workspace="${id}"]`)?.scrollIntoView({ block: "nearest" }));
  });

  const open = (id: string) => id !== app.activeWorkspace && store.switchWorkspace(id);
  const create = () => (ui.dialog = { kind: "workspace", id: null });
  const mark = (id: string) => (drag.target?.mark?.id === id ? drag.target.mark.place : null);

  function finish(id: string, value: string | null) {
    if (ui.renaming !== id) return;
    ui.renaming = null;
    const w = app.workspaces.find((x) => x.id === id);
    if (w && value?.trim()) w.name = value.trim();
    store.focusActiveView();
  }
</script>

<div class="spaces" class:compact>
  {#if !compact}
    <div class="head">
      <h3>Espacios</h3>
      <button class="icon" title="Nuevo espacio" aria-label="Nuevo espacio" onclick={create}><Icon name="plus" size={14} /></button>
    </div>
  {/if}
  <div class="list" bind:this={list}>
    {#each app.workspaces as w (w.id)}
      <div
        class="space"
        class:current={w.id === active}
        class:before={mark(w.id) === "before"}
        class:after={mark(w.id) === "after"}
        class:into={mark(w.id) === "into"}
        class:dragged={drag.source?.id === w.id}
        data-drop-workspace={w.id}
        role="button"
        tabindex="0"
        aria-current={w.id === active}
        aria-label={w.name}
        title="{w.name} · {store.conversationCount(w.id)} conversaciones"
        onpointerdown={(e) => !(e.target as HTMLElement).closest("button, input") && startDrag(e, { kind: "workspace", id: w.id, label: w.name })}
        onclick={(e) => !(e.target as HTMLElement).closest("button, input") && open(w.id)}
        ondblclick={(e) => !compact && !(e.target as HTMLElement).closest("button") && (ui.renaming = w.id)}
        oncontextmenu={(e) => { e.preventDefault(); e.stopPropagation(); workspaceMenu(w.id, !compact); }}
        onkeydown={(e) => e.key === "Enter" && e.target === e.currentTarget && open(w.id)}
      >
        <span class="glyph" style:color={w.color}>{w.icon}</span>
        {#if !compact}
          {#if ui.renaming === w.id}
            <input
              type="text"
              data-capture-keys
              aria-label="Nombre del espacio"
              maxlength="60"
              value={w.name}
              use:autofocus
              onblur={(e) => finish(w.id, e.currentTarget.value)}
              onkeydown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") finish(w.id, e.currentTarget.value);
                if (e.key === "Escape") finish(w.id, null);
              }}
            />
          {:else}
            <span class="name ellipsis">{w.name}</span>
          {/if}
          <button class="icon more" title="Opciones del espacio" aria-label="Opciones de {w.name}" onclick={() => workspaceMenu(w.id, true)}><Icon name="more" size={14} /></button>
        {/if}
      </div>
    {/each}
  </div>
  {#if compact}
    <button class="icon" title="Nuevo espacio" aria-label="Nuevo espacio" onclick={create}><Icon name="plus" size={14} /></button>
  {/if}
</div>

<style>
  .spaces { flex: none; width: 100%; padding: var(--space-1) 0 var(--space-2); border-top: var(--line) solid var(--border); }
  .spaces.compact { display: flex; flex-direction: column; align-items: center; gap: 2px; padding-top: var(--space-2); }
  .head { display: flex; align-items: center; height: 24px; padding-left: var(--space-2); }
  h3 { flex: 1; font-size: var(--text-xs); font-weight: var(--weight-medium); color: var(--text-faint); }
  .head button { width: 24px; height: 22px; }
  /* Cinco a la vista; el resto, desplazando. */
  .list { display: flex; flex-direction: column; gap: 1px; max-height: 144px; overflow-x: hidden; overflow-y: auto; }
  .compact .list { align-items: center; width: 100%; }
  .compact .list::-webkit-scrollbar { width: 0; }
  .space { position: relative; display: flex; align-items: center; gap: var(--space-2); flex: none; width: 100%; height: 28px; padding: 0 var(--space-1) 0 var(--space-2); border-radius: var(--radius); color: var(--text-dim); transition: background-color var(--fast) var(--ease), color var(--fast) var(--ease); }
  .compact .space { justify-content: center; width: 36px; padding: 0; }
  .space:hover { background: var(--bg-hover); color: var(--text); }
  .space.current { background: var(--bg-active); color: var(--text); font-weight: var(--weight-medium); box-shadow: inset 2px 0 0 var(--accent); }
  .space.dragged { opacity: 0.4; }
  .space.into { background: var(--accent-soft); box-shadow: inset 0 0 0 var(--line) var(--accent); color: var(--text); }
  .space.before::before, .space.after::after { content: ""; position: absolute; left: 4px; right: 4px; height: 2px; border-radius: 1px; background: var(--accent); }
  .space.before::before { top: -1px; }
  .space.after::after { bottom: -1px; }
  .glyph { flex: none; width: 16px; text-align: center; font-size: var(--text-s); }
  .name { flex: 1; }
  input[type="text"] { flex: 1; min-width: 0; height: 22px; padding: 0 var(--space-1); }
  .more { width: 22px; height: 22px; visibility: hidden; }
  .space:hover .more, .space:focus-within .more, .space.current .more { visibility: visible; }
</style>
