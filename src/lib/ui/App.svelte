<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { SIDEBAR } from "../core/model";
  import { ACTIONS, comboFromEvent } from "../core/shortcuts";
  import * as bridge from "../platform/bridge";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Dialogs from "./Dialogs.svelte";
  import { drag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import MainStrip from "./MainStrip.svelte";
  import Search from "./Search.svelte";
  import Settings from "./Settings.svelte";
  import Sidebar from "./Sidebar.svelte";
  import Toast from "./Toast.svelte";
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

  // Diálogos y arrastres necesitan dibujarse donde están las páginas.
  $effect(() => {
    const needed = store.overlayOpen();
    untrack(() => (needed ? store.cover() : store.uncover()));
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
      if (id && !store.overlayOpen() && !ui.renaming && !ui.addressPane) store.tabAction(id, "focus");
    });
  });

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && (ui.overlay || ui.dialog)) {
      store.closeOverlay();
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
    const move = (e: PointerEvent) => {
      // Arrastrar mucho hacia la izquierda pasa al modo compacto.
      app.sidebar.compact = e.clientX < SIDEBAR.min - 60;
      if (!app.sidebar.compact) app.sidebar.width = Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, e.clientX));
    };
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
  const combo = $derived(app.settings.shortcuts.focusMode);
</script>

<svelte:window onkeydown={onKeydown} oncontextmenu={onContextMenu} onresize={onResize} />

{#if ui.ready}
  <div class="shell">
    {#if app.sidebar.visible && !ui.focusMode}
      <Sidebar />
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="resizer" title="Arrastra para redimensionar" onpointerdown={resizeSidebar}></div>
    {/if}
    <main>
      {#if ui.focusMode}
        <div class="bar">
          <span>Concentración</span>
          <Toast inline />
          <span class="grow"></span>
          <button onclick={() => store.runAction("focusMode")}>Salir <kbd>{combo}</kbd></button>
        </div>
      {:else if !app.sidebar.visible}
        <div class="bar">
          <button class="icon" title="Mostrar barra lateral" aria-label="Mostrar barra lateral" onclick={() => (app.sidebar.visible = true)}><Icon name="sidebar" size={14} /></button>
          <button class="icon" title="Nueva conversación" aria-label="Nueva conversación" onclick={() => store.newTab()}><Icon name="newChat" size={14} /></button>
          <button class="icon" title="Buscar" aria-label="Buscar" onclick={() => store.runAction("search")}><Icon name="search" size={14} /></button>
          <span class="grow"></span>
          <button class="icon" title="Configuración" aria-label="Configuración" onclick={() => store.runAction("settings")}><Icon name="settings" size={14} /></button>
        </div>
      {/if}
      {#if app.settings.tabLayout === "horizontal" && !ui.focusMode}<MainStrip />{/if}
      <Workbench />
    </main>
  </div>
  <!-- Se muestran cuando las páginas ya se han sustituido por su captura. -->
  {#if ui.covered && ui.overlay === "settings"}<Settings />{/if}
  {#if ui.covered && ui.overlay === "search"}<Search />{/if}
  {#if ui.covered}<Dialogs />{/if}
  {#if drag.source}
    {#each drag.preview ?? [] as box, i (i)}
      <div class="preview" class:moved={box.moved} style:left="{box.rect.x}px" style:top="{box.rect.y}px" style:width="{box.rect.width}px" style:height="{box.rect.height}px"></div>
    {/each}
    <div class="ghost" style:left="{Math.min(drag.x + 12, window.innerWidth - 232)}px" style:top="{drag.y + 10}px">
      <div class="ellipsis">{drag.source.label}</div>
      <div class="ellipsis hint" class:blocked={drag.target?.blocked}>{drag.target?.label ?? "Suelta fuera o pulsa Esc para cancelar"}</div>
    </div>
  {/if}
{:else if ui.loadError}
  <p class="failed">No se pudo cargar tu configuración y no se ha modificado nada. Cierra Mosaico y vuelve a abrirlo.<br />{ui.loadError}</p>
{/if}

<style>
  .shell { display: flex; height: 100%; border-top: var(--line) solid var(--border); }
  .resizer { position: relative; flex: none; width: 5px; cursor: col-resize; background: var(--bg-app); }
  .resizer::after { content: ""; position: absolute; inset: 0 0 0 auto; width: var(--line); background: var(--border); transition: background-color var(--fast) var(--ease); }
  .resizer:hover::after { background: var(--accent); }
  main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .bar { display: flex; align-items: center; gap: var(--space-2); flex: none; height: var(--control); padding: 0 var(--space-2); font-size: var(--text-s); color: var(--text-faint); border-bottom: var(--line) solid var(--border); }
  .bar .icon { width: 26px; height: 24px; }
  .bar button:not(.icon) { height: 22px; font-size: var(--text-s); }
  .grow { flex: 1; }
  .ghost { position: fixed; z-index: 30; width: 220px; padding: var(--space-1) var(--space-3); background: var(--bg-overlay); border: var(--line) solid var(--border-strong); border-radius: var(--radius); box-shadow: var(--shadow-float); font-size: var(--text-s); pointer-events: none; }
  .ghost .hint { color: var(--accent); }
  .ghost .hint.blocked { color: var(--danger); }
  .preview { position: fixed; z-index: 29; border: var(--line) dashed var(--border-strong); border-radius: var(--radius); pointer-events: none; transition: left var(--medium) var(--ease), top var(--medium) var(--ease), width var(--medium) var(--ease), height var(--medium) var(--ease); }
  .preview.moved { border: 2px solid var(--accent); background: var(--accent-soft); }
  .failed { padding: var(--space-6); text-align: center; color: var(--text-dim); }
</style>
