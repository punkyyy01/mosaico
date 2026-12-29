<script lang="ts">
  import * as model from "../core/model";
  import { originOf } from "../core/providers";
  import type { Rect } from "../core/layout";
  import type { MainTab, Pane } from "../core/types";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, startDrag } from "./drag.svelte";
  import { autofocus } from "./focus";
  import Home from "./Home.svelte";
  import Icon from "./Icon.svelte";
  import { conversationMenu, paneMenu, providerMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";
  import RenameField from "./RenameField.svelte";
  import TabItem from "./TabItem.svelte";
  import Toast from "./Toast.svelte";

  let { main, pane, rect, active, expanded, single }: { main: MainTab; pane: Pane; rect: Rect; active: boolean; expanded: boolean; single: boolean } = $props();

  const tab = $derived(pane.active ? app.conversations[pane.active] : null);
  const info = $derived(pane.active ? store.rt(pane.active) : null);
  // Las pestañas internas solo aparecen cuando hay más de una: sin barra redundante.
  const stacked = $derived(pane.tabs.length > 1);
  const marked = $derived(drag.target?.mark?.id === pane.id);
  const listVisible = $derived(app.sidebar.visible && !app.sidebar.compact && app.settings.tabLayout === "vertical");
  const origin = $derived(tab ? originOf(tab.url, store.provider(tab.providerId).url) : null);
  const editing = $derived(ui.addressPane === pane.id && !!tab);
  const toastHere = $derived(active && (!app.sidebar.visible || app.sidebar.compact));

  // Con muchas pestañas internas: la activa siempre queda a la vista.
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
    model.focusPane(app, pane.id);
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
  data-pane={pane.id}
  class:current={active && !single}
  style:left="{rect.x}px"
  style:top="{rect.y}px"
  style:width="{rect.width}px"
  style:height="{rect.height}px"
  onpointerdowncapture={focusPane}
>
  {#if !ui.focusMode}
    <header data-drop-head={pane.id} class:marked>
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
        {#if stacked}
          {#if !single}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <span class="grip" title="Arrastra para mover el panel entero" onpointerdown={(e) => startDrag(e, { kind: "pane", id: pane.id, label: `Panel (${pane.tabs.length} pestañas)` })}><Icon name="grip" size={13} /></span>
          {/if}
          <div class="tabstrip" data-drop-tabs={pane.id} role="tablist" tabindex="-1" bind:this={strip} onwheel={(e) => strip && (strip.scrollLeft += e.deltaY || e.deltaX)}>
            {#each pane.tabs as id (id)}
              <TabItem conversation={id} variant="strip" current={pane.active === id} />
            {/each}
          </div>
        {:else if tab}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            class="title"
            data-drop-tabs={pane.id}
            title="{model.title(app, tab)}{single ? '' : ' — arrastra para mover el panel'}"
            onauxclick={(e) => e.button === 1 && !(main.pinned && single) && store.closeTab(tab.id)}
            onpointerdown={(e) => !(e.target as HTMLElement).closest("input") && startDrag(e, single ? { kind: "conversation", id: tab.id, label: model.title(app, tab) } : { kind: "pane", id: pane.id, label: model.title(app, tab) })}
            oncontextmenu={(e) => { e.preventDefault(); conversationMenu(tab.id); }}
            ondblclick={() => (ui.renaming = tab.id)}
          >
            <ProviderIcon providerId={tab.providerId} favicon={tab.favicon} size={15} />
            {#if ui.renaming === tab.id && !listVisible}
              <RenameField id={tab.id} />
            {:else}
              <span class="ellipsis">{model.title(app, tab)}</span>
            {/if}
          </div>
          {#if !(main.pinned && single)}
            <button class="icon x" title="Cerrar conversación" aria-label="Cerrar conversación" onclick={() => store.closeTab(tab.id)}><Icon name="close" size={13} /></button>
          {/if}
        {/if}
        {#if tab}
          <button class="icon" title="Nueva pestaña en este panel" aria-label="Nueva pestaña en este panel" onclick={() => providerMenu(pane.id)}><Icon name="plus" size={15} /></button>
        {/if}

        {#if tab && origin}
          <button class="origin" class:foreign={origin.foreign || !origin.secure} title="{origin.secure ? 'Conexión segura' : 'Conexión sin cifrar'} · {tab.url}" aria-label="Dirección: {origin.host}" onclick={() => (ui.addressPane = pane.id)}>
            <Icon name={origin.secure ? "lock" : "warning"} size={11} /><span class="ellipsis">{origin.host}</span>
          </button>
        {/if}
        {#if !stacked}<span class="grow"></span>{/if}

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
          <button class="icon" title={expanded ? "Restaurar distribución" : "Expandir panel"} aria-label={expanded ? "Restaurar distribución" : "Expandir panel"} onclick={() => model.toggleExpand(main, pane.id)}>
            <Icon name={expanded ? "restore" : "expand"} size={14} />
          </button>
        {/if}
        <button class="icon" title="Opciones del panel" aria-label="Opciones del panel" onclick={() => paneMenu(pane.id)}><Icon name="more" size={15} /></button>
        {#if !single}
          <button class="icon" title="Cerrar panel (las conversaciones pasan al de al lado)" aria-label="Cerrar panel" onclick={() => store.closePane(pane.id)}><Icon name="merge" size={15} /></button>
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
          <p class="ellipsis">{ui.waitingRemote[tab.id] ? "Conectando con tu PC…" : model.title(app, tab)}</p>
        {/if}
      </div>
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
  .icon.x { width: 22px; height: 22px; color: var(--text-faint); }
  .icon.x:hover:not(:disabled) { background: var(--danger-soft); color: var(--danger); }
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
  /* Con pestañas, el sitio es para ellas: la navegación sigue en el menú del panel. */
  @container head (max-width: 800px) { .tabstrip ~ .nav { display: none; } }
  @container head (max-width: 560px) { .tabstrip ~ .origin:not(.foreign), .tabstrip ~ .zoom { display: none; } }
  @container head (max-width: 380px) { .nav, .origin:not(.foreign), .zoom { display: none; } }
  @container head (max-width: 250px) { .origin, header > .icon[aria-label="Cerrar panel"], header > .icon[aria-label="Expandir panel"] { display: none; } }
  header.marked { background: var(--accent-soft); box-shadow: inset 0 0 0 var(--line) var(--accent); }
  .grip { display: grid; place-items: center; flex: none; width: 14px; height: var(--control); color: var(--text-faint); cursor: grab; }
</style>
