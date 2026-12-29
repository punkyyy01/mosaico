<script lang="ts">
  import * as model from "../core/model";
  import { originOf } from "../core/providers";
  import type { Rect } from "../core/layout";
  import type { Pane } from "../core/types";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, startDrag } from "./drag.svelte";
  import { autofocus } from "./focus";
  import Home from "./Home.svelte";
  import Icon from "./Icon.svelte";
  import { paneMenu, providerMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";
  import RenameField from "./RenameField.svelte";
  import TabItem from "./TabItem.svelte";
  import Toast from "./Toast.svelte";

  let { pane, rect, active, expanded, single }: { pane: Pane; rect: Rect; active: boolean; expanded: boolean; single: boolean } = $props();

  const tab = $derived(pane.active ? app.tabs[pane.active] : null);
  const info = $derived(pane.active ? store.rt(pane.active) : null);
  const target = $derived(drag.target?.kind === "pane" && drag.target.paneId === pane.id ? drag.target.zone : null);
  const insertAt = $derived(drag.target?.kind === "tabs" && drag.target.paneId === pane.id ? drag.target.index : -1);
  const horizontal = $derived(app.settings.tabLayout === "horizontal");
  const listVisible = $derived(app.sidebar.visible && !app.sidebar.compact && !horizontal);
  const origin = $derived(tab ? originOf(tab.url, store.provider(tab.providerId).url) : null);
  const editing = $derived(ui.addressPane === pane.id && !!tab);
  const toastHere = $derived(active && (!app.sidebar.visible || app.sidebar.compact));

  const DROP_LABEL = { left: "Panel a la izquierda", right: "Panel a la derecha", top: "Panel arriba", bottom: "Panel abajo", center: "Mover a este panel" };

  // Con muchas pestañas horizontales: la activa siempre queda a la vista.
  let strip = $state<HTMLDivElement>();
  $effect(() => {
    const id = pane.active;
    pane.tabs.length;
    rect.width;
    strip;
    if (id) queueMicrotask(() => strip?.querySelector(`[data-tab="${id}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  });

  let address = $state("");
  $effect(() => {
    if (!editing) address = tab?.url ?? "";
  });

  function focusPane() {
    model.activeWorkspace(app).activePane = pane.id;
  }

  function closeAddress() {
    if (ui.addressPane !== pane.id) return;
    ui.addressPane = null;
    store.focusActiveView();
  }

  function submitAddress(event: SubmitEvent) {
    event.preventDefault();
    if (tab && address !== tab.url) store.navigate(tab.id, address);
    closeAddress();
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<section
  class:current={active && !single}
  style:left="{rect.x}px"
  style:top="{rect.y}px"
  style:width="{rect.width}px"
  style:height="{rect.height}px"
  onpointerdowncapture={focusPane}
>
  {#if !ui.focusMode}
    <header>
      {#if editing && tab}
        <form onsubmit={submitAddress}>
          <input
            type="text"
            data-capture-keys
            spellcheck="false"
            aria-label="Dirección"
            bind:value={address}
            use:autofocus
            onkeydown={(e) => e.key === "Escape" && (e.stopPropagation(), closeAddress())}
          />
        </form>
        <button class="icon" title="Copiar enlace" aria-label="Copiar enlace" onclick={() => store.copyLink(tab.id)}><Icon name="copy" size={15} /></button>
        <button class="icon" title="Abrir en el navegador" aria-label="Abrir en el navegador" onclick={() => store.openInBrowser(tab.id)}><Icon name="external" size={15} /></button>
        <button class="icon" title="Cerrar (Esc)" aria-label="Cerrar la dirección" onclick={closeAddress}><Icon name="close" size={15} /></button>
      {:else}
        {#if horizontal}
          <div class="tabstrip" data-drop-tabs={pane.id} data-axis="x" role="tablist" tabindex="-1" bind:this={strip} onwheel={(e) => strip && (strip.scrollLeft += e.deltaY || e.deltaX)}>
            {#each pane.tabs as id, index (id)}
              <TabItem {id} variant="strip" current={pane.active === id} insert={insertAt === index} />
            {/each}
          </div>
          <button class="icon" class:insert={insertAt === pane.tabs.length} title="Nueva pestaña" aria-label="Nueva pestaña" onclick={() => providerMenu(pane.id)}><Icon name="plus" size={15} /></button>
        {:else if tab}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            class="title"
            title="{model.tabTitle(app, tab)}{single ? '' : ' — arrastra para intercambiar paneles'}"
            onpointerdown={(e) => !(e.target as HTMLElement).closest("input") && !single && startDrag(e, { kind: "pane", id: pane.id, label: model.tabTitle(app, tab) })}
            ondblclick={() => (ui.renaming = tab.id)}
          >
            <ProviderIcon providerId={tab.providerId} favicon={tab.favicon} size={15} />
            {#if ui.renaming === tab.id && !listVisible}
              <RenameField id={tab.id} />
            {:else}
              <span class="ellipsis">{model.tabTitle(app, tab)}</span>
            {/if}
          </div>
        {/if}

        {#if tab && origin}
          <button class="origin" class:foreign={origin.foreign || !origin.secure} title="{origin.secure ? 'Conexión segura' : 'Conexión sin cifrar'} · {tab.url}" aria-label="Dirección: {origin.host}" onclick={() => (ui.addressPane = pane.id)}>
            <Icon name={origin.secure ? "lock" : "warning"} size={11} /><span class="ellipsis">{origin.host}</span>
          </button>
        {/if}
        {#if !horizontal}<span class="grow"></span>{/if}

        {#if toastHere}<Toast inline />{/if}

        {#if tab}
          {#if tab.zoom !== 1}
            <button class="zoom" title="Restablecer zoom" onclick={() => store.tabAction(tab.id, "zoomReset")}>{Math.round(tab.zoom * 100)} %</button>
          {/if}
          <div class="nav" class:busy={info?.loading}>
            <button class="icon" title="Atrás" aria-label="Atrás" disabled={!info?.canBack} onclick={() => store.tabAction(tab.id, "back")}><Icon name="back" size={15} /></button>
            <button class="icon" title="Adelante" aria-label="Adelante" disabled={!info?.canForward} onclick={() => store.tabAction(tab.id, "forward")}><Icon name="forward" size={15} /></button>
            <button class="icon" title={info?.loading ? "Detener" : "Recargar"} aria-label={info?.loading ? "Detener" : "Recargar"} onclick={() => store.tabAction(tab.id, info?.loading ? "stop" : "reload")}>
              <Icon name={info?.loading ? "close" : "reload"} size={14} />
            </button>
          </div>
        {/if}
        {#if !single}
          <button class="icon" title={expanded ? "Restaurar distribución" : "Expandir panel"} aria-label={expanded ? "Restaurar distribución" : "Expandir panel"} onclick={() => model.toggleExpand(model.activeWorkspace(app), pane.id)}>
            <Icon name={expanded ? "restore" : "expand"} size={14} />
          </button>
        {/if}
        <button class="icon" title="Opciones del panel" aria-label="Opciones del panel" onclick={() => paneMenu(pane.id)}><Icon name="more" size={15} /></button>
        {#if !single}
          <button class="icon" title="Cerrar panel (conserva las pestañas)" aria-label="Cerrar panel" onclick={() => store.closePane(pane.id)}><Icon name="close" size={15} /></button>
        {/if}
      {/if}
    </header>
  {/if}

  <!-- Encima de este hueco se dibuja la vista web nativa. -->
  <div class="content" data-drop-pane={pane.id}>
    {#if !tab}
      <Home paneId={pane.id} />
    {:else if ui.shots[tab.id]}
      <img class="shot" src={ui.shots[tab.id]} alt="" draggable="false" />
    {:else}
      <div class="placeholder">
        {#if info?.error}
          <Icon name="warning" size={22} />
          <p>{info.error}</p>
          <button class="secondary" onclick={() => store.tabAction(tab.id, "reload")}>Reintentar</button>
        {:else}
          <ProviderIcon providerId={tab.providerId} favicon={tab.favicon} size={28} />
          <p class="ellipsis">{ui.waitingRemote[tab.id] ? "Conectando con tu PC…" : model.tabTitle(app, tab)}</p>
        {/if}
      </div>
    {/if}
    {#if target}
      <div class="dropzone {target}"><span>{DROP_LABEL[target]}</span></div>
    {/if}
  </div>
</section>

<style>
  section { position: absolute; display: flex; flex-direction: column; background: var(--bg-surface); overflow: hidden; }
  header { container: head / inline-size; display: flex; align-items: center; gap: var(--space-1); flex: none; height: var(--header); padding: 0 var(--space-2); border-bottom: var(--line) solid var(--border); }
  /* Panel activo: una línea de acento, solo cuando hay varios. */
  section.current header { box-shadow: inset 0 2px 0 var(--accent); }
  .title { display: flex; align-items: center; gap: var(--space-2); flex: 0 1 auto; min-width: 0; height: var(--control); padding: 0 var(--space-1); font-weight: var(--weight-medium); }
  section:not(.current) .title { color: var(--text-dim); }
  .grow { flex: 1; }
  .tabstrip { display: flex; align-items: center; gap: 2px; flex: 1; min-width: 96px; overflow-x: auto; overflow-y: hidden; }
  .tabstrip::-webkit-scrollbar { height: 0; }
  .icon.insert { box-shadow: -2px 0 0 var(--accent); }
  .origin { flex: 0 4 auto; min-width: 24px; max-width: 190px; height: 22px; gap: var(--space-1); padding: 0 var(--space-2); font-size: var(--text-xs); color: var(--text-faint); }
  .origin:hover { color: var(--text-dim); }
  .origin.foreign { color: var(--accent); background: var(--accent-soft); flex-shrink: 1; }
  .zoom { flex: none; height: 22px; font-size: var(--text-xs); color: var(--text-dim); }
  /* La navegación aparece al acercarse a la cabecera para no competir con el título. */
  .nav { display: flex; flex: none; opacity: 0; transition: opacity var(--medium) var(--ease); }
  header:hover .nav, .nav:focus-within, .nav.busy { opacity: 1; }
  form { flex: 1; min-width: 0; }
  form input { width: 100%; height: var(--control); font-family: var(--font-mono); font-size: var(--text-s); }
  .content { position: relative; flex: 1; min-height: 0; overflow: hidden; container: pane / size; }
  .shot { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top left; }
  .placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-3); height: 100%; padding: var(--space-5); color: var(--text-faint); text-align: center; }
  .placeholder p { max-width: 100%; }
  /* Paneles estrechos: se van retirando controles; todos siguen en el menú del panel. */
  @container head (max-width: 560px) { .tabstrip ~ .origin:not(.foreign), .tabstrip ~ .nav, .tabstrip ~ .zoom { display: none; } }
  @container head (max-width: 380px) { .nav, .origin:not(.foreign), .zoom { display: none; } }
  @container head (max-width: 250px) { .origin, header > .icon[aria-label="Cerrar panel"], header > .icon[aria-label="Expandir panel"] { display: none; } }
  .dropzone { position: absolute; inset: var(--space-2); display: grid; place-items: center; background: var(--accent-soft); border: var(--line) solid var(--accent); border-radius: var(--radius-l); pointer-events: none; transition: inset var(--medium) var(--ease); }
  .dropzone span { padding: var(--space-1) var(--space-3); border-radius: var(--radius); background: var(--bg-overlay); font-size: var(--text-s); }
  .dropzone.left { right: 50%; }
  .dropzone.right { left: 50%; }
  .dropzone.top { bottom: 50%; }
  .dropzone.bottom { top: 50%; }
</style>
