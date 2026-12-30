<script lang="ts">
  import * as model from "../core/model";
  import { originOf } from "../core/providers";
  import type { Rect } from "../core/layout";
  import type { MainTab, Pane } from "../core/types";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { drag, markOf, startDrag } from "./drag.svelte";
  import EmptyPane from "./EmptyPane.svelte";
  import { autofocus } from "./focus";
  import Icon from "./Icon.svelte";
  import { conversationMenu, paneMenu, providerMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";
  import RenameField from "./RenameField.svelte";
  import TabItem from "./TabItem.svelte";

  let { main, pane, rect, active, expanded, single }: { main: MainTab; pane: Pane; rect: Rect; active: boolean; expanded: boolean; single: boolean } = $props();

  const tab = $derived(pane.active ? app.conversations[pane.active] : null);
  const info = $derived(pane.active ? store.rt(pane.active) : null);
  // Las pestañas internas solo aparecen cuando hay más de una: sin barra redundante.
  const stacked = $derived(pane.tabs.length > 1);
  const marked = $derived(drag.target?.mark?.id === pane.id);
  const listVisible = $derived(app.sidebar.visible && !app.sidebar.compact && !ui.narrow && app.settings.tabLayout === "vertical");
  const origin = $derived(tab ? originOf(tab.url, store.provider(tab.providerId).url) : null);
  const editing = $derived(ui.addressPane === pane.id && !!tab);
  const source = $derived(
    tab ? { providerId: tab.providerId, favicon: tab.favicon, label: model.title(app, tab) } : { label: "Panel" },
  );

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
  class:focusmode={ui.focusMode}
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
        <button class="icon" title="Copiar enlace" aria-label="Copiar enlace" onclick={() => store.copyLink(tab.id)}><Icon name="copy" size={14} /></button>
        <button class="icon" title="Abrir en el navegador" aria-label="Abrir en el navegador" onclick={() => store.openInBrowser(tab.id)}><Icon name="external" size={14} /></button>
        <button class="icon" title="Cerrar (Esc)" aria-label="Cerrar la dirección" onclick={closeAddress}><Icon name="close" size={14} /></button>
      {:else}
        {#if stacked}
          {#if !single}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <span class="grip" title="Arrastra para mover el panel entero" onpointerdown={(e) => startDrag(e, { kind: "pane", id: pane.id, label: `Panel (${pane.tabs.length} pestañas)` })}><Icon name="grip" size={13} /></span>
          {/if}
          <div class="tabstrip" data-drop-tabs={pane.id} data-scroll="x" role="tablist" tabindex="-1" bind:this={strip} onwheel={(e) => strip && (strip.scrollLeft += e.deltaY || e.deltaX)}>
            {#each pane.tabs as id (id)}
              <TabItem conversation={id} variant="strip" current={pane.active === id} />
            {/each}
          </div>
        {:else if tab}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <div
            class="title"
            class:drop-x={true}
            class:drop-before={markOf(tab.id) === "before"}
            class:drop-after={markOf(tab.id) === "after"}
            data-drop-tabs={pane.id}
            title="{model.title(app, tab)}{single ? '' : ' — arrastra para mover el panel'}"
            onauxclick={(e) => e.button === 1 && !(main.pinned && single) && store.closeTab(tab.id)}
            onpointerdown={(e) => !(e.target as HTMLElement).closest("input") && startDrag(e, single ? { kind: "conversation", id: tab.id, ...source } : { kind: "pane", id: pane.id, ...source })}
            oncontextmenu={(e) => { e.preventDefault(); conversationMenu(tab.id); }}
            ondblclick={() => (ui.renaming = tab.id)}
          >
            <ProviderIcon providerId={tab.providerId} favicon={tab.favicon} size={14} />
            {#if ui.renaming === tab.id && !listVisible}
              <RenameField id={tab.id} />
            {:else}
              <span class="ellipsis">{model.title(app, tab)}</span>
            {/if}
          </div>
          {#if !(main.pinned && single)}
            <button class="icon x quiet" title="Cerrar conversación" aria-label="Cerrar conversación" onclick={() => store.closeTab(tab.id)}><Icon name="close" size={13} /></button>
          {/if}
        {:else}
          <!-- Un panel vacío también se puede mover y quitar. -->
          <span class="title empty">Panel vacío</span>
        {/if}
        {#if tab}
          <button class="icon plus" title="Nueva pestaña en este panel" aria-label="Nueva pestaña en este panel" onclick={() => providerMenu(pane.id)}><Icon name="plus" size={14} /></button>
        {/if}

        <span class="grow"></span>

        {#if tab}
          {#if tab.zoom !== 1}
            <button class="zoom" title="Restablecer zoom" onclick={() => store.tabAction(tab.id, "zoomReset")}>{Math.round(tab.zoom * 100)} %</button>
          {/if}
          {#if origin}
            <button class="origin" class:foreign={origin.foreign || !origin.secure} title="{origin.secure ? 'Conexión segura' : 'Conexión sin cifrar'} · {tab.url}" aria-label="Dirección: {origin.host}" onclick={() => (ui.addressPane = pane.id)}>
              <Icon name={origin.secure ? "lock" : "warning"} size={11} /><span class="ellipsis">{origin.host}</span>
            </button>
          {/if}
          <div class="nav" class:busy={info?.loading}>
            <button class="icon" title="Atrás" aria-label="Atrás" disabled={!info?.canBack} onclick={() => store.tabAction(tab.id, "back")}><Icon name="back" size={14} /></button>
            <button class="icon" title="Adelante" aria-label="Adelante" disabled={!info?.canForward} onclick={() => store.tabAction(tab.id, "forward")}><Icon name="forward" size={14} /></button>
            <button class="icon" title={info?.loading ? "Detener" : "Recargar"} aria-label={info?.loading ? "Detener" : "Recargar"} onclick={() => store.tabAction(tab.id, info?.loading ? "stop" : "reload")}>
              <Icon name={info?.loading ? "close" : "reload"} size={13} />
            </button>
          </div>
        {/if}
        {#if !single}
          <button class="icon quiet expand" title={expanded ? "Restaurar distribución" : "Expandir panel"} aria-label={expanded ? "Restaurar distribución" : "Expandir panel"} onclick={() => model.toggleExpand(main, pane.id)}>
            <Icon name={expanded ? "restore" : "expand"} size={13} />
          </button>
        {/if}
        <button class="icon" title="Opciones del panel" aria-label="Opciones del panel" onclick={() => paneMenu(pane.id)}><Icon name="more" size={14} /></button>
        {#if !single}
          <button class="icon quiet join" title="Cerrar panel (las conversaciones pasan al de al lado)" aria-label="Cerrar panel" onclick={() => store.closePane(pane.id)}><Icon name={tab ? "merge" : "close"} size={14} /></button>
        {/if}
      {/if}
    </header>
  {/if}

  <!-- Encima de este hueco se dibuja la vista web nativa. -->
  <div class="content" data-drop-pane={pane.id}>
    {#if !tab}
      <EmptyPane paneId={pane.id} />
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
  /* El borde deja ver el panel activo: la vista web se coloca por dentro (PANE_BORDER). */
  section { position: absolute; display: flex; flex-direction: column; background: var(--bg-surface); overflow: hidden; border: 1px solid var(--border); border-radius: var(--radius) var(--radius) 2px 2px; transition: border-color var(--medium) var(--ease); }
  section.current { border-color: var(--accent-line); }
  section.focusmode { border-radius: 2px; }
  header { container: head / inline-size; position: relative; display: flex; align-items: center; gap: 2px; flex: none; height: 33px; padding: 0 var(--space-1); }
  section.current header { background: color-mix(in srgb, var(--accent) 7%, var(--bg-surface)); }
  .title { position: relative; display: flex; align-items: center; gap: var(--space-2); flex: 0 1 auto; min-width: 0; height: 26px; padding: 0 var(--space-1) 0 var(--space-2); font-size: var(--text-s); font-weight: var(--weight-medium); white-space: nowrap; }
  section:not(.current) .title { color: var(--text-dim); }
  .title.empty { color: var(--text-faint); font-weight: var(--weight); }
  .grow { flex: 1; min-width: var(--space-2); align-self: stretch; }
  header .icon { width: 24px; height: 24px; }
  .x:hover:not(:disabled) { background: var(--danger-soft); color: var(--danger); }
  /* El botón + sigue a la última pestaña; la tira se encoge y desplaza si no caben. */
  .tabstrip { display: flex; align-items: center; gap: 2px; flex: 0 1 auto; min-width: 60px; height: 100%; overflow-x: auto; overflow-y: hidden; }
  .tabstrip::-webkit-scrollbar { height: 0; }
  .origin { flex: 0 4 auto; min-width: 22px; max-width: 180px; height: 22px; gap: var(--space-1); padding: 0 var(--space-2); font-size: var(--text-xs); color: var(--text-faint); }
  .origin:hover { color: var(--text-dim); }
  .origin.foreign { color: var(--accent-fg); background: var(--accent-soft); flex-shrink: 1; }
  .zoom { flex: none; height: 22px; font-size: var(--text-xs); color: var(--text-dim); }
  /* La navegación y las acciones del panel aparecen al acercarse o con el foco. */
  .nav { display: flex; flex: none; opacity: 0; transition: opacity var(--medium) var(--ease); }
  .quiet { opacity: 0; }
  section.current .nav { opacity: 0.55; }
  header:hover .nav, .nav:focus-within, .nav.busy { opacity: 1; }
  header:hover .quiet, .quiet:focus-visible { opacity: 1; }
  form { flex: 1; min-width: 0; }
  form input { width: 100%; height: 26px; font-family: var(--font-mono); font-size: var(--text-s); }
  .content { position: relative; flex: 1; min-height: 0; overflow: hidden; container: pane / size; }
  .shot { display: block; width: 100%; height: 100%; object-fit: cover; object-position: top left; }
  .placeholder { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-3); height: 100%; padding: var(--space-5); color: var(--text-faint); text-align: center; }
  .placeholder p { max-width: 100%; }
  /* Paneles estrechos: se van retirando controles; todos siguen en el menú del panel. */
  /* El dominio se identifica mientras quepa: antes se retira la navegación. */
  @container head (max-width: 560px) { .tabstrip ~ .nav { display: none; } .tabstrip ~ .origin:not(.foreign) span { display: none; } }
  @container head (max-width: 460px) { .nav, .expand, .tabstrip ~ .zoom { display: none; } }
  @container head (max-width: 380px) { .origin:not(.foreign) span, .zoom { display: none; } }
  @container head (max-width: 250px) { .origin, .join { display: none; } }
  header.marked { background: var(--accent-soft) !important; box-shadow: inset 0 0 0 var(--line) var(--accent); }
  .grip { display: grid; place-items: center; flex: none; width: 14px; height: 24px; color: var(--text-faint); cursor: grab; }
</style>
