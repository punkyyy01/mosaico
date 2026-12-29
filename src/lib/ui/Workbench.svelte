<script lang="ts">
  import * as model from "../core/model";
  import { computeLayout, GAP, type SplitterBox } from "../core/layout";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Home from "./Home.svelte";
  import Pane from "./Pane.svelte";

  let element: HTMLDivElement;
  let resizing = $state("");
  const main = $derived(store.visibleMain());
  const layout = $derived(store.visibleLayout());
  const panes = $derived(main ? model.panesOf(main.root) : []);

  $effect(() => {
    const measure = () => {
      const r = element.getBoundingClientRect();
      ui.area = { x: Math.round(r.left), y: Math.round(r.top), width: Math.floor(r.width), height: Math.floor(r.height) };
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    measure();
    return () => observer.disconnect();
  });

  // La barra lateral y el modo de concentración desplazan la zona sin cambiar siempre su tamaño.
  $effect(() => {
    app.sidebar.visible;
    app.sidebar.width;
    app.sidebar.compact;
    ui.focusMode;
    queueMicrotask(() => {
      const r = element.getBoundingClientRect();
      const x = Math.round(r.left);
      const y = Math.round(r.top);
      if (x !== ui.area.x || y !== ui.area.y) ui.area = { ...ui.area, x, y };
    });
  });

  function resize(event: PointerEvent, splitter: SplitterBox) {
    const node = main && model.findSplit(main.root, splitter.id);
    if (!node) return;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    ui.dragging = true;
    resizing = splitter.id;
    const row = splitter.dir === "row";
    const move = (e: PointerEvent) => {
      const offset = row ? e.clientX - splitter.area.x : e.clientY - splitter.area.y;
      const total = row ? splitter.area.width : splitter.area.height;
      node.ratio = Math.min(0.95, Math.max(0.05, offset / total));
    };
    const end = () => {
      // Guarda la proporción realmente aplicada tras los mínimos.
      const { panes: boxes } = computeLayout(node, splitter.area);
      const first = model.panesOf(node.a).map((p) => p.id);
      const extent = Math.max(...boxes.filter((b) => first.includes(b.id)).map((b) => (row ? b.rect.x + b.rect.width - splitter.area.x : b.rect.y + b.rect.height - splitter.area.y)));
      node.ratio = extent / ((row ? splitter.area.width : splitter.area.height) - GAP);
      ui.dragging = false;
      resizing = "";
      target.removeEventListener("pointermove", move);
      target.removeEventListener("lostpointercapture", end);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("lostpointercapture", end);
  }
</script>

<div class="workbench" bind:this={element}>
  {#if !main}
    <Home />
  {/if}
  {#each layout.panes as box (box.id)}
    {@const pane = panes.find((p) => p.id === box.id)}
    {#if pane && main}
      <Pane
        {main}
        {pane}
        rect={{ ...box.rect, x: box.rect.x - ui.area.x, y: box.rect.y - ui.area.y }}
        active={main.activePane === pane.id}
        expanded={main.expandedPane === pane.id}
        single={panes.length === 1}
      />
    {/if}
  {/each}
  {#each layout.splitters as s (s.id)}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="splitter"
      class:row={s.dir === "row"}
      class:active={resizing === s.id}
      title="Arrastra para redimensionar · doble clic para igualar"
      style:left="{s.rect.x - ui.area.x}px"
      style:top="{s.rect.y - ui.area.y}px"
      style:width="{s.rect.width}px"
      style:height="{s.rect.height}px"
      onpointerdown={(e) => resize(e, s)}
      ondblclick={() => { const node = main && model.findSplit(main.root, s.id); if (node) node.ratio = 0.5; }}
    ></div>
  {/each}
</div>

<style>
  .workbench { position: relative; flex: 1; min-height: 0; background: var(--bg-app); }
  .splitter { position: absolute; cursor: row-resize; }
  .splitter.row { cursor: col-resize; }
  /* Línea fina centrada; se ilumina al usarla. */
  .splitter::after { content: ""; position: absolute; left: 0; right: 0; top: 2px; height: var(--line); background: var(--border-strong); transition: background-color var(--fast) var(--ease); }
  .splitter.row::after { left: 2px; right: auto; top: 0; bottom: 0; width: var(--line); height: auto; }
  .splitter:hover::after, .splitter.active::after { background: var(--accent); }
</style>
