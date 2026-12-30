// Arrastre con puntero de conversaciones, paneles, pestañas, espacios y proveedores. Las
// páginas son ventanas nativas: al acercarse a ellas se sustituyen por su captura, que se pide
// ya al pulsar para que no se note.
import * as model from "../core/model";
import { computeLayout, dropZone, outerZone, type DropZone, type Rect } from "../core/layout";
import * as store from "../state/store.svelte";
import { app, ui, type DropSource } from "../state/store.svelte";

export type Source = (DropSource | { kind: "workspace"; id: string }) & {
  label: string;
  providerId?: string;
  favicon?: string | null;
};
type Content = DropSource & { label: string };

export type Mark = { id: string; place: "before" | "after" | "into" };

export interface Target {
  /** Lo que va a pasar, en palabras. */
  label: string;
  blocked?: boolean;
  /** Marca en listas y cabeceras. */
  mark?: Mark;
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

/** Marca que corresponde a un elemento durante el arrastre. */
export const markOf = (id: string | null | undefined) => (id && drag.target?.mark?.id === id ? drag.target.mark.place : null);

/** Espera sobre una pestaña principal antes de mostrar su contenido. */
const PEEK_DELAY = 650;
/** Espera sobre un grupo plegado o el selector de espacios antes de abrirlo. */
const SPRING_DELAY = 420;

function delayed() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wanted: string | null = null;
  return (key: string | null, delay: number, run: () => void) => {
    if (key === wanted) return;
    clearTimeout(timer);
    wanted = key;
    if (key) timer = setTimeout(run, delay);
  };
}
const peek = delayed();
const spring = delayed();

const wantPeek = (mainId: string | null) =>
  peek(mainId && mainId !== store.visibleMain()?.id ? mainId : null, PEEK_DELAY, () => (ui.peek = mainId));

const names = (s: Content) =>
  s.kind === "main" ? "el mosaico" : s.kind === "pane" ? "el panel" : s.kind === "provider" ? `una conversación de ${s.label}` : "la conversación";

const movedIds = (s: Content, after: ReturnType<typeof store.simulate>): Set<string> => {
  if (s.kind === "conversation") return new Set([s.id]);
  if (s.kind === "provider") return new Set(Object.keys(after!.state.conversations).filter((id) => !app.conversations[id]));
  const node = s.kind === "pane" ? model.locatePane(app, s.id)?.pane : model.locateMain(app, s.id)?.main.root;
  return new Set(node ? model.conversationsOf(node) : []);
};

/** Destino sobre la superficie o una tira de pestañas: se calcula el resultado real. */
function plan(source: Content, destination: model.Destination, label: string, mark?: Mark): Target | null {
  const result = store.simulate(source, destination);
  if (!result) return null;
  if (result.tooSmall) return { label: "No cabe aquí", blocked: true, run: () => {} };
  const shown = store.visibleMain();
  if (result.main && shown && result.main.id === shown.id && !ui.home) {
    const moved = movedIds(source, result);
    const panes = model.panesOf(result.main.root);
    drag.preview = computeLayout(result.main.root, ui.area).panes.map((b) => ({
      rect: b.rect,
      moved: !!panes.find((p) => p.id === b.id)?.tabs.some((id) => moved.has(id)),
    }));
  }
  return { label, mark, run: () => void store.move(source, destination) };
}

const creating = (s: Content) => s.kind === "provider";

function rowTarget(source: Content, element: HTMLElement, x: number, y: number): Target | null {
  const r = element.getBoundingClientRect();
  const horizontal = element.dataset.axis === "x";
  const at = horizontal ? (x - r.left) / r.width : (y - r.top) / r.height;

  // Fila de una conversación dentro de un mosaico o grupo.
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
    const inside = creating(source) || own?.main.id === found.main.id;
    const label = creating(source) ? "Nueva pestaña en este grupo" : own?.main.id === found.main.id ? "Mover la pestaña aquí" : `Pestaña interna en ${model.mainTitle(app, found.main)}`;
    return result && { label, mark, run: () => void store.move(source, destination, inside) };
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
    label: whole ? "Mover aquí" : creating(source) ? "Nueva conversación aquí" : "Nueva pestaña independiente",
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

let zoneMemory: { pane: string; zone: DropZone } | null = null;

function findTarget(x: number, y: number, source: Source): Target | null {
  drag.preview = null;
  const element = document.elementFromPoint(x, y);
  const hit = (selector: string) => element?.closest<HTMLElement>(selector) ?? null;

  const switcher = hit("[data-drop-switcher]");
  const row = hit("[data-drop-conv], [data-drop-main]");
  const folded = row?.dataset.dropMain ? model.locateMain(app, row.dataset.dropMain)?.main : null;
  // El selector de espacios y los grupos plegados se despliegan al detenerse encima.
  const opens = source.kind !== "workspace" && switcher && !ui.spacesOpen ? "spaces" : source.kind !== "workspace" && folded?.collapsed ? folded.id : null;
  spring(opens, SPRING_DELAY, () => {
    if (opens === "spaces") ui.spacesOpen = true;
    else if (folded) folded.collapsed = false;
  });
  // Se vuelve a plegar al salir del selector.
  if (ui.spacesOpen && !switcher && !hit("[data-spaces]")) ui.spacesOpen = false;

  const workspace = hit("[data-drop-workspace]");
  if (source.kind === "workspace") return orderTarget(source.id, workspace, y);

  // Reordenar accesos rápidos arrastrando uno sobre otro.
  const quick = hit("[data-drop-quick]");
  if (source.kind === "provider" && quick) {
    const over = quick.dataset.dropQuick!;
    if (over === source.id) return null;
    const r = quick.getBoundingClientRect();
    const after = x > r.left + r.width / 2;
    return { label: "Reordenar accesos rápidos", mark: { id: `quick-${over}`, place: after ? "after" : "before" }, run: () => store.placeProvider(source.id, over, after) };
  }

  if (workspace) {
    wantPeek(null);
    const id = workspace.dataset.dropWorkspace!;
    const target = app.workspaces.find((w) => w.id === id);
    if (!target || (!creating(source) && model.activeWorkspace(app).id === id)) return null;
    return {
      label: creating(source) ? `Abrir en ${target.name}` : `Mover ${names(source)} a ${target.name}`,
      mark: { id, place: "into" },
      run: () => store.sendToWorkspace(source, id),
    };
  }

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
    const label = source.kind === "main" ? "Mover al final" : creating(source) ? "Nueva conversación al final" : "Nueva pestaña independiente";
    return { label, run: () => void store.move(source, real, source.kind !== "main") };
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
    const mark: Mark = next ? { id: next.dataset.tab!, place: "before" } : pane.tabs.length ? { id: pane.tabs.at(-1)!, place: "after" } : { id: paneId, place: "into" };
    return plan(source, { kind: "tabs", paneId, index }, creating(source) ? "Nueva pestaña en este panel" : "Pestaña interna de este panel", mark);
  }

  const main = store.visibleMain();
  if (!main || ui.home) {
    // Inicio o espacio vacío: soltar un proveedor o algo en la superficie abre una pestaña.
    if (!creating(source) || !hit(".workbench")) return null;
    return { label: "Nueva conversación", run: () => void store.move(source, { kind: "list", workspaceId: app.activeWorkspace }) };
  }
  // Antes que el borde exterior: las cabeceras de arriba caen dentro de su franja.
  const head = hit("[data-drop-head]");
  if (head && source.kind === "pane" && head.dataset.dropHead !== source.id) {
    const paneId = head.dataset.dropHead!;
    return plan(source, { kind: "swap", paneId }, "Intercambiar paneles", { id: paneId, place: "into" });
  }

  // Como en un navegador: soltar en la cabecera de un panel añade la pestaña a su grupo.
  if (head && source.kind !== "pane") {
    const paneId = head.dataset.dropHead!;
    return plan(source, { kind: "tabs", paneId }, creating(source) ? "Nueva pestaña en este panel" : "Pestaña interna de este panel", { id: paneId, place: "into" });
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
  const empty = !model.locatePane(app, paneId)?.pane.tabs.length;
  const zone = empty ? "center" : dropZone({ x: r.left, y: r.top, width: r.width, height: r.height }, x, y, zoneMemory?.pane === paneId ? zoneMemory.zone : undefined);
  zoneMemory = { pane: paneId, zone };
  const label = empty
    ? "Abrir en este panel"
    : {
        left: "Dividir: a la izquierda",
        right: "Dividir: a la derecha",
        top: "Dividir: arriba",
        bottom: "Dividir: abajo",
        center: "Pestaña interna de este panel",
      }[zone];
  return plan(source, { kind: "pane", paneId, zone }, label);
}

/** Desplaza las listas largas cuando el puntero se acerca a sus extremos. */
function autoscroll(x: number, y: number) {
  // Menor que media fila: apuntar a la primera o la última visible no desplaza la lista.
  const EDGE = 14;
  const speed = (distance: number) => Math.ceil(((EDGE - Math.max(0, distance)) / EDGE) * 12);
  for (const el of document.querySelectorAll<HTMLElement>("[data-scroll]")) {
    const r = el.getBoundingClientRect();
    if (el.dataset.scroll === "x") {
      if (y < r.top || y > r.bottom || x < r.left - 8 || x > r.right + 8) continue;
      if (x - r.left < EDGE) el.scrollLeft -= speed(x - r.left);
      else if (r.right - x < EDGE) el.scrollLeft += speed(r.right - x);
    } else {
      if (x < r.left || x > r.right || y < r.top - 16 || y > r.bottom + 16) continue;
      if (y - r.top < EDGE) el.scrollTop -= speed(y - r.top);
      else if (r.bottom - y < EDGE) el.scrollTop += speed(r.bottom - y);
    }
  }
}

let cancel: (() => void) | null = null;

export function startDrag(event: PointerEvent, source: Source) {
  if (event.button !== 0 || cancel) return;
  const start = { x: event.clientX, y: event.clientY };
  // Desde la barra lateral las páginas solo se sustituyen si el arrastre llega hasta ellas.
  const fromSidebar = !!(event.target as Element).closest?.("aside");
  store.prefetchShots();
  let key = "";
  let frame = 0;
  const move = (e: PointerEvent) => {
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (!drag.source) {
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6) return;
      drag.source = source;
      document.body.classList.add("dragging");
      frame = requestAnimationFrame(tick);
    }
    if (source.kind !== "workspace" && (!fromSidebar || e.clientX >= ui.area.x - 4)) ui.dragging = true;
    update();
  };
  const update = () => {
    // Recalcular solo cuando cambia lo que hay bajo el puntero.
    const element = document.elementFromPoint(drag.x, drag.y) as HTMLElement | null;
    const box = element?.closest("section, [data-drop-main], [data-drop-conv], [data-drop-tabs], [data-drop-workspace], [data-drop-quick]")?.getBoundingClientRect();
    const step = (v: number, from: number, size: number) => Math.floor(((v - from) / Math.max(1, size)) * 40);
    // La posición de la caja distingue filas iguales: sin ella quedaría el destino anterior.
    const next = `${element?.tagName}|${element?.className}|${box?.left},${box?.top},${box?.width}|${ui.peek}|${ui.spacesOpen}|${box ? step(drag.x, box.left, box.width) : drag.x >> 2}|${box ? step(drag.y, box.top, box.height) : drag.y >> 2}|${outerZone(ui.area, drag.x, drag.y)}`;
    if (next === key) return;
    key = next;
    drag.target = findTarget(drag.x, drag.y, source);
  };
  // La previsualización de otra pestaña o el desplazamiento cambian lo que hay bajo un puntero quieto.
  const tick = () => {
    if (!drag.source) return;
    autoscroll(drag.x, drag.y);
    update();
    frame = requestAnimationFrame(tick);
  };
  const finish = (drop: boolean) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", abort);
    window.removeEventListener("keydown", escape, true);
    window.removeEventListener("blur", abort);
    cancelAnimationFrame(frame);
    cancel = null;
    if (!drag.source) return void store.dropPrefetch();
    document.body.classList.remove("dragging");
    // El clic que sigue a un arrastre no debe activar la fila de origen.
    const swallow = (e: Event) => e.stopPropagation();
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);
    const target = drag.target;
    // Se suelta antes de retirar la previsualización para que el destino siga visible.
    if (drop && target && !target.blocked) target.run();
    wantPeek(null);
    spring(null, 0, () => {});
    zoneMemory = null;
    ui.peek = null;
    ui.spacesOpen = false;
    drag.source = null;
    drag.target = null;
    drag.preview = null;
    ui.dragging = false;
    store.dropPrefetch();
  };
  const up = () => finish(true);
  const abort = () => finish(false);
  const escape = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    finish(false);
  };
  cancel = abort;
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", abort);
  window.addEventListener("keydown", escape, true);
  window.addEventListener("blur", abort);
}
