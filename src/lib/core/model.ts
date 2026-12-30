// Operaciones sobre el estado. Sin DOM ni Tauri: se prueban con objetos normales.
//
// Jerarquía: espacio → pestañas principales → árbol de paneles → pestañas internas.
// Las conversaciones viven en `conversations` y el árbol solo guarda sus ids, así que
// moverlas no cambia su identidad (ni su WebView).
//
// Invariantes (ver `checkInvariants`):
//  - cada conversación está exactamente en un panel;
//  - una pestaña principal no activa tiene conversaciones y ningún panel vacío;
//  - las fijadas van delante.
import { panesOf, span, type Side } from "./layout";
import { BUILTIN_PROVIDERS, providerOf } from "./providers";
import { defaultShortcuts } from "./shortcuts";
import type { AppState, ClosedItem, Conversation, Direction, LayoutTemplate, MainTab, Node, Pane, Settings, Shape, Split, Workspace } from "./types";

export { panesOf };

export const MAX_CLOSED = 25;
export const REVISION = 4;
export const SIDEBAR = { min: 208, max: 420, initial: 264 };
export const THEMES = ["graphite", "terracotta", "oled", "light"] as const;
export const WORKSPACE_COLORS = ["#d97757", "#5b8def", "#3fae8c", "#b58ad9", "#d9b257", "#d96a8b", "#8b8f98"];
export const WORKSPACE_ICONS = ["◆", "●", "▲", "■", "★", "✦", "⌘", "✎", "⚙", "♫", "☕", "⚑"];
/** Tope de anidamiento al leer un archivo; muy por encima de lo que cabe en pantalla. */
const MAX_DEPTH = 256;

let counter = 0;
export function newId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}-${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function defaultSettings(): Settings {
  return {
    startup: "restore",
    defaultProvider: "chatgpt",
    closeAction: "exit",
    suspendMinutes: 30,
    protectedProviders: ["claude-code", "codex"],
    downloadMode: "default",
    downloadDir: null,
    externalLinks: "tab",
    remoteControl: true,
    remoteFolder: null,
    tabLayout: "vertical",
    providerOrder: [],
    hiddenProviders: [],
    favoriteProviders: ["chatgpt", "claude", "claude-code", "gemini"],
    shortcuts: defaultShortcuts(),
    theme: "graphite",
    accent: null,
    showQuickAccess: true,
    titleBar: "integrated",
    welcomed: false,
    recentActions: [],
  };
}

function emptyPane(): Pane {
  return { type: "pane", id: newId("p"), tabs: [], active: null };
}

function newMain(root: Node): MainTab {
  return { id: newId("m"), name: null, pinned: false, collapsed: false, root, activePane: panesOf(root)[0].id, expandedPane: null };
}

export function newWorkspace(name: string, color = WORKSPACE_COLORS[0], icon = WORKSPACE_ICONS[0]): Workspace {
  return { id: newId("w"), name, color, icon, tabs: [], activeTab: null };
}

export function createState(): AppState {
  const general = newWorkspace("General");
  return {
    version: 2,
    revision: REVISION,
    workspaces: [general],
    activeWorkspace: general.id,
    conversations: {},
    closed: [],
    customProviders: [],
    templates: [],
    settings: defaultSettings(),
    sidebar: { visible: true, width: SIDEBAR.initial, compact: false },
  };
}

// ---------- Consultas ----------

export const conversationsOf = (node: Node): string[] => panesOf(node).flatMap((p) => p.tabs);
export const isMosaic = (main: MainTab) => conversationsOf(main.root).length > 1;

export function findSplit(node: Node, id: string): Split | null {
  if (node.type === "pane") return null;
  return node.id === id ? node : (findSplit(node.a, id) ?? findSplit(node.b, id));
}

export function activeWorkspace(s: AppState): Workspace {
  return s.workspaces.find((w) => w.id === s.activeWorkspace) ?? s.workspaces[0];
}

export function activeMain(w: Workspace): MainTab | null {
  return w.tabs.find((t) => t.id === w.activeTab) ?? null;
}

export function activePane(main: MainTab): Pane {
  const panes = panesOf(main.root);
  return panes.find((p) => p.id === main.activePane) ?? panes[0];
}

/** Conversación que tiene el foco en el espacio actual. */
export function activeConversation(s: AppState): string | null {
  const main = activeMain(activeWorkspace(s));
  return main ? activePane(main).active : null;
}

export function locateMain(s: AppState, mainId: string): { workspace: Workspace; main: MainTab; index: number } | null {
  for (const workspace of s.workspaces) {
    const index = workspace.tabs.findIndex((t) => t.id === mainId);
    if (index >= 0) return { workspace, main: workspace.tabs[index], index };
  }
  return null;
}

export function locatePane(s: AppState, paneId: string): { workspace: Workspace; main: MainTab; pane: Pane } | null {
  for (const workspace of s.workspaces) {
    for (const main of workspace.tabs) {
      const pane = panesOf(main.root).find((p) => p.id === paneId);
      if (pane) return { workspace, main, pane };
    }
  }
  return null;
}

export function locate(s: AppState, id: string): { workspace: Workspace; main: MainTab; pane: Pane; index: number } | null {
  for (const workspace of s.workspaces) {
    for (const main of workspace.tabs) {
      for (const pane of panesOf(main.root)) {
        const index = pane.tabs.indexOf(id);
        if (index >= 0) return { workspace, main, pane, index };
      }
    }
  }
  return null;
}

export function title(s: AppState, c: Conversation): string {
  return c.customTitle || c.title || providerOf(c.providerId, s.customProviders).name;
}

/** Nombre de una pestaña principal; los mosaicos sin nombre se describen por sus servicios. */
export function mainTitle(s: AppState, main: MainTab, conversations: Record<string, Conversation> = s.conversations): string {
  const list = conversationsOf(main.root).map((id) => conversations[id]).filter(Boolean);
  if (!list.length) return main.name ?? "Mosaico nuevo";
  if (list.length === 1) return title(s, list[0]);
  if (main.name) return main.name;
  const names = [...new Set(list.map((c) => providerOf(c.providerId, s.customProviders).name))];
  if (names.length === 1) return `${names[0]} × ${list.length}`;
  return names.length > 2 ? `${names[0]}, ${names[1]} +${names.length - 2}` : names.join(" + ");
}

// ---------- Árbol ----------

function replaceNode(node: Node, id: string, make: (found: Node) => Node): Node {
  if (node.id === id) return make(node);
  if (node.type === "split") {
    node.a = replaceNode(node.a, id, make);
    node.b = replaceNode(node.b, id, make);
  }
  return node;
}

type Kept = Record<Direction, number>;

/**
 * Quita paneles del árbol. El espacio liberado se reparte entre los vecinos de la misma
 * dirección conservando sus proporciones relativas.
 */
function prune(node: Node, drop: (p: Pane) => boolean): { node: Node | null; kept: Kept } {
  if (node.type === "pane") return drop(node) ? { node: null, kept: { row: 0, column: 0 } } : { node, kept: { row: 1, column: 1 } };
  const a = prune(node.a, drop);
  const b = prune(node.b, drop);
  const d = node.dir;
  const other: Direction = d === "row" ? "column" : "row";
  if (!a.node && !b.node) return { node: null, kept: { row: 0, column: 0 } };
  if (!a.node) return { node: b.node, kept: { ...b.kept, [d]: (1 - node.ratio) * b.kept[d] } as Kept };
  if (!b.node) return { node: a.node, kept: { ...a.kept, [d]: node.ratio * a.kept[d] } as Kept };
  const first = node.ratio * a.kept[d];
  const second = (1 - node.ratio) * b.kept[d];
  node.a = a.node;
  node.b = b.node;
  node.ratio = clampRatio(first / (first + second));
  return { node, kept: { [d]: first + second, [other]: Math.max(a.kept[other], b.kept[other]) } as Kept };
}

const clampRatio = (r: number) => Math.min(0.95, Math.max(0.05, r));

/** Une dos subárboles repartiendo según las columnas o filas que ocupa cada uno. */
function join(first: Node, second: Node, dir: Direction): Split {
  const a = span(first, dir);
  const b = span(second, dir);
  return { type: "split", id: newId("s"), dir, ratio: clampRatio(a / (a + b)), a: first, b: second };
}

function beside(target: Node, incoming: Node, side: Side): Split {
  const dir: Direction = side === "left" || side === "right" ? "row" : "column";
  return side === "left" || side === "top" ? join(incoming, target, dir) : join(target, incoming, dir);
}

/** Deja el estado coherente tras cualquier cambio. Es la única limpieza estructural. */
export function normalize(s: AppState) {
  for (const workspace of s.workspaces) {
    for (let i = workspace.tabs.length - 1; i >= 0; i--) {
      const main = workspace.tabs[i];
      const active = main.id === workspace.activeTab;
      const count = conversationsOf(main.root).length;
      if (!count && !active) {
        workspace.tabs.splice(i, 1);
        continue;
      }
      if (!active) {
        const next = prune(main.root, (p) => !p.tabs.length).node!;
        if (next !== main.root) main.root = next;
      }
      for (const pane of panesOf(main.root)) {
        if (!pane.active || !pane.tabs.includes(pane.active)) pane.active = pane.tabs[0] ?? null;
      }
      const panes = panesOf(main.root);
      if (!panes.some((p) => p.id === main.activePane)) main.activePane = panes[0].id;
      if (panes.length < 2 || !panes.some((p) => p.id === main.expandedPane)) main.expandedPane = null;
      // Al quedar una sola conversación vuelve a ser una pestaña normal.
      if (count === 1 && panes.length === 1) main.name = null;
    }
    if (workspace.tabs.some((t, i) => t.pinned && i > 0 && !workspace.tabs[i - 1].pinned)) {
      workspace.tabs.splice(0, workspace.tabs.length, ...workspace.tabs.filter((t) => t.pinned), ...workspace.tabs.filter((t) => !t.pinned));
    }
    if (workspace.activeTab && !workspace.tabs.some((t) => t.id === workspace.activeTab)) workspace.activeTab = workspace.tabs[0]?.id ?? null;
  }
}

/** Elige como activa la pestaña vecina antes de que la actual desaparezca. */
function leave(workspace: Workspace, mainId: string) {
  if (workspace.activeTab !== mainId) return;
  const index = workspace.tabs.findIndex((t) => t.id === mainId);
  workspace.activeTab = (workspace.tabs[index + 1] ?? workspace.tabs[index - 1])?.id ?? null;
}

/**
 * Saca de su sitio los paneles que cumplan `drop`. Sin paneles, la pestaña desaparece. Si
 * solo quedan paneles vacíos la retira `normalize`, salvo que sea la activa: así nunca se
 * pierde un panel vacío que es el destino de lo que se está moviendo.
 */
function removePanes(workspace: Workspace, main: MainTab, drop: (p: Pane) => boolean) {
  const result = prune(main.root, drop);
  if (result.node) {
    main.root = result.node;
    return;
  }
  leave(workspace, main.id);
  workspace.tabs.splice(workspace.tabs.indexOf(main), 1);
}

/** Saca una conversación de su panel; el panel vacío se elimina. */
function takeConversation(workspace: Workspace, main: MainTab, pane: Pane, id: string) {
  const index = pane.tabs.indexOf(id);
  pane.tabs.splice(index, 1);
  if (pane.active === id) pane.active = pane.tabs[Math.min(index, pane.tabs.length - 1)] ?? null;
  if (!pane.tabs.length) removePanes(workspace, main, (p) => p.id === pane.id);
}

// ---------- Activación ----------

export function activateMain(s: AppState, mainId: string) {
  const found = locateMain(s, mainId);
  if (!found) return;
  s.activeWorkspace = found.workspace.id;
  found.workspace.activeTab = mainId;
  const id = activePane(found.main).active;
  if (id) s.conversations[id].lastActive = Date.now();
  normalize(s);
}

/** Muestra la pestaña principal que la contiene sin alterar la distribución. */
export function activate(s: AppState, id: string) {
  const found = locate(s, id);
  if (!found) return;
  found.pane.active = id;
  found.main.activePane = found.pane.id;
  if (found.main.expandedPane) found.main.expandedPane = found.pane.id;
  s.conversations[id].lastActive = Date.now();
  activateMain(s, found.main.id);
}

export function focusPane(s: AppState, paneId: string) {
  const found = locatePane(s, paneId);
  if (found) found.main.activePane = paneId;
}

// ---------- Crear ----------

export interface NewConversation {
  providerId: string;
  url?: string;
  /** Pestaña interna de este panel. Sin él se crea una pestaña principal. */
  paneId?: string;
  index?: number;
  /** Posición de la nueva pestaña principal. */
  workspaceId?: string;
  mainIndex?: number;
  activate?: boolean;
}

export function addConversation(s: AppState, options: NewConversation): Conversation | null {
  const target = options.paneId ? locatePane(s, options.paneId) : null;
  if (options.paneId && !target) return null;
  const c: Conversation = {
    id: newId("c"),
    providerId: options.providerId,
    url: options.url ?? providerOf(options.providerId, s.customProviders).url,
    title: "",
    customTitle: null,
    zoom: 1,
    neverSuspend: false,
    lastActive: Date.now(),
    favicon: null,
  };
  s.conversations[c.id] = c;
  if (target) {
    target.pane.tabs.splice(options.index ?? target.pane.tabs.length, 0, c.id);
    target.pane.active ??= c.id;
    normalize(s);
  } else {
    const workspace = s.workspaces.find((w) => w.id === options.workspaceId) ?? activeWorkspace(s);
    const pane = emptyPane();
    pane.tabs.push(c.id);
    pane.active = c.id;
    const main = newMain(pane);
    workspace.tabs.splice(options.mainIndex ?? workspace.tabs.length, 0, main);
    workspace.activeTab ??= main.id;
    normalize(s);
  }
  if (options.activate !== false) activate(s, c.id);
  return s.conversations[c.id];
}

/**
 * Crea una conversación directamente en un destino de arrastre. Valida antes de tocar nada:
 * si devuelve null, el estado no ha cambiado.
 */
export function createAt(s: AppState, providerId: string, destination: Destination): Conversation | null {
  if (destination.kind === "swap") return null;
  if (destination.kind === "tabs") return addConversation(s, { providerId, paneId: destination.paneId, index: destination.index, activate: false });
  if (destination.kind === "list") {
    if (!s.workspaces.some((w) => w.id === destination.workspaceId)) return null;
    return addConversation(s, { providerId, workspaceId: destination.workspaceId, mainIndex: destination.index, activate: false });
  }
  if (destination.kind === "pane") {
    const found = locatePane(s, destination.paneId);
    if (!found) return null;
    // Un panel vacío se rellena; dividirlo dejaría otro hueco.
    if (destination.zone === "center" || !found.pane.tabs.length) return addConversation(s, { providerId, paneId: destination.paneId, activate: false });
  } else if (!locateMain(s, destination.mainId)) return null;

  const main = destination.kind === "edge" ? locateMain(s, destination.mainId)!.main : locatePane(s, destination.paneId)!.main;
  const pane = emptyPane();
  if (destination.kind === "edge") main.root = beside(main.root, pane, destination.side);
  else main.root = replaceNode(main.root, destination.paneId, (old) => beside(old, pane, destination.zone as Side));
  const c = addConversation(s, { providerId, paneId: pane.id, activate: false });
  main.activePane = pane.id;
  main.expandedPane = null;
  return c;
}

/** Pestaña principal con dos paneles vacíos, lista para rellenar. */
export function newMosaic(s: AppState, dir: Direction = "row"): MainTab {
  const workspace = activeWorkspace(s);
  const main = newMain(join(emptyPane(), emptyPane(), dir));
  workspace.tabs.push(main);
  workspace.activeTab = main.id;
  normalize(s);
  return main;
}

/** Crea un panel vacío junto a otro. */
export function splitPane(s: AppState, paneId: string, side: Side): Pane | null {
  const found = locatePane(s, paneId);
  if (!found) return null;
  const fresh = emptyPane();
  found.main.root = replaceNode(found.main.root, paneId, (old) => beside(old, fresh, side));
  found.main.activePane = fresh.id;
  found.main.expandedPane = null;
  // Un panel vacío solo puede existir en la distribución visible.
  s.activeWorkspace = found.workspace.id;
  found.workspace.activeTab = found.main.id;
  normalize(s);
  return fresh;
}

// ---------- Mover ----------

export type Source = { kind: "conversation" | "pane" | "main"; id: string };

export type Destination =
  /** Pestaña interna de un panel, en una posición. */
  | { kind: "tabs"; paneId: string; index?: number }
  /** Sobre un panel: un borde lo divide y el centro añade pestañas internas. */
  | { kind: "pane"; paneId: string; zone: Side | "center" }
  /** Borde exterior de toda la distribución de una pestaña principal. */
  | { kind: "edge"; mainId: string; side: Side }
  /** Pestaña principal independiente en una posición (o reordenar). */
  | { kind: "list"; workspaceId: string; index?: number }
  /** Intercambiar el contenido con otro panel. */
  | { kind: "swap"; paneId: string };

/**
 * Única operación de reorganización. Valida todo antes de tocar nada: si devuelve false,
 * el estado no ha cambiado.
 */
export function move(s: AppState, source: Source, destination: Destination): boolean {
  const from =
    source.kind === "conversation" ? locate(s, source.id) : source.kind === "pane" ? locatePane(s, source.id) : locateMain(s, source.id);
  if (!from) return false;
  const { workspace, main } = from;
  const pane = "pane" in from ? from.pane : null;
  const root: Node = source.kind === "main" ? main.root : pane!;
  const moving = source.kind === "conversation" ? [source.id] : conversationsOf(root);
  if (!moving.length) return false;
  const movingPanes = source.kind === "conversation" ? [] : panesOf(root).map((p) => p.id);
  const wholePane = source.kind === "conversation" && pane!.tabs.length === 1;

  if (destination.kind === "swap") {
    if (source.kind === "main") return false;
    const other = locatePane(s, destination.paneId);
    if (!other || other.pane.id === pane!.id) return false;
    const mine = pane!.tabs.splice(0);
    const active = pane!.active;
    pane!.tabs.push(...other.pane.tabs.splice(0));
    pane!.active = other.pane.active;
    other.pane.tabs.push(...mine);
    other.pane.active = active;
    normalize(s);
    return true;
  }

  if (destination.kind === "list") {
    const target = s.workspaces.find((w) => w.id === destination.workspaceId);
    if (!target) return false;
    let at = destination.index ?? target.tabs.length;
    // Una pestaña completa solo cambia de sitio; conserva su distribución.
    const whole = source.kind === "main" || (conversationsOf(main.root).length === moving.length);
    if (whole) {
      const index = workspace.tabs.indexOf(main);
      if (workspace === target && index < at) at -= 1;
      if (workspace === target && (index === at || destination.index === undefined)) return false;
      if (workspace !== target) leave(workspace, main.id);
      workspace.tabs.splice(index, 1);
      target.tabs.splice(at, 0, main);
      target.activeTab ??= main.id;
      // Al reordenar se respeta la frontera entre fijadas y el resto.
      normalize(s);
      return true;
    }
  }

  // Comprobaciones: nunca soltar algo dentro de sí mismo.
  let into: ReturnType<typeof locatePane> = null;
  if (destination.kind === "tabs" || destination.kind === "pane") {
    into = locatePane(s, destination.paneId);
    if (!into) return false;
    if (movingPanes.includes(into.pane.id)) return false;
    const own = into.pane === pane && source.kind === "conversation";
    if (own && (wholePane || (destination.kind === "pane" && destination.zone === "center"))) return false;
  }
  if (destination.kind === "edge") {
    const target = locateMain(s, destination.mainId);
    if (!target) return false;
    if (target.main === main && (source.kind === "main" || conversationsOf(main.root).length === moving.length)) return false;
  }

  // Reordenar dentro del mismo panel.
  if (destination.kind === "tabs" && source.kind === "conversation" && into!.pane === pane) {
    const index = pane!.tabs.indexOf(source.id);
    let at = destination.index ?? pane!.tabs.length;
    if (index < at) at -= 1;
    if (at === index) return false;
    pane!.tabs.splice(index, 1);
    pane!.tabs.splice(at, 0, source.id);
    pane!.active = source.id;
    normalize(s);
    return true;
  }

  const listTarget = destination.kind === "list" ? s.workspaces.find((w) => w.id === destination.workspaceId)! : null;
  const anchorIndex = listTarget ? (destination as { index?: number }).index ?? listTarget.tabs.length : 0;
  const activeBefore = source.kind === "conversation" ? source.id : (panesOf(root).find((p) => p.id === main.activePane)?.active ?? moving[0]);

  // 1. Sacar de su sitio.
  let payload: Node;
  if (source.kind === "conversation" && !wholePane) {
    takeConversation(workspace, main, pane!, source.id);
    payload = { type: "pane", id: newId("p"), tabs: [source.id], active: source.id };
  } else if (source.kind === "main") {
    leave(workspace, main.id);
    workspace.tabs.splice(workspace.tabs.indexOf(main), 1);
    payload = main.root;
  } else {
    payload = root;
    removePanes(workspace, main, (p) => p === root);
  }

  // 2. Colocar.
  if (destination.kind === "list") {
    const extracted = newMain(payload);
    listTarget!.tabs.splice(Math.min(anchorIndex, listTarget!.tabs.length), 0, extracted);
    listTarget!.activeTab ??= extracted.id;
  } else if (destination.kind === "edge") {
    const target = locateMain(s, destination.mainId)!.main;
    target.root = beside(target.root, payload, destination.side);
    target.activePane = panesOf(payload)[0].id;
    target.expandedPane = null;
  } else if (destination.kind === "pane" && destination.zone !== "center") {
    const target = into!.main;
    target.root = replaceNode(target.root, destination.paneId, (old) => beside(old, payload, destination.zone as Side));
    target.activePane = panesOf(payload)[0].id;
    target.expandedPane = null;
  } else {
    const target = into!.pane;
    const at = destination.kind === "tabs" ? (destination.index ?? target.tabs.length) : target.tabs.length;
    target.tabs.splice(at, 0, ...moving);
    target.active = activeBefore;
    into!.main.activePane = target.id;
    if (into!.main.expandedPane) into!.main.expandedPane = target.id;
  }
  normalize(s);
  return true;
}

// ---------- Plantillas ----------

export const PRESET_SHAPES: { id: string; name: string; shape: Shape }[] = (() => {
  const split = (dir: Direction, ratio: number, a: Shape = null, b: Shape = null): Shape => ({ dir, ratio, a, b });
  return [
    { id: "columns", name: "Dos columnas", shape: split("row", 0.5) },
    { id: "rows", name: "Dos filas", shape: split("column", 0.5) },
    { id: "three", name: "Tres columnas", shape: split("row", 1 / 3, null, split("row", 0.5)) },
    { id: "main", name: "Principal y dos auxiliares", shape: split("row", 0.62, null, split("column", 0.5)) },
    { id: "grid", name: "Cuadrícula 2 × 2", shape: split("row", 0.5, split("column", 0.5), split("column", 0.5)) },
    { id: "free", name: "Libre", shape: null },
  ];
})();

export function shapeOf(node: Node): Shape {
  return node.type === "pane" ? null : { dir: node.dir, ratio: node.ratio, a: shapeOf(node.a), b: shapeOf(node.b) };
}

export function treeFrom(shape: Shape): Node {
  return shape ? { type: "split", id: newId("s"), dir: shape.dir, ratio: clampRatio(shape.ratio), a: treeFrom(shape.a), b: treeFrom(shape.b) } : emptyPane();
}

export function newFromShape(s: AppState, shape: Shape): MainTab {
  const workspace = activeWorkspace(s);
  const main = newMain(treeFrom(shape));
  workspace.tabs.push(main);
  workspace.activeTab = main.id;
  normalize(s);
  return main;
}

/**
 * Da a un mosaico la forma de una plantilla sin cerrar nada: cada panel pasa a un hueco y, si
 * sobran, sus conversaciones se quedan como pestañas del último.
 */
export function applyShape(s: AppState, mainId: string, shape: Shape): boolean {
  const found = locateMain(s, mainId);
  if (!found) return false;
  const { workspace, main } = found;
  let groups = panesOf(main.root).filter((p) => p.tabs.length).map((p) => ({ tabs: [...p.tabs], active: p.active }));
  const root = treeFrom(shape);
  const slots = panesOf(root);
  if (groups.length === 1) groups = groups[0].tabs.map((id) => ({ tabs: [id], active: id }));
  groups.forEach((group, i) => {
    const slot = slots[Math.min(i, slots.length - 1)];
    slot.tabs.push(...group.tabs);
    slot.active ??= group.active;
  });
  main.root = root;
  main.activePane = slots[0].id;
  main.expandedPane = null;
  // Los huecos vacíos solo pueden existir en la distribución visible.
  s.activeWorkspace = workspace.id;
  workspace.activeTab = main.id;
  normalize(s);
  return true;
}

export function saveTemplate(s: AppState, mainId: string, name: string): LayoutTemplate | null {
  const main = locateMain(s, mainId)?.main;
  if (!main || main.root.type === "pane") return null;
  const template = { id: newId("t"), name: name.trim().slice(0, 40) || `Distribución ${s.templates.length + 1}`, shape: shapeOf(main.root) };
  s.templates.push(template);
  return template;
}

function readShape(value: unknown, depth: number): Shape {
  if (!isObject(value) || depth > 12 || (value.dir !== "row" && value.dir !== "column")) return null;
  const ratio = typeof value.ratio === "number" && Number.isFinite(value.ratio) ? clampRatio(value.ratio) : 0.5;
  return { dir: value.dir, ratio, a: readShape(value.a, depth + 1), b: readShape(value.b, depth + 1) };
}

/** Reordena conversaciones de un mosaico sin cambiar la forma de la distribución. */
export function reorderInMosaic(s: AppState, id: string, beforeId: string | null): boolean {
  const found = locate(s, id);
  if (!found || id === beforeId) return false;
  const panes = panesOf(found.main.root);
  const order = panes.flatMap((p) => p.tabs);
  if (beforeId && !order.includes(beforeId)) return false;
  const next = order.filter((x) => x !== id);
  next.splice(beforeId ? next.indexOf(beforeId) : next.length, 0, id);
  if (next.join() === order.join()) return false;
  let at = 0;
  for (const pane of panes) {
    const count = pane.tabs.length;
    const activeAt = pane.tabs.indexOf(pane.active!);
    pane.tabs.splice(0, count, ...next.slice(at, at + count));
    pane.active = pane.tabs[Math.max(0, activeAt)] ?? null;
    at += count;
  }
  normalize(s);
  return true;
}

/** Saca una conversación a una pestaña principal propia, justo detrás de la suya. */
export function extract(s: AppState, id: string): boolean {
  const found = locate(s, id);
  if (!found || !isMosaic(found.main)) return false;
  const index = found.workspace.tabs.indexOf(found.main);
  if (!move(s, { kind: "conversation", id }, { kind: "list", workspaceId: found.workspace.id, index: index + 1 })) return false;
  activate(s, id);
  return true;
}

/** Convierte un mosaico en una pestaña principal por conversación. No cierra nada. */
export function ungroup(s: AppState, mainId: string): boolean {
  const found = locateMain(s, mainId);
  if (!found || !isMosaic(found.main)) return false;
  const { workspace, main, index } = found;
  const active = activePane(main).active;
  const mains = conversationsOf(main.root).map((id) => {
    const pane: Pane = { type: "pane", id: newId("p"), tabs: [id], active: id };
    return { ...newMain(pane), pinned: main.pinned };
  });
  workspace.tabs.splice(index, 1, ...mains);
  if (workspace.activeTab === mainId) workspace.activeTab = mains.find((m) => conversationsOf(m.root)[0] === active)?.id ?? mains[0].id;
  normalize(s);
  return true;
}

export function moveToWorkspace(s: AppState, source: Source, workspaceId: string): boolean {
  const current =
    source.kind === "conversation" ? locate(s, source.id) : source.kind === "pane" ? locatePane(s, source.id) : locateMain(s, source.id);
  if (!current || current.workspace.id === workspaceId) return false;
  return move(s, source, { kind: "list", workspaceId });
}

// ---------- Distribuciones ----------

export type Preset = "columns" | "rows" | "grid" | "mainLeft" | "mainTop";

function chain(nodes: Node[], dir: Direction): Node {
  return nodes.slice(1).reduce((tree, node) => join(tree, node, dir), nodes[0]);
}

export function arrange(s: AppState, mainId: string, preset: Preset) {
  const main = locateMain(s, mainId)?.main;
  if (!main) return;
  let panes = panesOf(main.root);
  // Con todo en un solo panel, la plantilla reparte las conversaciones.
  if (panes.length === 1 && panes[0].tabs.length > 1) {
    panes = panes[0].tabs.map((id): Pane => ({ type: "pane", id: newId("p"), tabs: [id], active: id }));
  }
  if (panes.length < 2) return;
  if (preset === "columns") main.root = chain(panes, "row");
  else if (preset === "rows") main.root = chain(panes, "column");
  else if (preset === "mainLeft" || preset === "mainTop") {
    const dir: Direction = preset === "mainLeft" ? "row" : "column";
    main.root = { ...join(panes[0], chain(panes.slice(1), dir === "row" ? "column" : "row"), dir), ratio: 0.6 };
  } else {
    const columns = Math.ceil(Math.sqrt(panes.length));
    const rows: Node[] = [];
    for (let i = 0; i < panes.length; i += columns) rows.push(chain(panes.slice(i, i + columns), "row"));
    main.root = chain(rows, "column");
  }
  main.expandedPane = null;
  normalize(s);
}

export function balance(node: Node) {
  if (node.type === "pane") return;
  const a = span(node.a, node.dir);
  node.ratio = a / (a + span(node.b, node.dir));
  balance(node.a);
  balance(node.b);
}

export function togglePin(s: AppState, mainId: string) {
  const found = locateMain(s, mainId);
  if (!found) return;
  found.main.pinned = !found.main.pinned;
  normalize(s);
}

export function toggleExpand(main: MainTab, paneId: string) {
  main.expandedPane = main.expandedPane === paneId || panesOf(main.root).length < 2 ? null : paneId;
  main.activePane = paneId;
}

// ---------- Cerrar y recuperar ----------

function remember(s: AppState, item: ClosedItem) {
  s.closed.unshift(item);
  s.closed.splice(MAX_CLOSED);
}

export function closeConversation(s: AppState, id: string) {
  const found = locate(s, id);
  if (!found) return;
  const { workspace, main, pane, index } = found;
  remember(s, {
    kind: "conversation",
    conversation: { ...s.conversations[id] },
    workspaceId: workspace.id,
    mainId: main.id,
    paneId: pane.id,
    index,
    mainIndex: workspace.tabs.indexOf(main),
    pinned: main.pinned,
  });
  takeConversation(workspace, main, pane, id);
  delete s.conversations[id];
  normalize(s);
}

/** Cierra la pestaña principal entera y devuelve los ids de sus conversaciones. */
export function closeMain(s: AppState, mainId: string): string[] {
  const found = locateMain(s, mainId);
  if (!found) return [];
  const { workspace, main, index } = found;
  const ids = conversationsOf(main.root);
  if (ids.length === 1) {
    closeConversation(s, ids[0]);
    return ids;
  }
  if (ids.length) {
    remember(s, {
      kind: "mosaic",
      main: JSON.parse(JSON.stringify(main)),
      conversations: ids.map((id) => ({ ...s.conversations[id] })),
      workspaceId: workspace.id,
      index,
    });
  }
  leave(workspace, mainId);
  workspace.tabs.splice(index, 1);
  for (const id of ids) delete s.conversations[id];
  normalize(s);
  return ids;
}

/** Quita un panel sin cerrar nada: sus pestañas internas pasan al panel vecino. */
export function closePane(s: AppState, paneId: string) {
  const found = locatePane(s, paneId);
  if (!found) return;
  const { workspace, main, pane } = found;
  const panes = panesOf(main.root);
  if (panes.length === 1) return;
  const index = panes.indexOf(pane);
  const neighbour = panes[index > 0 ? index - 1 : 1];
  neighbour.tabs.push(...pane.tabs.splice(0));
  neighbour.active = pane.active ?? neighbour.active;
  removePanes(workspace, main, (p) => p.id === paneId);
  main.activePane = neighbour.id;
  normalize(s);
}

/** Devuelve el id de una conversación recuperada, o null. */
export function reopen(s: AppState, closedIndex = 0): string | null {
  const [entry] = s.closed.splice(closedIndex, 1);
  if (!entry) return null;
  const workspace = s.workspaces.find((w) => w.id === entry.workspaceId) ?? activeWorkspace(s);
  const fresh = (c: Conversation) => {
    const copy = { ...c, id: newId("c") };
    s.conversations[copy.id] = copy;
    return copy.id;
  };

  if (entry.kind === "mosaic") {
    const main: MainTab = JSON.parse(JSON.stringify(entry.main));
    main.id = newId("m");
    const ids = new Map(entry.conversations.map((c) => [c.id, fresh(c)]));
    for (const pane of panesOf(main.root)) {
      pane.id = newId("p");
      pane.tabs = pane.tabs.map((id) => ids.get(id)!).filter(Boolean);
      pane.active = ids.get(pane.active ?? "") ?? pane.tabs[0] ?? null;
    }
    main.activePane = panesOf(main.root)[0].id;
    main.expandedPane = null;
    workspace.tabs.splice(Math.min(entry.index, workspace.tabs.length), 0, main);
    workspace.activeTab = main.id;
    s.activeWorkspace = workspace.id;
    normalize(s);
    return activeConversation(s);
  }

  const id = fresh(entry.conversation);
  const main = workspace.tabs.find((t) => t.id === entry.mainId);
  if (main) {
    const panes = panesOf(main.root);
    const pane = panes.find((p) => p.id === entry.paneId);
    if (pane) pane.tabs.splice(Math.min(entry.index, pane.tabs.length), 0, id);
    else {
      // Su panel desapareció al cerrarla: vuelve como panel propio junto a la distribución.
      const own: Pane = { type: "pane", id: newId("p"), tabs: [id], active: id };
      main.root = join(main.root, own, "row");
    }
  } else {
    const pane: Pane = { type: "pane", id: newId("p"), tabs: [id], active: id };
    const restored = { ...newMain(pane), pinned: entry.pinned };
    workspace.tabs.splice(Math.min(entry.mainIndex, workspace.tabs.length), 0, restored);
    workspace.activeTab = restored.id;
  }
  activate(s, id);
  return id;
}

export function duplicateConversation(s: AppState, id: string): Conversation | null {
  const found = locate(s, id);
  if (!found) return null;
  const source = s.conversations[id];
  const where = isMosaic(found.main)
    ? { paneId: found.pane.id, index: found.index + 1 }
    : { workspaceId: found.workspace.id, mainIndex: found.workspace.tabs.indexOf(found.main) + 1 };
  const copy = addConversation(s, { providerId: source.providerId, url: source.url, ...where });
  if (copy) Object.assign(copy, { title: source.title, customTitle: source.customTitle, zoom: source.zoom, favicon: source.favicon });
  return copy;
}

export function duplicateMain(s: AppState, mainId: string): MainTab | null {
  const found = locateMain(s, mainId);
  if (!found) return null;
  const copy: MainTab = JSON.parse(JSON.stringify(found.main));
  copy.id = newId("m");
  copy.pinned = false;
  const panes = panesOf(copy.root);
  for (const pane of panes) {
    const before = pane.id;
    pane.id = newId("p");
    if (copy.activePane === before) copy.activePane = pane.id;
    const activeAt = pane.tabs.indexOf(pane.active ?? "");
    pane.tabs = pane.tabs.map((id) => {
      const c = { ...s.conversations[id], id: newId("c") };
      s.conversations[c.id] = c;
      return c.id;
    });
    pane.active = pane.tabs[activeAt] ?? pane.tabs[0] ?? null;
  }
  const renumber = (node: MainTab["root"]) => {
    if (node.type !== "split") return;
    node.id = newId("s");
    renumber(node.a);
    renumber(node.b);
  };
  renumber(copy.root);
  if (copy.name) copy.name = `${copy.name} (copia)`;
  copy.expandedPane = null;
  found.workspace.tabs.splice(found.index + 1, 0, copy);
  found.workspace.activeTab = copy.id;
  s.activeWorkspace = found.workspace.id;
  normalize(s);
  return copy;
}

// ---------- Navegación ----------

const wrap = (index: number, length: number) => ((index % length) + length) % length;

export function cycleMain(s: AppState, step: 1 | -1) {
  const w = activeWorkspace(s);
  if (!w.tabs.length) return;
  const index = w.tabs.findIndex((t) => t.id === w.activeTab);
  activateMain(s, w.tabs[wrap(index + step, w.tabs.length)].id);
}

export function selectMain(s: AppState, position: number) {
  const main = activeWorkspace(s).tabs[position];
  if (main) activateMain(s, main.id);
}

export function cycleInner(s: AppState, step: 1 | -1) {
  const main = activeMain(activeWorkspace(s));
  if (!main) return;
  const pane = activePane(main);
  if (pane.tabs.length < 2) return;
  activate(s, pane.tabs[wrap(pane.tabs.indexOf(pane.active!) + step, pane.tabs.length)]);
}

/** Ctrl+Tab: las pestañas del panel activo; con una sola, las pestañas principales. */
export function cycleTab(s: AppState, step: 1 | -1) {
  const main = activeMain(activeWorkspace(s));
  if (main && activePane(main).tabs.length > 1) cycleInner(s, step);
  else cycleMain(s, step);
}

export function cyclePane(s: AppState) {
  const main = activeMain(activeWorkspace(s));
  if (!main) return;
  const panes = panesOf(main.root);
  const next = panes[(panes.indexOf(activePane(main)) + 1) % panes.length];
  main.activePane = next.id;
  if (main.expandedPane) main.expandedPane = next.id;
}

// ---------- Espacios ----------

export function cycleWorkspace(s: AppState, step: 1 | -1) {
  const index = s.workspaces.findIndex((w) => w.id === s.activeWorkspace);
  s.activeWorkspace = s.workspaces[wrap(index + step, s.workspaces.length)].id;
}

export function addWorkspace(s: AppState, name: string, color: string, icon: string): Workspace {
  const workspace = newWorkspace(name, color, icon);
  s.workspaces.push(workspace);
  s.activeWorkspace = workspace.id;
  return workspace;
}

export function moveWorkspace(s: AppState, id: string, index: number) {
  const from = s.workspaces.findIndex((w) => w.id === id);
  if (from < 0) return;
  const [workspace] = s.workspaces.splice(from, 1);
  s.workspaces.splice(Math.max(0, Math.min(index, s.workspaces.length)), 0, workspace);
}

/** Devuelve los ids de las conversaciones cerradas. El último espacio no se elimina. */
export function removeWorkspace(s: AppState, id: string): string[] {
  if (s.workspaces.length === 1) return [];
  const workspace = s.workspaces.find((w) => w.id === id);
  if (!workspace) return [];
  const ids = workspace.tabs.map((t) => t.id).flatMap((mainId) => closeMain(s, mainId));
  s.workspaces.splice(s.workspaces.indexOf(workspace), 1);
  if (s.activeWorkspace === id) s.activeWorkspace = s.workspaces[0].id;
  return ids;
}

/** Cierra las pestañas principales sin fijar. Devuelve los ids de sus conversaciones. */
export function closeUnpinned(s: AppState, workspaceId: string): string[] {
  const workspace = s.workspaces.find((w) => w.id === workspaceId);
  if (!workspace) return [];
  return workspace.tabs.filter((t) => !t.pinned).map((t) => t.id).flatMap((id) => closeMain(s, id));
}

/**
 * Elimina un espacio. Con `moveTo` su contenido pasa antes a ese espacio sin cerrarse; sin
 * él se cierra. Devuelve los ids de las conversaciones cerradas.
 */
export function deleteWorkspace(s: AppState, id: string, moveTo?: string): string[] {
  const workspace = s.workspaces.find((w) => w.id === id);
  if (!workspace || s.workspaces.length === 1) return [];
  if (moveTo !== undefined) {
    if (moveTo === id || !s.workspaces.some((w) => w.id === moveTo)) return [];
    for (const main of [...workspace.tabs]) move(s, { kind: "main", id: main.id }, { kind: "list", workspaceId: moveTo });
    if (s.activeWorkspace === id) s.activeWorkspace = moveTo;
  }
  return removeWorkspace(s, id);
}

/** Arranque «en limpio»: conserva los espacios y las pestañas fijadas. */
export function startFresh(s: AppState) {
  for (const workspace of s.workspaces) {
    for (const main of workspace.tabs.filter((t) => !t.pinned)) {
      for (const id of conversationsOf(main.root)) delete s.conversations[id];
    }
    workspace.tabs = workspace.tabs.filter((t) => t.pinned);
    workspace.activeTab = workspace.tabs[0]?.id ?? null;
  }
  normalize(s);
}

/** Motivos por los que el estado no es coherente. Vacío = correcto. */
export function checkInvariants(s: AppState): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  const ids = new Set<string>();
  const unique = (id: string) => (ids.has(id) ? problems.push(`id repetido ${id}`) : ids.add(id));
  if (!s.workspaces.some((w) => w.id === s.activeWorkspace)) problems.push("espacio activo inexistente");
  for (const w of s.workspaces) {
    unique(w.id);
    if (w.activeTab && !w.tabs.some((t) => t.id === w.activeTab)) problems.push("pestaña activa inexistente");
    if (w.tabs.length && !w.activeTab) problems.push("espacio con pestañas sin ninguna activa");
    w.tabs.forEach((main, i) => {
      unique(main.id);
      if (main.pinned && i > 0 && !w.tabs[i - 1].pinned) problems.push("fijada detrás de una sin fijar");
      const panes = panesOf(main.root);
      const visit = (node: Node) => {
        unique(node.id);
        if (node.type === "split") {
          if (!(node.ratio > 0 && node.ratio < 1)) problems.push(`proporción ${node.ratio}`);
          visit(node.a);
          visit(node.b);
        }
      };
      visit(main.root);
      if (!panes.some((p) => p.id === main.activePane)) problems.push("panel activo inexistente");
      if (main.expandedPane && !panes.some((p) => p.id === main.expandedPane)) problems.push("panel expandido inexistente");
      if (main.id !== w.activeTab && panes.some((p) => !p.tabs.length)) problems.push("panel vacío en una pestaña inactiva");
      for (const pane of panes) {
        if (pane.tabs.length ? !pane.tabs.includes(pane.active!) : pane.active !== null) problems.push("pestaña interna activa incorrecta");
        for (const id of pane.tabs) {
          if (seen.has(id)) problems.push(`conversación duplicada ${id}`);
          seen.add(id);
          if (!s.conversations[id]) problems.push(`referencia rota ${id}`);
        }
      }
    });
  }
  for (const id of Object.keys(s.conversations)) if (!seen.has(id)) problems.push(`conversación huérfana ${id}`);
  return problems;
}

// ---------- Lectura y migración ----------

export interface ReadResult {
  state: AppState;
  /** Lo que no se pudo conservar tal cual: el archivo original debe guardarse aparte. */
  issues: string[];
}

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * Reconstruye un estado fiable a partir de lo leído del disco (formato 1 de 0.1 y 0.2, o
 * formato 2). Repara en lugar de fallar y deja constancia de cada reparación.
 */
export function readState(raw: unknown): ReadResult {
  const s = createState();
  const issues: string[] = [];
  if (!isObject(raw) || (raw.version !== 1 && raw.version !== 2) || !Array.isArray(raw.workspaces)) {
    return { state: s, issues: ["formato desconocido"] };
  }
  const legacy = raw.version === 1;
  s.workspaces = [];
  if (Array.isArray(raw.customProviders)) {
    s.customProviders = raw.customProviders.filter(
      (p) => isObject(p) && typeof p.id === "string" && typeof p.name === "string" && /^https?:\/\//.test(String(p.url)),
    ) as AppState["customProviders"];
  }

  const source = (legacy ? raw.tabs : raw.conversations) as Raw | undefined;
  const records: Raw = isObject(source) ? source : {};
  const usedIds = new Set<string>();
  /** Conserva el id salvo que falte o esté repetido. */
  const claim = (value: unknown, prefix: string) => {
    let id = typeof value === "string" && value ? value : newId(prefix);
    if (usedIds.has(id)) {
      issues.push(`id repetido ${id}`);
      id = newId(prefix);
    }
    usedIds.add(id);
    return id;
  };

  const readConversation = (value: unknown, id: string): Conversation | null => {
    if (!isObject(value) || !/^https?:\/\//.test(String(value.url))) return null;
    return {
      id,
      providerId: String(value.providerId ?? "web"),
      url: String(value.url),
      title: String(value.title ?? ""),
      customTitle: typeof value.customTitle === "string" ? value.customTitle : null,
      zoom: typeof value.zoom === "number" && value.zoom >= 0.25 && value.zoom <= 4 ? value.zoom : 1,
      neverSuspend: value.neverSuspend === true,
      lastActive: typeof value.lastActive === "number" ? value.lastActive : 0,
      favicon: typeof value.favicon === "string" && value.favicon.startsWith("data:image/") ? value.favicon : null,
    };
  };

  const readNode = (value: unknown, depth: number): Node => {
    if (isObject(value) && value.type === "split" && depth < MAX_DEPTH) {
      return {
        type: "split",
        id: claim(value.id, "s"),
        dir: value.dir === "column" ? "column" : "row",
        ratio: typeof value.ratio === "number" && Number.isFinite(value.ratio) ? clampRatio(value.ratio) : 0.5,
        a: readNode(value.a, depth + 1),
        b: readNode(value.b, depth + 1),
      };
    }
    const pane = emptyPane();
    if (!isObject(value) || value.type !== "pane") {
      issues.push("nodo de distribución ilegible");
      return pane;
    }
    pane.id = claim(value.id, "p");
    for (const id of list(value.tabs)) {
      if (typeof id !== "string") continue;
      if (s.conversations[id]) {
        issues.push(`conversación repetida ${id}`);
        continue;
      }
      const c = readConversation(records[id], id);
      if (!c) {
        issues.push(`conversación ilegible ${id}`);
        continue;
      }
      s.conversations[id] = c;
      pane.tabs.push(id);
    }
    pane.active = typeof value.active === "string" && pane.tabs.includes(value.active) ? value.active : (pane.tabs[0] ?? null);
    return pane;
  };

  const readMain = (value: unknown): MainTab | null => {
    if (!isObject(value)) return null;
    const main = newMain(readNode(value.root, 0));
    main.id = claim(value.id, "m");
    main.name = typeof value.name === "string" && value.name.trim() ? value.name.slice(0, 80) : null;
    main.pinned = value.pinned === true;
    main.collapsed = value.collapsed === true;
    const panes = panesOf(main.root);
    main.activePane = panes.find((p) => p.id === value.activePane)?.id ?? panes[0].id;
    main.expandedPane = panes.find((p) => p.id === value.expandedPane)?.id ?? null;
    return main;
  };

  /** 0.1/0.2: un único árbol por espacio. */
  const migrate = (w: Raw, workspace: Workspace) => {
    const root = readNode(w.root, 0);
    const pinned = (id: string) => (records[id] as Raw | undefined)?.pinned === true;
    if (root.type === "pane") {
      // Sin división eran pestañas normales: cada una pasa a ser una pestaña principal.
      for (const id of root.tabs) {
        const main = newMain({ type: "pane", id: newId("p"), tabs: [id], active: id });
        main.pinned = pinned(id);
        workspace.tabs.push(main);
        if (root.active === id) workspace.activeTab = main.id;
      }
    } else if (conversationsOf(root).length) {
      // Con división era una distribución: se conserva entera como un mosaico.
      const main = newMain(root);
      main.pinned = conversationsOf(root).some(pinned);
      const panes = panesOf(root);
      main.activePane = panes.find((p) => p.id === w.activePane)?.id ?? panes[0].id;
      main.expandedPane = panes.find((p) => p.id === w.expandedPane)?.id ?? null;
      workspace.tabs.push(main);
      workspace.activeTab = main.id;
    }
  };

  for (const w of raw.workspaces) {
    if (!isObject(w)) {
      issues.push("espacio ilegible");
      continue;
    }
    const workspace: Workspace = {
      id: claim(w.id, "w"),
      name: String(w.name || "Espacio"),
      color: typeof w.color === "string" ? w.color : WORKSPACE_COLORS[0],
      icon: typeof w.icon === "string" ? w.icon : WORKSPACE_ICONS[0],
      tabs: [],
      activeTab: null,
    };
    if (legacy) migrate(w, workspace);
    else {
      for (const value of list(w.tabs)) {
        const main = readMain(value);
        if (main) workspace.tabs.push(main);
        else issues.push("pestaña ilegible");
      }
      workspace.activeTab = workspace.tabs.find((t) => t.id === w.activeTab)?.id ?? null;
    }
    workspace.activeTab ??= workspace.tabs[0]?.id ?? null;
    s.workspaces.push(workspace);
  }
  if (!s.workspaces.length) s.workspaces = [newWorkspace("General")];
  s.activeWorkspace = s.workspaces.some((w) => w.id === raw.activeWorkspace) ? String(raw.activeWorkspace) : s.workspaces[0].id;

  // Conversaciones que ningún panel referencia: se recuperan, no se pierden.
  for (const [id, value] of Object.entries(records)) {
    if (s.conversations[id]) continue;
    const c = readConversation(value, id);
    if (!c) continue;
    issues.push(`conversación huérfana recuperada ${id}`);
    s.conversations[id] = c;
    const workspace = activeWorkspace(s);
    const main = newMain({ type: "pane", id: newId("p"), tabs: [id], active: id });
    workspace.tabs.push(main);
    workspace.activeTab ??= main.id;
  }

  for (const entry of list(raw.closed).slice(0, MAX_CLOSED)) {
    if (!isObject(entry)) continue;
    const workspaceId = String(entry.workspaceId);
    if (entry.kind === "mosaic" && isObject(entry.main)) {
      const conversations = list(entry.conversations)
        .map((c) => (isObject(c) ? readConversation(c, String(c.id)) : null))
        .filter((c): c is Conversation => !!c);
      if (conversations.length) {
        s.closed.push({ kind: "mosaic", main: entry.main as unknown as MainTab, conversations, workspaceId, index: Number(entry.index) || 0 });
      }
      continue;
    }
    const value = (legacy ? entry.tab : entry.conversation) as unknown;
    const conversation = readConversation(value, (isObject(value) && typeof value.id === "string" && value.id) || newId("c"));
    if (!conversation) continue;
    s.closed.push({
      kind: "conversation",
      conversation,
      workspaceId,
      mainId: String(entry.mainId ?? ""),
      paneId: String(entry.paneId ?? ""),
      index: Number(entry.index) || 0,
      mainIndex: Number(entry.mainIndex ?? s.workspaces.find((w) => w.id === workspaceId)?.tabs.length ?? 0),
      pinned: entry.pinned === true,
    });
  }
  // Un mosaico cerrado con un árbol ilegible no puede recuperarse: se descarta aquí.
  s.closed = s.closed.filter((c) => c.kind !== "mosaic" || isTree(c.main.root, 0));

  // Ajustes: solo claves conocidas y del mismo tipo que el valor por defecto.
  if (isObject(raw.settings)) {
    const out = s.settings as unknown as Raw;
    for (const [key, fallback] of Object.entries(defaultSettings())) {
      const value = raw.settings[key];
      if (value === undefined) continue;
      if (key === "downloadDir" || key === "remoteFolder") out[key] = typeof value === "string" ? value : null;
      else if (key === "accent") out[key] = typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
      else if (Array.isArray(fallback)) out[key] = Array.isArray(value) ? value.filter((v) => typeof v === "string") : fallback;
      else if (key === "shortcuts") out[key] = mergeShortcuts(isObject(value) ? value : {});
      else if (typeof value === typeof fallback) out[key] = value;
    }
    const known = [...BUILTIN_PROVIDERS, ...s.customProviders].some((p) => p.id === s.settings.defaultProvider);
    if (!known) s.settings.defaultProvider = "chatgpt";
    if (s.settings.tabLayout !== "horizontal") s.settings.tabLayout = "vertical";
    if (!THEMES.includes(s.settings.theme)) s.settings.theme = "graphite";
    if (s.settings.titleBar !== "system") s.settings.titleBar = "integrated";
    // Desde 0.1: el buscador pasa a Ctrl+K si seguía con el atajo anterior.
    if (Number(raw.revision ?? 1) < 2 && s.settings.shortcuts.search === "Ctrl+Shift+A") s.settings.shortcuts.search = "Ctrl+K";
  }
  for (const t of list(raw.templates).slice(0, 40)) {
    if (isObject(t) && typeof t.id === "string" && typeof t.name === "string") s.templates.push({ id: t.id, name: t.name.slice(0, 40), shape: readShape(t.shape, 0) });
  }
  if (isObject(raw.sidebar)) {
    s.sidebar.visible = raw.sidebar.visible !== false;
    s.sidebar.compact = raw.sidebar.compact === true;
    const width = Number(raw.sidebar.width);
    if (width > 0) s.sidebar.width = Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, width));
  }
  normalize(s);
  return { state: s, issues };
}

function isTree(value: unknown, depth: number): boolean {
  if (!isObject(value) || depth > MAX_DEPTH) return false;
  if (value.type === "pane") return Array.isArray(value.tabs);
  return value.type === "split" && isTree(value.a, depth + 1) && isTree(value.b, depth + 1);
}

/** Los atajos nuevos no pisan una combinación que el usuario ya usaba para otra cosa. */
function mergeShortcuts(saved: Raw): Record<string, string> {
  const out = defaultShortcuts();
  const taken = new Set(Object.values(saved));
  for (const id of Object.keys(out)) {
    if (typeof saved[id] === "string") out[id] = saved[id] as string;
    else if (taken.has(out[id])) out[id] = "";
  }
  return out;
}

export const restoreState = (raw: unknown): AppState => readState(raw).state;
