<script lang="ts">
  import { onMount, tick, untrack } from "svelte";
  import { SIDEBAR } from "../core/model";
  import { ACTIONS, comboFromEvent } from "../core/shortcuts";
  import { hexRgb, onAccent, themeOf } from "../core/theme";
  import * as bridge from "../platform/bridge";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Dialogs from "./Dialogs.svelte";
  import { drag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import ProviderIcon from "./ProviderIcon.svelte";
  import Search from "./Search.svelte";
  import Settings from "./Settings.svelte";
  import Sidebar from "./Sidebar.svelte";
  import TitleBar from "./TitleBar.svelte";
  import WindowControls from "./WindowControls.svelte";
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

  // Tema y acento: la interfaz y el marco de Windows cambian juntos.
  $effect(() => {
    const { theme, accent, titleBar } = app.settings;
    const t = themeOf(theme);
    const color = accent ?? t.accent;
    const root = document.documentElement;
    root.dataset.theme = t.id;
    root.style.setProperty("--accent", color);
    root.style.setProperty("--accent-text", onAccent(color));
    if (!ui.ready) return;
    bridge.setChrome({ dark: t.dark, background: hexRgb(t.bg), integrated: titleBar === "integrated" }).catch((e) => store.toast(String(e)));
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
      app.sidebar.compact = e.clientX < SIDEBAR.min - 70;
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
  const NARROW = 860;
  const onResize = () => {
    ui.dpr = window.devicePixelRatio;
    ui.narrow = window.innerWidth < NARROW;
  };
  onResize();

  const sidebar = $derived(app.sidebar.visible && !ui.focusMode);
  const compact = $derived(app.sidebar.compact || ui.narrow);
  const integrated = $derived(app.settings.titleBar === "integrated");
  // El acompañante del cursor no puede dibujarse sobre una página hasta que la tapa su captura.
  const ghostX = $derived(
    ui.covered ? Math.min(drag.x + 14, window.innerWidth - 240) : Math.max(4, Math.min(drag.x + 14, ui.area.x - 232)),
  );
</script>

<svelte:window onkeydown={onKeydown} oncontextmenu={onContextMenu} onresize={onResize} />

{#if ui.ready}
  <div class="shell" class:no-sidebar={!sidebar} class:framed={!integrated} style:--caption={integrated ? "138px" : "0px"}>
    {#if sidebar}
      <Sidebar {compact} />
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="resizer" title="Arrastra para redimensionar" onpointerdown={resizeSidebar}></div>
    {/if}
    <main>
      <TitleBar />
      <Workbench />
    </main>
  </div>
  {#if integrated}<WindowControls />{/if}
  <!-- Se muestran cuando las páginas ya se han sustituido por su captura. -->
  {#if ui.covered && ui.overlay === "settings"}<Settings />{/if}
  {#if ui.covered && ui.overlay === "search"}<Search />{/if}
  {#if ui.covered}<Dialogs />{/if}
  {#if drag.source}
    {#each drag.preview ?? [] as box, i (i)}
      <div class="preview" class:moved={box.moved} style:left="{box.rect.x}px" style:top="{box.rect.y}px" style:width="{box.rect.width}px" style:height="{box.rect.height}px"></div>
    {/each}
    <div class="ghost" style:left="{ghostX}px" style:top="{drag.y + 12}px">
      <span class="icon-slot">
        {#if drag.source.providerId}<ProviderIcon providerId={drag.source.providerId} favicon={drag.source.favicon} size={16} />
        {:else}<Icon name={drag.source.kind === "workspace" ? "layers" : "mosaic"} size={15} />{/if}
      </span>
      <div class="words">
        <div class="ellipsis">{drag.source.label}</div>
        <div class="ellipsis hint" class:blocked={drag.target?.blocked}>{drag.target?.label ?? "Suelta fuera o pulsa Esc para cancelar"}</div>
      </div>
    </div>
  {/if}
{:else if ui.loadError}
  <p class="failed">No se pudo cargar tu configuración y no se ha modificado nada. Cierra Mosaico y vuelve a abrirlo.<br />{ui.loadError}</p>
{/if}

<style>
  .shell { display: flex; height: 100%; background: var(--bg-app); }
  .shell.framed { border-top: var(--line) solid var(--border); }
  .resizer { position: relative; flex: none; width: 6px; cursor: col-resize; }
  .resizer::after { content: ""; position: absolute; top: var(--titlebar); bottom: var(--space-2); left: 2px; width: 2px; border-radius: 1px; background: transparent; transition: background-color var(--fast) var(--ease); }
  .resizer:hover::after, .resizer:active::after { background: var(--accent); }
  main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .ghost { position: fixed; z-index: 45; display: flex; align-items: center; gap: var(--space-2); width: 224px; padding: var(--space-1) var(--space-3) var(--space-1) var(--space-2); background: var(--bg-overlay); border: var(--line) solid var(--border-strong); border-radius: var(--radius); box-shadow: var(--shadow-float); font-size: var(--text-s); pointer-events: none; animation: appear var(--fast) var(--ease); }
  .icon-slot { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border-radius: var(--radius-s); background: var(--bg-hover); }
  .words { min-width: 0; }
  .ghost .hint { color: var(--accent-fg); }
  .ghost .hint.blocked { color: var(--danger); }
  .preview { position: fixed; z-index: 29; border: var(--line) dashed var(--border-strong); border-radius: var(--radius); pointer-events: none; transition: left var(--medium) var(--ease), top var(--medium) var(--ease), width var(--medium) var(--ease), height var(--medium) var(--ease); }
  .preview.moved { border: 2px solid var(--accent); background: var(--accent-soft); }
  .failed { padding: var(--space-6); text-align: center; color: var(--text-dim); }
</style>
