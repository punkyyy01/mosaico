<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, markOf, startDrag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import LayoutIcon from "./LayoutIcon.svelte";
  import { conversationMenu, mainMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";
  import RenameField from "./RenameField.svelte";

  /**
   * Una fila o pestaña. Representa una pestaña principal (`main`) o una conversación.
   * `list` barra lateral, `child` dentro de un grupo, `rail` compacta, `top` pestañas
   * superiores y `strip` pestañas internas de un panel.
   */
  let { main = null, conversation = null, variant, current }: {
    main?: string | null;
    conversation?: string | null;
    variant: "list" | "child" | "rail" | "top" | "strip";
    current: boolean;
  } = $props();

  const tabbed = $derived(main ? (model.locateMain(app, main)?.main ?? null) : null);
  const ids = $derived(tabbed ? model.conversationsOf(tabbed.root) : []);
  // Una pestaña principal con una sola conversación es, a todos los efectos, esa conversación.
  const group = $derived(!!tabbed && ids.length !== 1);
  // Varias pestañas en un solo panel son una agrupación; con varios paneles, un mosaico.
  const stack = $derived(group && tabbed!.root.type === "pane" && ids.length > 1);
  const id = $derived(conversation ?? (group ? null : ids[0]));
  const c = $derived(id ? app.conversations[id] : null);
  const states = $derived((group ? ids : id ? [id] : []).map(store.rt));
  const info = $derived({
    loading: states.some((s) => s.loading),
    audio: states.some((s) => s.audio),
    error: !group && !!states[0]?.error,
    suspended: states.length > 0 && states.every((s) => s.suspended),
    sleeping: states.length > 0 && states.every((s) => !s.loaded || s.suspended),
  });
  const title = $derived(group ? model.mainTitle(app, tabbed!) : c ? model.title(app, c) : "");
  const key = $derived(group ? main! : id!);
  const renaming = $derived(ui.renaming === key && variant !== "rail");
  const dragged = $derived(drag.source?.id === (main ?? conversation));
  const mark = $derived(markOf(main ?? conversation));
  const horizontal = $derived(variant === "top" || variant === "strip");
  const source = $derived({
    kind: main ? ("main" as const) : ("conversation" as const),
    id: (main ?? conversation)!,
    label: title,
    providerId: c?.providerId,
    favicon: c?.favicon,
  });

  const open = () => (main ? store.activateMain(main) : store.activate(conversation!));
  const close = () => (main ? store.closeMain(main) : store.closeTab(conversation!));
  const menu = () => (main ? mainMenu(main) : conversationMenu(conversation!));
</script>

<div
  class="tab {variant}"
  class:current
  class:drop-before={mark === "before"}
  class:drop-after={mark === "after"}
  class:drop-into={mark === "into"}
  class:drop-x={horizontal}
  class:dragged
  class:sleeping={info.sleeping}
  class:group
  data-tab={id}
  data-main={main}
  data-drop-main={main}
  data-drop-conv={variant === "child" ? conversation : null}
  data-axis={horizontal ? "x" : "y"}
  role="tab"
  tabindex="0"
  aria-selected={current}
  aria-label={title}
  title={c ? `${title}\n${store.provider(c.providerId).name} · ${c.url}` : `${title}\n${ids.length} conversaciones`}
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
  {#if group && variant === "list"}
    <button class="fold" aria-label={tabbed!.collapsed ? "Desplegar" : "Plegar"} title={tabbed!.collapsed ? "Desplegar" : "Plegar"} aria-expanded={!tabbed!.collapsed} onclick={() => (tabbed!.collapsed = !tabbed!.collapsed)}>
      <span class="shape">{#if stack}<Icon name="layers" size={15} />{:else}<LayoutIcon root={tabbed!.root} />{/if}</span>
      <span class="chevron" class:closed={tabbed!.collapsed}><Icon name="chevronDown" size={14} /></span>
    </button>
  {:else}
    <span class="lead">
      {#if info.loading}<span class="spinner" aria-label="Cargando"></span>
      {:else if info.error}<span class="error"><Icon name="warning" size={15} /></span>
      {:else if stack}<Icon name="layers" size={15} />
      {:else if group}<LayoutIcon root={tabbed!.root} size={variant === "rail" ? 20 : 15} />
      {:else if c}<ProviderIcon providerId={c.providerId} favicon={c.favicon} size={variant === "rail" ? 18 : variant === "child" ? 14 : 16} />{/if}
    </span>
  {/if}
  {#if variant === "rail"}
    <span class="caption ellipsis">{group ? (tabbed!.name ?? `${ids.length} chats`) : title}</span>
  {:else}
    {#if renaming}<RenameField id={key} />{:else}<span class="title ellipsis">{title}</span>{/if}
    {#if info.audio}<span class="faint"><Icon name="audio" size={13} /></span>{/if}
    {#if info.suspended}<span class="faint" title="Suspendida"><Icon name="moon" size={12} /></span>{/if}
    <span class="end">
      {#if tabbed?.pinned}<span class="pin" title="Fijada"><Icon name="pin" size={12} /></span>{/if}
      {#if group && (tabbed!.collapsed || horizontal)}<span class="count">{ids.length}</span>{/if}
      <span class="actions">
        {#if !horizontal}
          <button class="icon" title="Más acciones" aria-label="Más acciones" onclick={menu}><Icon name="more" size={14} /></button>
        {/if}
        {#if !tabbed?.pinned}
          <button class="icon x" title={group ? `Cerrar ${stack ? "grupo" : "mosaico"} (${ids.length} conversaciones)` : "Cerrar conversación"} aria-label="Cerrar pestaña" onclick={close}><Icon name="close" size={13} /></button>
        {/if}
      </span>
    </span>
  {/if}
</div>

<style>
  .tab { position: relative; display: flex; align-items: center; gap: var(--space-2); flex: none; min-width: 0; height: var(--row); padding: 0 var(--space-1) 0 var(--space-2); border-radius: var(--radius); color: var(--text-dim); transition: background-color var(--fast) var(--ease), color var(--fast) var(--ease), opacity var(--fast) var(--ease); }
  .tab:hover { background: var(--bg-hover); color: var(--text); }
  .tab.current { background: var(--bg-active); color: var(--text); }
  .tab.dragged { opacity: 0.35; }
  .lead { display: grid; place-items: center; flex: none; width: 16px; }
  .sleeping .lead { opacity: 0.55; }
  .title { flex: 1; }
  .group.list .title, .group.top .title { font-weight: var(--weight-medium); color: var(--text); }
  .end { display: flex; align-items: center; flex: none; }
  /* Las acciones no ocupan sitio hasta que se apunta o se enfoca: más título a la vista. */
  .actions { display: none; }
  .actions button { width: 22px; height: 22px; }
  .tab:hover .actions, .tab:focus-within .actions { display: flex; }
  .x:hover:not(:disabled) { background: var(--danger-soft); color: var(--danger); }
  .tab:hover .pin, .tab:focus-within .pin { display: none; }
  .pin, .faint { display: grid; place-items: center; color: var(--text-faint); }
  .pin { width: 20px; }
  .count { min-width: 18px; margin-right: 2px; padding: 0 4px; border-radius: var(--radius-s); background: var(--bg-hover); text-align: center; font-size: var(--text-xs); color: var(--text-faint); }
  .error { color: var(--danger); display: grid; }

  /* Grupos: la miniatura deja paso al plegado al apuntar. */
  .fold { display: grid; flex: none; width: 16px; height: 22px; padding: 0; color: inherit; }
  .fold:hover:not(:disabled), .fold:active:not(:disabled) { background: var(--bg-active); }
  .fold > span { grid-area: 1 / 1; display: grid; place-items: center; }
  .chevron { opacity: 0; transition: transform var(--medium) var(--ease); }
  .chevron.closed { transform: rotate(-90deg); }
  .tab:hover .shape, .fold:focus-visible .shape { opacity: 0; }
  .tab:hover .chevron, .fold:focus-visible .chevron { opacity: 1; }

  .child { height: 28px; font-size: var(--text-s); }
  .child.current { background: var(--bg-hover); color: var(--text); }
  /* Marca de lo activo: una tesela de acento. */
  .list.current:not(.group)::before, .child.current::before { content: ""; position: absolute; left: 0; top: 50%; width: 3px; height: 14px; margin-top: -7px; border-radius: 0 2px 2px 0; background: var(--accent); }
  .child.current.drop-before::before { left: 2px; top: -2px; width: auto; height: 2px; margin: 0; }

  .rail { flex-direction: column; justify-content: center; gap: 3px; width: 52px; height: 48px; padding: 0 2px; }
  .rail .caption { max-width: 100%; font-size: 10px; line-height: 1.2; }
  .rail .lead { width: 20px; height: 20px; }
  .rail.current::before { content: ""; position: absolute; left: -6px; top: 14px; width: 3px; height: 20px; border-radius: 0 2px 2px 0; background: var(--accent); }

  .top { flex: 0 1 196px; min-width: 104px; height: 30px; }
  .strip { flex: 0 1 180px; min-width: 92px; height: 26px; padding-left: var(--space-2); font-size: var(--text-s); }
  .top.current, .strip.current { background: var(--bg-raised); box-shadow: inset 0 0 0 var(--line) var(--border-strong); }
  .top:not(.current) + :global(.top:not(.current))::after { content: ""; position: absolute; left: -2px; top: 8px; bottom: 8px; width: var(--line); background: var(--border); }
  /* En horizontal la X de la activa está siempre a la vista, como en un navegador. */
  .top.current .actions, .strip.current .actions { display: flex; }
  .top .end, .strip .end { min-width: 4px; }
</style>
