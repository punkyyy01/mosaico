<script lang="ts">
  import * as model from "../core/model";
  import { computeLayout, type SplitterBox } from "../core/layout";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Pane from "./Pane.svelte";

  let element: HTMLDivElement;
  const workspace = $derived(model.activeWorkspace(app));
  const layout = $derived(store.visibleLayout());
  const panes = $derived(model.panesOf(workspace.root));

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

  // La barra lateral desplaza la zona sin cambiar necesariamente su tamaño.
  $effect(() => {
    app.sidebar.visible;
    app.sidebar.width;
    queueMicrotask(() => {
      const left = Math.round(element.getBoundingClientRect().left);
      if (left !== ui.area.x) ui.area = { ...ui.area, x: left };
    });
  });

  function resize(event: PointerEvent, splitter: SplitterBox) {
    const node = model.findSplit(workspace.root, splitter.id);
    if (!node) return;
    const target = event.currentTarget as HTMLElement;
    target.setPointerCapture(event.pointerId);
    ui.dragging = true;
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
      node.ratio = extent / ((row ? splitter.area.width : splitter.area.height) - 6);
      ui.dragging = false;
      target.removeEventListener("pointermove", move);
      target.removeEventListener("lostpointercapture", end);
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("lostpointercapture", end);
  }
</script>

<div class="workbench" bind:this={element}>
  {#each layout.panes as box (box.id)}
    {@const pane = panes.find((p) => p.id === box.id)}
    {#if pane}
      <Pane
        {pane}
        rect={{ ...box.rect, x: box.rect.x - ui.area.x, y: box.rect.y - ui.area.y }}
        active={workspace.activePane === pane.id}
        expanded={workspace.expandedPane === pane.id}
        single={panes.length === 1}
      />
    {/if}
  {/each}
  {#each layout.splitters as s (s.id)}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      class="splitter"
      class:row={s.dir === "row"}
      style:left="{s.rect.x - ui.area.x}px"
      style:top="{s.rect.y - ui.area.y}px"
      style:width="{s.rect.width}px"
      style:height="{s.rect.height}px"
      onpointerdown={(e) => resize(e, s)}
    ></div>
  {/each}
</div>

<style>
  .workbench { position: relative; flex: 1; min-height: 0; }
  .splitter { position: absolute; cursor: row-resize; border-radius: 3px; }
  .splitter.row { cursor: col-resize; }
  .splitter:hover { background: var(--accent); }
</style>
