// Arrastre con puntero de conversaciones, paneles y pestañas principales. Mientras dura, las
// vistas web se sustituyen por su captura (son ventanas nativas y taparían el destino).
import * as model from "../core/model";
import { computeLayout, dropZone, outerZone, type Rect } from "../core/layout";
import * as store from "../state/store.svelte";
import { app, ui } from "../state/store.svelte";

/** Contenido (conversación, panel o mosaico) o un espacio que se está reordenando. */
export type Source = (model.Source | { kind: "workspace"; id: string }) & { label: string };
type Content = model.Source & { label: string };

export interface Target {
  /** Lo que va a pasar, en palabras. */
  label: string;
  blocked?: boolean;
  /** Marca en listas y cabeceras. */
  mark?: { id: string; place: "before" | "after" | "into" };
  run: () => void;
}

export const drag = $state({
  source: null as Source | null,
  x: 0,
  y: 0,
  target: null as Target | null,
  /** Resultado exacto sobre la superficie: paneles finales y cuáles reciben lo arrastrado. */
  preview: null as { rect: Rect; moved: boolean }[] | null,
});

/** Espera sobre una pestaña principal antes de mostrar su contenido. */
const PEEK_DELAY = 650;
let peekTimer: ReturnType<typeof setTimeout> | undefined;
let peekWanted: string | null = null;

function wantPeek(mainId: string | null) {
  if (mainId === peekWanted) return;
  clearTimeout(peekTimer);
  peekWanted = mainId;
  if (mainId && mainId !== store.visibleMain()?.id) peekTimer = setTimeout(() => (ui.peek = mainId), PEEK_DELAY);
}

const names = (s: Content) => (s.kind === "main" ? "el mosaico" : s.kind === "pane" ? "el panel" : "la conversación");

/** Destino sobre la superficie o una tira de pestañas: se calcula el resultado real. */
function plan(source: Content, destination: model.Destination, label: string, mark?: Target["mark"]): Target | null {
  const result = store.simulate(source, destination);
  if (!result) return null;
  if (result.tooSmall) return { label: "No cabe aquí", blocked: true, run: () => {} };
  const shown = store.visibleMain();
  if (result.main && shown && result.main.id === shown.id) {
    const moved = new Set(
      source.kind === "conversation"
        ? [source.id]
        : model.conversationsOf(source.kind === "pane" ? model.locatePane(app, source.id)!.pane : model.locateMain(app, source.id)!.main.root),
    );
    const panes = model.panesOf(result.main.root);
    const boxes = computeLayout(result.main.root, ui.area).panes;
    drag.preview = boxes.map((b) => ({ rect: b.rect, moved: !!panes.find((p) => p.id === b.id)?.tabs.some((id) => moved.has(id)) }));
  }
  return { label, mark, run: () => void store.move(source, destination) };
}

function rowTarget(source: Content, element: HTMLElement, x: number, y: number): Target | null {
  const r = element.getBoundingClientRect();
  const horizontal = element.dataset.axis === "x";
  const at = horizontal ? (x - r.left) / r.width : (y - r.top) / r.height;

  // Fila de una conversación dentro de un mosaico.
  const convId = element.dataset.dropConv;
  if (convId) {
    const found = model.locate(app, convId);
    if (!found) return null;
    const after = at > 0.5;
    const mark = { id: convId, place: after ? "after" : "before" } as const;
    const own = source.kind === "conversation" ? model.locate(app, source.id) : null;
    // Con una conversación por panel se permutan posiciones; con grupos de pestañas,
    // la conversación pasa al panel de la fila sobre la que se suelta.
    if (own && own.main.id === found.main.id && model.panesOf(found.main.root).every((p) => p.tabs.length < 2)) {
      const order = model.conversationsOf(found.main.root);
      const beforeId = after ? (order[order.indexOf(convId) + 1] ?? null) : convId;
      if (beforeId === source.id || convId === source.id) return null;
      return { label: "Reordenar en el mosaico", mark, run: () => void model.reorderInMosaic(app, source.id, beforeId) };
    }
    const destination = { kind: "tabs", paneId: found.pane.id, index: found.index + (after ? 1 : 0) } as const;
    const result = store.simulate(source, destination);
    const inside = own?.main.id === found.main.id;
    return result && { label: inside ? "Mover la pestaña aquí" : `Pestaña interna en ${model.mainTitle(app, found.main)}`, mark, run: () => void store.move(source, destination, inside) };
  }

  const mainId = element.dataset.dropMain!;
  const found = model.locateMain(app, mainId);
  if (!found) return null;
  wantPeek(mainId);
  const edge = at < 0.28 ? "before" : at > 0.72 ? "after" : "into";
  if (edge === "into") {
    const destination = { kind: "edge", mainId, side: store.combineSide(source, mainId) } as const;
    const result = store.simulate(source, destination);
    if (!result) return null;
    if (result.tooSmall) return { label: "No cabe en ese mosaico", blocked: true, run: () => {} };
    return { label: `Combinar con ${model.mainTitle(app, found.main)}`, mark: { id: mainId, place: "into" }, run: () => void store.move(source, destination) };
  }
  const destination = { kind: "list", workspaceId: found.workspace.id, index: found.index + (edge === "after" ? 1 : 0) } as const;
  if (!store.simulate(source, destination)) return null;
  const whole = source.kind === "main";
  return {
    label: whole ? "Mover aquí" : "Nueva pestaña independiente",
    mark: { id: mainId, place: edge },
    run: () => void store.move(source, destination, !whole),
  };
}

/** Reordenar espacios: antes o después de la fila sobre la que se está. */
function orderTarget(id: string, element: HTMLElement | null, y: number): Target | null {
  const over = element?.dataset.dropWorkspace;
  if (!over || over === id) return null;
  const r = element.getBoundingClientRect();
  const after = y > r.top + r.height / 2;
  const from = app.workspaces.findIndex((w) => w.id === id);
  let to = app.workspaces.findIndex((w) => w.id === over) + (after ? 1 : 0);
  if (from < to) to -= 1;
  if (to === from) return null;
  return { label: "Reordenar espacios", mark: { id: over, place: after ? "after" : "before" }, run: () => model.moveWorkspace(app, id, to) };
}

function findTarget(x: number, y: number, source: Source): Target | null {
  drag.preview = null;
  const element = document.elementFromPoint(x, y);
  const hit = (selector: string) => element?.closest<HTMLElement>(selector) ?? null;

  const workspace = hit("[data-drop-workspace]");
  if (source.kind === "workspace") return orderTarget(source.id, workspace, y);
  if (workspace) {
    wantPeek(null);
    const id = workspace.dataset.dropWorkspace!;
    const target = app.workspaces.find((w) => w.id === id);
    if (!target || model.activeWorkspace(app).id === id) return null;
    return {
      label: `Mover ${names(source)} a ${target.name}`,
      mark: { id, place: "into" },
      run: () => store.sendToWorkspace(source, id),
    };
  }

  const row = hit("[data-drop-conv], [data-drop-main]");
  if (row) return rowTarget(source, row, x, y);
  wantPeek(null);

  const list = hit("[data-drop-list]");
  if (list) {
    const workspaceId = list.dataset.dropList!;
    const destination = { kind: "list", workspaceId } as const;
    // Al final de la lista: para una pestaña entera es reordenar; para lo demás, extraer.
    const last = app.workspaces.find((w) => w.id === workspaceId)?.tabs.length ?? 0;
    const real = source.kind === "main" ? { ...destination, index: last } : destination;
    if (!store.simulate(source, real)) return null;
    return { label: source.kind === "main" ? "Mover al final" : "Nueva pestaña independiente", run: () => void store.move(source, real, source.kind !== "main") };
  }

  const strip = hit("[data-drop-tabs]");
  if (strip) {
    const paneId = strip.dataset.dropTabs!;
    const pane = model.locatePane(app, paneId)?.pane;
    if (!pane) return null;
    const next = [...strip.querySelectorAll<HTMLElement>("[data-tab]")].find((t) => {
      const r = t.getBoundingClientRect();
      return x < r.left + r.width / 2;
    });
    const index = next ? pane.tabs.indexOf(next.dataset.tab!) : pane.tabs.length;
    const mark = next ? ({ id: next.dataset.tab!, place: "before" } as const) : ({ id: paneId, place: "into" } as const);
    return plan(source, { kind: "tabs", paneId, index }, "Pestaña interna de este panel", mark);
  }

  const main = store.visibleMain();
  if (!main) return null;
  // Antes que el borde exterior: las cabeceras de arriba caen dentro de su franja.
  const head = hit("[data-drop-head]");
  if (head && source.kind === "pane" && head.dataset.dropHead !== source.id) {
    const paneId = head.dataset.dropHead!;
    return plan(source, { kind: "swap", paneId }, "Intercambiar paneles", { id: paneId, place: "into" });
  }

  // Como en un navegador: soltar en la cabecera de un panel añade la pestaña a su grupo.
  if (head && source.kind !== "pane") {
    const paneId = head.dataset.dropHead!;
    return plan(source, { kind: "tabs", paneId }, "Pestaña interna de este panel", { id: paneId, place: "into" });
  }

  const side = outerZone(ui.area, x, y);
  // El borde exterior solo se distingue del de un panel cuando hay más de uno.
  if (side && model.panesOf(main.root).length > 1 && !main.expandedPane) {
    const where = { left: "a la izquierda", right: "a la derecha", top: "arriba", bottom: "abajo" }[side];
    const target = plan(source, { kind: "edge", mainId: main.id, side }, `Ocupar todo el lateral ${where}`);
    if (target) return target;
  }

  const content = hit("[data-drop-pane]") ?? head;
  if (!content) return null;
  const paneId = content.dataset.dropPane ?? content.dataset.dropHead!;
  const r = content.closest("section")!.getBoundingClientRect();
  const zone = dropZone({ x: r.left, y: r.top, width: r.width, height: r.height }, x, y);
  const label = {
    left: "Dividir: a la izquierda",
    right: "Dividir: a la derecha",
    top: "Dividir: arriba",
    bottom: "Dividir: abajo",
    center: "Pestaña interna de este panel",
  }[zone];
  return plan(source, { kind: "pane", paneId, zone }, label);
}

let cancel: (() => void) | null = null;

export function startDrag(event: PointerEvent, source: Source) {
  if (event.button !== 0 || cancel) return;
  const start = { x: event.clientX, y: event.clientY };
  let key = "";
  const move = (e: PointerEvent) => {
    if (!drag.source && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
    drag.source = source;
    ui.dragging = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    update();
  };
  const update = () => {
    // Recalcular solo cuando cambia lo que hay bajo el puntero.
    const element = document.elementFromPoint(drag.x, drag.y) as HTMLElement | null;
    const box = element?.closest("section, [data-drop-main], [data-drop-conv], [data-drop-tabs], [data-drop-workspace]")?.getBoundingClientRect();
    const step = (v: number, from: number, size: number) => Math.floor(((v - from) / Math.max(1, size)) * 40);
    // La posición de la caja distingue filas iguales: sin ella quedaría el destino anterior.
    const next = `${element?.tagName}|${box?.left},${box?.top},${box?.width}|${ui.peek}|${box ? step(drag.x, box.left, box.width) : drag.x >> 2}|${box ? step(drag.y, box.top, box.height) : drag.y >> 2}|${outerZone(ui.area, drag.x, drag.y)}`;
    if (next === key) return;
    key = next;
    drag.target = findTarget(drag.x, drag.y, source);
  };
  const finish = (drop: boolean) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", abort);
    window.removeEventListener("keydown", escape, true);
    window.removeEventListener("blur", abort);
    clearInterval(refresh);
    cancel = null;
    if (!drag.source) return;
    // El clic que sigue a un arrastre no debe activar la fila de origen.
    const swallow = (e: Event) => e.stopPropagation();
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);
    const target = drag.target;
    // Se suelta antes de retirar la previsualización para que el destino siga visible.
    if (drop && target && !target.blocked) target.run();
    wantPeek(null);
    ui.peek = null;
    drag.source = null;
    drag.target = null;
    drag.preview = null;
    ui.dragging = false;
  };
  const up = () => finish(true);
  const abort = () => finish(false);
  const escape = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    finish(false);
  };
  // La previsualización de otra pestaña cambia lo que hay bajo un puntero quieto.
  const refresh = setInterval(() => drag.source && update(), 120);
  cancel = abort;
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", abort);
  window.addEventListener("keydown", escape, true);
  window.addEventListener("blur", abort);
}
