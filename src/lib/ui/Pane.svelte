<script lang="ts">
  import * as model from "../core/model";
  import type { Rect } from "../core/layout";
  import type { Pane } from "../core/types";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, startDrag } from "./drag.svelte";
  import { autofocus } from "./focus";
  import Icon from "./Icon.svelte";
  import { paneMenu, providerMenu, tabMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";

  let { pane, rect, active, expanded, single }: { pane: Pane; rect: Rect; active: boolean; expanded: boolean; single: boolean } = $props();

  const tab = $derived(pane.active ? app.tabs[pane.active] : null);
  const info = $derived(pane.active ? store.rt(pane.active) : null);
  const target = $derived(drag.target?.kind === "pane" && drag.target.paneId === pane.id ? drag.target.zone : null);
  const insertAt = $derived(drag.target?.kind === "tabs" && drag.target.paneId === pane.id ? drag.target.index : -1);

  let address = $state("");
  let editingAddress = $state(false);
  $effect(() => {
    if (!editingAddress) address = tab?.url ?? "";
  });

  // Con muchas pestañas: la rueda desplaza la barra y la activa siempre queda a la vista.
  let strip: HTMLDivElement;
  $effect(() => {
    const id = pane.active;
    pane.tabs.length;
    rect.width;
    if (id) queueMicrotask(() => strip?.querySelector(`[data-tab="${id}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  });

  function focusPane() {
    model.activeWorkspace(app).activePane = pane.id;
  }

  function submitAddress(event: SubmitEvent) {
    event.preventDefault();
    if (tab) store.navigate(tab.id, address);
    (document.activeElement as HTMLElement)?.blur();
  }

  function finishRename(id: string, value: string | null) {
    if (ui.renaming !== id) return;
    ui.renaming = null;
    if (value !== null) app.tabs[id].customTitle = value.trim() || null;
    store.focusActiveView();
  }

</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<section
  class:active
  class:single
  style:left="{rect.x}px"
  style:top="{rect.y}px"
  style:width="{rect.width}px"
  style:height="{rect.height}px"
  onpointerdowncapture={focusPane}
>
  <div class="tabs" data-drop-tabs={pane.id} role="tablist" tabindex="-1" bind:this={strip} onwheel={(e) => (strip.scrollLeft += e.deltaY || e.deltaX)}>
    {#each pane.tabs as id, index (id)}
      {@const t = app.tabs[id]}
      {@const r = store.rt(id)}
      <div
        class="tab"
        class:current={pane.active === id}
        class:pinned={t.pinned}
        class:insert={insertAt === index}
        class:sleeping={!r.loaded || r.suspended}
        data-tab={id}
        role="tab"
        tabindex="0"
        aria-selected={pane.active === id}
        title={model.tabTitle(app, t)}
        onpointerdown={(e) => {
          if ((e.target as HTMLElement).closest("button, input")) return;
          if (e.button === 1) return e.preventDefault();
          if (e.button !== 0) return;
          store.activate(id);
          startDrag(e, { kind: "tab", id, label: model.tabTitle(app, t) });
        }}
        onauxclick={(e) => e.button === 1 && !t.pinned && store.closeTab(id)}
        oncontextmenu={(e) => { e.preventDefault(); tabMenu(id); }}
        ondblclick={() => (ui.renaming = id)}
        onkeydown={(e) => e.key === "Enter" && ui.renaming !== id && store.activate(id)}
      >
        {#if r.loading}<span class="spinner" aria-label="Cargando"></span>
        {:else if r.error}<span class="error"><Icon name="warning" /></span>
        {:else}<ProviderIcon providerId={t.providerId} favicon={t.favicon} />{/if}
        {#if ui.renaming === id}
          <input
            type="text"
            data-capture-keys
            value={model.tabTitle(app, t)}
            use:autofocus
            onblur={(e) => finishRename(id, e.currentTarget.value)}
            onkeydown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") finishRename(id, e.currentTarget.value);
              if (e.key === "Escape") finishRename(id, null);
            }}
          />
        {:else}
          <span class="title ellipsis">{model.tabTitle(app, t)}</span>
        {/if}
        {#if r.audio}<Icon name="audio" size={12} />{/if}
        {#if r.suspended}<Icon name="moon" size={11} />{/if}
        {#if t.pinned}<Icon name="pin" size={11} />
        {:else}
          <button class="x" title="Cerrar pestaña" onclick={() => store.closeTab(id)}><Icon name="close" size={11} /></button>
        {/if}
      </div>
    {/each}
    <button class="add" class:insert={insertAt === pane.tabs.length} title="Nueva pestaña" onclick={() => providerMenu(pane.id)}><Icon name="plus" /></button>
  </div>

  <div class="toolbar">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span class="grip" title="Arrastra para intercambiar paneles" onpointerdown={(e) => startDrag(e, { kind: "pane", id: pane.id, label: "Panel" })}><Icon name="grip" /></span>
    <button title="Atrás" disabled={!info?.canBack} onclick={() => tab && store.tabAction(tab.id, "back")}><Icon name="back" /></button>
    <button title="Adelante" disabled={!info?.canForward} onclick={() => tab && store.tabAction(tab.id, "forward")}><Icon name="forward" /></button>
    <button title={info?.loading ? "Detener" : "Recargar"} disabled={!tab} onclick={() => tab && store.tabAction(tab.id, info?.loading ? "stop" : "reload")}>
      <Icon name={info?.loading ? "close" : "reload"} />
    </button>
    <form onsubmit={submitAddress}>
      <input
        type="text"
        data-capture-keys
        spellcheck="false"
        aria-label="Dirección"
        disabled={!tab}
        bind:value={address}
        onfocus={(e) => { editingAddress = true; e.currentTarget.select(); }}
        onblur={() => (editingAddress = false)}
      />
    </form>
    {#if tab && tab.zoom !== 1}
      <button title="Restablecer zoom" onclick={() => store.tabAction(tab.id, "zoomReset")}>{Math.round(tab.zoom * 100)} %</button>
    {/if}
    <button title="Abrir en el navegador predeterminado" disabled={!tab} onclick={() => tab && store.openInBrowser(tab.id)}><Icon name="external" /></button>
    <button title="Dividir a la derecha" onclick={() => store.split(pane.id, "row")}><Icon name="splitRight" /></button>
    <button title="Dividir abajo" onclick={() => store.split(pane.id, "column")}><Icon name="splitDown" /></button>
    <button title={expanded ? "Restaurar distribución" : "Expandir panel"} disabled={single} onclick={() => model.toggleExpand(model.activeWorkspace(app), pane.id)}>
      <Icon name={expanded ? "restore" : "expand"} />
    </button>
    <button title="Más opciones" onclick={() => paneMenu(pane.id)}><Icon name="more" /></button>
    <button title="Cerrar panel" disabled={single} onclick={() => store.closePane(pane.id)}><Icon name="close" /></button>
  </div>

  <!-- Encima de este hueco se dibuja la vista web nativa. -->
  <div class="content" data-drop-pane={pane.id}>
    {#if !tab}
      <div class="empty">
        <p>Elige un servicio para empezar</p>
        <div class="choices">
          {#each store.providers() as p (p.id)}
            <button class="secondary" onclick={() => store.newTab(p.id, pane.id)}><ProviderIcon providerId={p.id} />{p.name}</button>
          {/each}
        </div>
      </div>
    {:else}
      <div class="placeholder">
        <ProviderIcon providerId={tab.providerId} favicon={tab.favicon} />
        <span class="ellipsis">{ui.waitingRemote[tab.id] ? "Conectando con tu PC…" : (info?.error ?? model.tabTitle(app, tab))}</span>
      </div>
    {/if}
    {#if target}<div class="dropzone {target}"></div>{/if}
  </div>
</section>

<style>
  section { position: absolute; display: flex; flex-direction: column; background: var(--bg-surface); border: 2px solid var(--border); border-top-width: 0; overflow: hidden; }
  /* Solo se marca el panel activo cuando hay más de uno, con una línea superior. */
  /* 34 + 32 = PANE_HEADER */
  .tabs { display: flex; align-items: flex-end; gap: 2px; height: 34px; flex: none; padding: 0 var(--space-1); overflow-x: auto; overflow-y: hidden; background: var(--bg-app); border-top: 2px solid var(--border); }
  .tabs::-webkit-scrollbar { height: 0; }
  section.active:not(.single) .tabs { border-top-color: var(--accent); }
  .tab { display: flex; align-items: center; gap: 6px; height: 28px; flex: 0 1 190px; min-width: 92px; padding: 0 var(--space-1) 0 var(--space-2); border-radius: var(--radius) var(--radius) 0 0; color: var(--text-dim); cursor: default; }
  .tab.pinned { flex-basis: 120px; min-width: 64px; }
  .tab:hover { background: var(--bg-raised); }
  .tab.current { background: var(--bg-surface); color: var(--text); }
  .tab.sleeping .title { opacity: 0.65; }
  .tab.insert, .add.insert { box-shadow: -2px 0 0 var(--accent); }
  .title { flex: 1; }
  .tab input { flex: 1; min-width: 0; padding: 0 var(--space-1); }
  .x { padding: 2px; }
  .add { align-self: center; flex: none; }
  .error { color: var(--danger); }
  .spinner { flex: none; width: 12px; height: 12px; border: 2px solid var(--text-faint); border-top-color: var(--accent); border-radius: 50%; animation: spin 0.8s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }
  .toolbar { display: flex; align-items: center; gap: 1px; height: 32px; flex: none; padding: 0 var(--space-1); overflow: hidden; }
  .toolbar button { flex: none; padding: 5px; }
  .grip { flex: none; cursor: grab; color: var(--text-faint); padding: 4px 2px; }
  form { flex: 1; min-width: 40px; margin: 0 var(--space-1); }
  form input { width: 100%; height: 24px; font-size: var(--size-s); color: var(--text-dim); }
  .content { position: relative; flex: 1; min-height: 0; display: grid; place-items: center; overflow: auto; }
  .empty { text-align: center; padding: var(--space-3); color: var(--text-dim); }
  .choices { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-2); max-width: 420px; }
  .choices button { display: flex; align-items: center; gap: var(--space-2); padding: var(--space-2) var(--space-3); color: var(--text); }
  .placeholder { display: flex; align-items: center; gap: var(--space-2); max-width: 80%; color: var(--text-faint); }
  .dropzone { position: absolute; inset: 0; background: color-mix(in srgb, var(--accent) 28%, transparent); border: 2px dashed var(--accent); pointer-events: none; }
  .dropzone.left { right: 50%; }
  .dropzone.right { left: 50%; }
  .dropzone.top { bottom: 50%; }
  .dropzone.bottom { top: 50%; }
</style>
