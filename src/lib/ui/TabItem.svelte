<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, startDrag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import LayoutIcon from "./LayoutIcon.svelte";
  import { conversationMenu, mainMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";
  import RenameField from "./RenameField.svelte";

  /**
   * Una fila o pestaña. Representa una pestaña principal (`main`) o una conversación.
   * `list` barra lateral, `child` dentro de un mosaico, `rail` compacta, `strip` horizontal.
   */
  let { main = null, conversation = null, variant, current }: {
    main?: string | null;
    conversation?: string | null;
    variant: "list" | "child" | "rail" | "strip";
    current: boolean;
  } = $props();

  const tabbed = $derived(main ? (model.locateMain(app, main)?.main ?? null) : null);
  const ids = $derived(tabbed ? model.conversationsOf(tabbed.root) : []);
  // Una pestaña principal con una sola conversación es, a todos los efectos, esa conversación.
  const mosaic = $derived(!!tabbed && ids.length !== 1);
  const id = $derived(conversation ?? (mosaic ? null : ids[0]));
  const c = $derived(id ? app.conversations[id] : null);
  const states = $derived((mosaic ? ids : id ? [id] : []).map(store.rt));
  const info = $derived({
    loading: states.some((s) => s.loading),
    audio: states.some((s) => s.audio),
    error: !mosaic && !!states[0]?.error,
    suspended: states.length > 0 && states.every((s) => s.suspended),
    sleeping: states.length > 0 && states.every((s) => !s.loaded || s.suspended),
  });
  const title = $derived(mosaic ? model.mainTitle(app, tabbed!) : c ? model.title(app, c) : "");
  const key = $derived(mosaic ? main! : id!);
  const renaming = $derived(ui.renaming === key && variant !== "rail");
  const dragged = $derived(drag.source?.id === (main ?? conversation));
  const mark = $derived(drag.target?.mark && drag.target.mark.id === (main ?? conversation) ? drag.target.mark.place : null);
  const source = $derived(main ? { kind: "main" as const, id: main, label: title } : { kind: "conversation" as const, id: conversation!, label: title });

  const open = () => (main ? store.activateMain(main) : store.activate(conversation!));
  const close = () => (main ? store.closeMain(main) : store.closeTab(conversation!));
  const menu = () => (main ? mainMenu(main) : conversationMenu(conversation!));
</script>

<div
  class="tab {variant}"
  class:current
  class:before={mark === "before"}
  class:after={mark === "after"}
  class:into={mark === "into"}
  class:dragged
  class:sleeping={info.sleeping}
  class:mosaic
  data-tab={id}
  data-main={main}
  data-drop-main={main}
  data-drop-conv={variant === "child" ? conversation : null}
  data-axis={variant === "strip" ? "x" : "y"}
  role="tab"
  tabindex="0"
  aria-selected={current}
  aria-label={title}
  title={c ? `${title}\n${c.url}` : `${title}\n${ids.length} conversaciones`}
  onpointerdown={(e) => {
    if ((e.target as HTMLElement).closest("button, input")) return;
    if (e.button === 1) return e.preventDefault();
    if (e.button !== 0) return;
    startDrag(e, source);
  }}
  onclick={(e) => !(e.target as HTMLElement).closest("button, input") && open()}
  onauxclick={(e) => e.button === 1 && !tabbed?.pinned && close()}
  oncontextmenu={(e) => { e.preventDefault(); e.stopPropagation(); menu(); }}
  ondblclick={(e) => !(e.target as HTMLElement).closest("button") && variant !== "rail" && (ui.renaming = key)}
  onkeydown={(e) => e.key === "Enter" && !renaming && e.target === e.currentTarget && open()}
>
  {#if mosaic && variant === "list"}
    <button class="fold" aria-label={tabbed!.collapsed ? "Desplegar" : "Plegar"} title={tabbed!.collapsed ? "Desplegar" : "Plegar"} aria-expanded={!tabbed!.collapsed} onclick={() => (tabbed!.collapsed = !tabbed!.collapsed)}>
      <span class:closed={tabbed!.collapsed}><Icon name="chevronDown" size={12} /></span>
    </button>
  {/if}
  <span class="lead">
    {#if info.loading}<span class="spinner" aria-label="Cargando"></span>
    {:else if info.error}<span class="error"><Icon name="warning" size={15} /></span>
    {:else if mosaic}<LayoutIcon root={tabbed!.root} />
    {:else if c}<ProviderIcon providerId={c.providerId} favicon={c.favicon} size={15} />{/if}
  </span>
  {#if variant !== "rail"}
    {#if renaming}<RenameField id={key} />{:else}<span class="title ellipsis">{title}</span>{/if}
    {#if info.audio}<Icon name="audio" size={13} />{/if}
    {#if info.suspended}<span class="faint" title="Suspendida"><Icon name="moon" size={12} /></span>{/if}
    <span class="end">
      {#if tabbed?.pinned}<span class="pin" title="Fijada"><Icon name="pin" size={12} /></span>{/if}
      {#if mosaic}<span class="count">{ids.length}</span>{/if}
      <span class="actions">
        {#if variant !== "strip"}
          <button class="icon" title="Más acciones" aria-label="Más acciones" onclick={menu}><Icon name="more" size={14} /></button>
        {/if}
        {#if !tabbed?.pinned}
          <button class="icon x" title={mosaic ? `Cerrar mosaico (${ids.length} conversaciones)` : "Cerrar conversación"} aria-label="Cerrar pestaña" onclick={close}><Icon name={mosaic ? "closeAll" : "close"} size={14} /></button>
        {/if}
      </span>
    </span>
  {/if}
</div>

<style>
  .tab { position: relative; display: flex; align-items: center; gap: var(--space-2); flex: none; height: var(--row); padding: 0 var(--space-1) 0 var(--space-2); border-radius: var(--radius); color: var(--text-dim); transition: background-color var(--fast) var(--ease), color var(--fast) var(--ease); }
  .tab:hover { background: var(--bg-hover); color: var(--text); }
  .tab.current { background: var(--bg-active); color: var(--text); }
  .tab.dragged { opacity: 0.4; }
  .lead { display: grid; place-items: center; flex: none; width: 16px; }
  .sleeping .lead { opacity: 0.6; }
  .title { flex: 1; }
  .end { display: flex; align-items: center; flex: none; }
  .actions { display: none; }
  .actions button { width: 22px; height: 22px; }
  .tab:hover .actions, .tab:focus-within .actions, .tab.current .actions { display: flex; }
  .x { color: var(--text-dim); }
  .x:hover:not(:disabled) { background: var(--danger-soft); color: var(--danger); }
  .tab:hover .pin, .tab:focus-within .pin, .tab:hover .count, .tab:focus-within .count { display: none; }
  .pin, .faint { display: grid; place-items: center; color: var(--text-faint); }
  .pin { width: 22px; }
  .count { min-width: 22px; text-align: center; font-size: var(--text-xs); color: var(--text-faint); }
  .error { color: var(--danger); display: grid; }
  .fold { flex: none; width: 14px; height: 22px; margin-left: -6px; margin-right: -4px; padding: 0; color: var(--text-faint); }
  .fold span { display: grid; transition: transform var(--medium) var(--ease); }
  .fold span.closed { transform: rotate(-90deg); }
  .child { height: 28px; margin-left: var(--space-5); font-size: var(--text-s); }
  .child.current { background: var(--bg-hover); }

  .rail { justify-content: center; width: 36px; height: 34px; padding: 0; }
  .rail.current { box-shadow: inset 2px 0 0 var(--accent); }
  .strip { flex: 0 1 200px; min-width: 96px; height: var(--control); }
  /* Destino del arrastre: línea de inserción o resalte al combinar. */
  .tab.before::before, .tab.after::after { content: ""; position: absolute; left: 4px; right: 4px; height: 2px; border-radius: 1px; background: var(--accent); }
  .tab.before::before { top: -1px; }
  .tab.after::after { bottom: -1px; }
  .strip.before::before, .strip.after::after { top: 3px; bottom: 3px; left: auto; right: auto; width: 2px; height: auto; }
  .strip.before::before { left: -1px; }
  .strip.after::after { right: -1px; }
  .tab.into { background: var(--accent-soft); box-shadow: inset 0 0 0 var(--line) var(--accent); color: var(--text); }
  .strip .end { min-width: 4px; }
  /* En horizontal la X está siempre a la vista, como en un navegador. */
  .strip .actions { display: flex; }
  .strip:not(.current):not(:hover) .x { color: var(--text-faint); }
</style>
