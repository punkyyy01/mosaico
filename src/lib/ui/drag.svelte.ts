// Arrastre con puntero para pestañas, paneles y espacios. Mientras dura, las vistas web
// se sustituyen por su captura (son ventanas nativas y taparían el destino).
import * as model from "../core/model";
import { dropZone, type DropZone } from "../core/layout";
import * as store from "../state/store.svelte";
import { app, ui } from "../state/store.svelte";

export type Source = { kind: "tab" | "pane"; id: string; label: string };

type Target =
  | { kind: "tabs"; paneId: string; index: number }
  | { kind: "pane"; paneId: string; zone: DropZone }
  | { kind: "workspace"; id: string }
  | null;

export const drag = $state({
  source: null as Source | null,
  x: 0,
  y: 0,
  target: null as Target,
});

function findTarget(x: number, y: number, source: Source): Target {
  const element = document.elementFromPoint(x, y);
  const hit = (selector: string) => element?.closest<HTMLElement>(selector) ?? null;

  const workspace = hit("[data-drop-workspace]");
  if (workspace) return source.kind === "tab" ? { kind: "workspace", id: workspace.dataset.dropWorkspace! } : null;

  if (source.kind === "tab") {
    const list = hit("[data-drop-tabs]");
    if (list) {
      const paneId = list.dataset.dropTabs!;
      const pane = model.locatePane(app, paneId)?.pane;
      if (!pane) return null;
      const vertical = list.dataset.axis === "y";
      // La lista puede agrupar de otra forma: la posición se toma de la pestaña señalada.
      const tabs = [...list.querySelectorAll<HTMLElement>("[data-tab]")];
      const next = tabs.find((t) => {
        const r = t.getBoundingClientRect();
        return vertical ? y < r.top + r.height / 2 : x < r.left + r.width / 2;
      });
      const index = next ? pane.tabs.indexOf(next.dataset.tab!) : -1;
      return { kind: "tabs", paneId, index: index < 0 ? pane.tabs.length : index };
    }
  }
  const pane = hit("[data-drop-pane]");
  if (!pane) return null;
  const r = pane.getBoundingClientRect();
  const zone = source.kind === "pane" ? "center" : dropZone({ x: r.left, y: r.top, width: r.width, height: r.height }, x, y);
  return { kind: "pane", paneId: pane.dataset.dropPane!, zone };
}

function drop(source: Source, target: Target) {
  if (!target) return;
  if (source.kind === "pane") {
    if (target.kind === "pane") model.swapPanes(app, source.id, target.paneId);
    return;
  }
  if (target.kind === "workspace") return model.moveTabToWorkspace(app, source.id, target.id);
  if (target.kind === "tabs") return model.moveTab(app, source.id, target.paneId, target.index);
  if (target.zone === "center") return model.moveTab(app, source.id, target.paneId);
  const own = model.locateTab(app, source.id)?.pane;
  if (own?.id === target.paneId && own.tabs.length === 1) return;
  const dir = target.zone === "left" || target.zone === "right" ? "row" : "column";
  const fresh = store.split(target.paneId, dir, target.zone === "left" || target.zone === "top");
  if (fresh) model.moveTab(app, source.id, fresh.id);
}

export function startDrag(event: PointerEvent, source: Source) {
  if (event.button !== 0) return;
  const start = { x: event.clientX, y: event.clientY };
  const move = (e: PointerEvent) => {
    if (!drag.source && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
    drag.source = source;
    ui.dragging = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.target = findTarget(e.clientX, e.clientY, source);
  };
  const end = (e: PointerEvent) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    if (!drag.source) return;
    if (e.type === "pointerup") drop(drag.source, drag.target);
    drag.source = null;
    drag.target = null;
    ui.dragging = false;
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}
