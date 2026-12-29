<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { ACTIONS, comboFromEvent } from "../core/shortcuts";
  import * as bridge from "../platform/bridge";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Dialogs from "./Dialogs.svelte";
  import { drag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import Search from "./Search.svelte";
  import Settings from "./Settings.svelte";
  import Sidebar from "./Sidebar.svelte";
  import Workbench from "./Workbench.svelte";

  onMount(() => {
    const unlisten = [
      bridge.onViewEvent(store.handleViewEvent),
      bridge.onRemoteState(store.applyRemote),
      bridge.onCloseRequested(async () => {
        await store.saveNow();
        await bridge.windowAction(app.settings.closeAction);
      }),
      bridge.onDiagnostics((processes) => (ui.processes = processes)),
    ];
    Promise.all(unlisten).then(store.load);
    // Solo comprueba marcas de tiempo; no toca las páginas si no toca suspender.
    const idle = setInterval(store.suspendIdle, 60_000);
    return () => {
      clearInterval(idle);
      unlisten.forEach((u) => u.then((f) => f()));
    };
  });

  // Guardado diferido ante cualquier cambio persistente.
  $effect(() => {
    if (!ui.ready) return;
    JSON.stringify(app);
    store.scheduleSave();
  });

  $effect(() => {
    const views = store.visibleViews();
    untrack(() => store.syncViews(views));
  });

  $effect(() => {
    if (!ui.ready) return;
    const combos = ACTIONS.map((a) => app.settings.shortcuts[a.id]).filter(Boolean);
    bridge.setShortcuts(combos).catch((e) => store.toast(String(e)));
  });

  $effect(() => {
    if (!ui.ready) return;
    const { downloadMode, downloadDir, externalLinks } = app.settings;
    bridge
      .setBrowserPrefs({
        downloadDir: downloadMode === "folder" ? downloadDir : null,
        askDownload: downloadMode === "ask",
        externalLinksInBrowser: externalLinks === "browser",
      })
      .catch((e) => store.toast(String(e)));
  });

  $effect(() => {
    if (!ui.focusRequest) return;
    untrack(async () => {
      await tick();
      const id = store.activeTabId();
      if (id && !store.overlayOpen() && !ui.renaming) store.tabAction(id, "focus");
    });
  });

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && (ui.overlay || ui.dialog)) {
      ui.dialog = null;
      ui.overlay = null;
      store.focusActiveView();
      return;
    }
    // Recargar la interfaz propia no tiene sentido: actúa sobre la pestaña activa.
    if (event.key === "F5" || (event.ctrlKey && event.key.toLowerCase() === "r")) {
      event.preventDefault();
      const id = store.activeTabId();
      if (id) store.tabAction(id, "reload");
      return;
    }
    if (event.target instanceof Element && event.target.closest("[data-capture-keys]")) return;
    const combo = comboFromEvent(event);
    const action = combo ? store.actionFor(combo) : null;
    if (action) {
      event.preventDefault();
      if (!event.repeat) store.runAction(action);
    }
  }

  function resizeSidebar(event: PointerEvent) {
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    ui.dragging = true;
    const move = (e: PointerEvent) => (app.sidebar.width = Math.min(420, Math.max(180, e.clientX)));
    const end = () => {
      ui.dragging = false;
      target.removeEventListener("pointermove", move);
      target.removeEventListener("lostpointercapture", end);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("lostpointercapture", end);
  }

  const onContextMenu = (e: MouseEvent) => {
    if (!(e.target instanceof Element && e.target.matches("input"))) e.preventDefault();
  };
  const onResize = () => (ui.dpr = window.devicePixelRatio);
</script>

<svelte:window onkeydown={onKeydown} oncontextmenu={onContextMenu} onresize={onResize} />

{#if ui.ready}
  <div class="shell">
    {#if app.sidebar.visible}
      <Sidebar />
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="resizer" onpointerdown={resizeSidebar}></div>
    {:else}
      <nav>
        <button title="Mostrar barra lateral" onclick={() => (app.sidebar.visible = true)}><Icon name="sidebar" /></button>
        <button title="Nueva conversación" onclick={() => store.newTab()}><Icon name="plus" /></button>
        <button title="Buscar" onclick={() => store.runAction("search")}><Icon name="search" /></button>
        <button class="bottom" title="Configuración" onclick={() => store.runAction("settings")}><Icon name="settings" /></button>
      </nav>
    {/if}
    <main>
      <Workbench />
      <footer>
        <span class="ellipsis">{ui.toast}</span>
        <span class="version">0.1.0-alpha.1</span>
      </footer>
    </main>
  </div>
  {#if ui.overlay === "settings"}<Settings />{/if}
  {#if ui.overlay === "search"}<Search />{/if}
  <Dialogs />
  {#if drag.source}
    <div class="ghost ellipsis" style:left="{drag.x + 12}px" style:top="{drag.y + 8}px">{drag.source.label}</div>
  {/if}
{/if}

<style>
  .shell { display: flex; height: 100%; }
  .resizer { width: 4px; flex: none; cursor: col-resize; background: var(--bg-sidebar); }
  .resizer:hover { background: var(--accent); }
  nav { display: flex; flex-direction: column; gap: var(--space-1); flex: none; padding: var(--space-1); background: var(--bg-sidebar); }
  nav .bottom { margin-top: auto; }
  main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  footer { display: flex; justify-content: space-between; gap: var(--space-3); height: 22px; padding: 2px var(--space-2); font-size: var(--size-s); color: var(--text-dim); }
  .version { flex: none; color: var(--text-faint); }
  .ghost { position: fixed; z-index: 30; max-width: 220px; padding: var(--space-1) var(--space-2); background: var(--bg-raised); border: 1px solid var(--accent); border-radius: var(--radius); pointer-events: none; }
</style>
