// Operaciones sobre el estado. Sin DOM ni Tauri: se prueban con objetos normales.
import { BUILTIN_PROVIDERS, providerOf } from "./providers";
import { defaultShortcuts } from "./shortcuts";
import type { AppState, Direction, Node, Pane, Settings, Split, Tab, Workspace } from "./types";

export const MAX_CLOSED = 25;
export const REVISION = 2;
export const SIDEBAR = { min: 208, max: 420, initial: 260 };
export const WORKSPACE_COLORS = ["#d97757", "#5b8def", "#3fae8c", "#b58ad9", "#d9b257", "#d96a8b", "#8b8f98"];
export const WORKSPACE_ICONS = ["◆", "●", "▲", "■", "★", "✦", "⌘", "✎", "⚙", "♫", "☕", "⚑"];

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
    tabGrouping: "pane",
    providerOrder: [],
    hiddenProviders: [],
    favoriteProviders: ["chatgpt", "claude", "claude-code", "gemini"],
    shortcuts: defaultShortcuts(),
  };
}

function emptyPane(): Pane {
  return { type: "pane", id: newId("p"), tabs: [], active: null };
}

export function newWorkspace(name: string, color = WORKSPACE_COLORS[0], icon = WORKSPACE_ICONS[0]): Workspace {
  const root = emptyPane();
  return { id: newId("w"), name, color, icon, root, activePane: root.id, expandedPane: null };
}

export function createState(): AppState {
  const general = newWorkspace("General");
  return {
    version: 1,
    revision: REVISION,
    workspaces: [general],
    activeWorkspace: general.id,
    tabs: {},
    closed: [],
    customProviders: [],
    settings: defaultSettings(),
    sidebar: { visible: true, width: SIDEBAR.initial, compact: false },
  };
}

export function panesOf(node: Node): Pane[] {
  return node.type === "pane" ? [node] : [...panesOf(node.a), ...panesOf(node.b)];
}

export function findSplit(node: Node, id: string): Split | null {
  if (node.type === "pane") return null;
  return node.id === id ? node : (findSplit(node.a, id) ?? findSplit(node.b, id));
}

export function activeWorkspace(s: AppState): Workspace {
  return s.workspaces.find((w) => w.id === s.activeWorkspace) ?? s.workspaces[0];
}

export function activePane(w: Workspace): Pane {
  const panes = panesOf(w.root);
  return panes.find((p) => p.id === w.activePane) ?? panes[0];
}

export function locatePane(s: AppState, paneId: string): { workspace: Workspace; pane: Pane } | null {
  for (const workspace of s.workspaces) {
    const pane = panesOf(workspace.root).find((p) => p.id === paneId);
    if (pane) return { workspace, pane };
  }
  return null;
}

export function locateTab(s: AppState, tabId: string): { workspace: Workspace; pane: Pane; index: number } | null {
  for (const workspace of s.workspaces) {
    for (const pane of panesOf(workspace.root)) {
      const index = pane.tabs.indexOf(tabId);
      if (index >= 0) return { workspace, pane, index };
    }
  }
  return null;
}

export function tabTitle(s: AppState, tab: Tab): string {
  return tab.customTitle || tab.title || providerOf(tab.providerId, s.customProviders).name;
}

/** Las fijadas van siempre delante. */
function orderPinned(s: AppState, pane: Pane) {
  const pinned = pane.tabs.filter((id) => s.tabs[id]?.pinned);
  const rest = pane.tabs.filter((id) => !s.tabs[id]?.pinned);
  pane.tabs.splice(0, pane.tabs.length, ...pinned, ...rest);
}

export function activateTab(s: AppState, tabId: string) {
  const found = locateTab(s, tabId);
  if (!found) return;
  s.activeWorkspace = found.workspace.id;
  found.pane.active = tabId;
  found.workspace.activePane = found.pane.id;
  if (found.workspace.expandedPane && found.workspace.expandedPane !== found.pane.id) {
    found.workspace.expandedPane = found.pane.id;
  }
  s.tabs[tabId].lastActive = Date.now();
}

export function addTab(
  s: AppState,
  options: { providerId: string; url?: string; paneId?: string; index?: number; activate?: boolean },
): Tab | null {
  const target = options.paneId
    ? locatePane(s, options.paneId)?.pane
    : activePane(activeWorkspace(s));
  if (!target) return null;
  const url = options.url ?? providerOf(options.providerId, s.customProviders).url;
  const tab: Tab = {
    id: newId("t"),
    providerId: options.providerId,
    url,
    title: "",
    customTitle: null,
    pinned: false,
    zoom: 1,
    neverSuspend: false,
    lastActive: Date.now(),
    favicon: null,
  };
  s.tabs[tab.id] = tab;
  target.tabs.splice(options.index ?? target.tabs.length, 0, tab.id);
  orderPinned(s, target);
  if (options.activate !== false) activateTab(s, tab.id);
  else target.active ??= tab.id;
  return tab;
}

function detach(pane: Pane, tabId: string) {
  const index = pane.tabs.indexOf(tabId);
  if (index < 0) return;
  pane.tabs.splice(index, 1);
  if (pane.active === tabId) pane.active = pane.tabs[Math.min(index, pane.tabs.length - 1)] ?? null;
}

export function closeTab(s: AppState, tabId: string) {
  const found = locateTab(s, tabId);
  const tab = s.tabs[tabId];
  if (!found || !tab) return;
  s.closed.unshift({ tab: { ...tab }, workspaceId: found.workspace.id, paneId: found.pane.id, index: found.index });
  s.closed.splice(MAX_CLOSED);
  detach(found.pane, tabId);
  delete s.tabs[tabId];
}

export function reopenTab(s: AppState, closedIndex = 0): Tab | null {
  const [entry] = s.closed.splice(closedIndex, 1);
  if (!entry) return null;
  const workspace = s.workspaces.find((w) => w.id === entry.workspaceId) ?? activeWorkspace(s);
  const pane = panesOf(workspace.root).find((p) => p.id === entry.paneId) ?? activePane(workspace);
  const tab = { ...entry.tab, id: newId("t") };
  s.tabs[tab.id] = tab;
  pane.tabs.splice(Math.min(entry.index, pane.tabs.length), 0, tab.id);
  orderPinned(s, pane);
  activateTab(s, tab.id);
  return tab;
}

export function duplicateTab(s: AppState, tabId: string): Tab | null {
  const found = locateTab(s, tabId);
  const source = s.tabs[tabId];
  if (!found || !source) return null;
  const copy = addTab(s, { providerId: source.providerId, url: source.url, paneId: found.pane.id, index: found.index + 1 });
  if (copy) {
    Object.assign(s.tabs[copy.id], { title: source.title, customTitle: source.customTitle, zoom: source.zoom, favicon: source.favicon });
  }
  return copy;
}

export function togglePin(s: AppState, tabId: string) {
  const found = locateTab(s, tabId);
  if (!found) return;
  s.tabs[tabId].pinned = !s.tabs[tabId].pinned;
  orderPinned(s, found.pane);
}

/** `index` se refiere a la lista destino antes de mover. */
export function moveTab(s: AppState, tabId: string, paneId: string, index?: number) {
  const from = locateTab(s, tabId);
  const to = locatePane(s, paneId);
  if (!from || !to) return;
  let at = index ?? to.pane.tabs.length;
  if (from.pane.id === paneId && from.index < at) at -= 1;
  detach(from.pane, tabId);
  to.pane.tabs.splice(at, 0, tabId);
  orderPinned(s, to.pane);
  to.pane.active = tabId;
  to.workspace.activePane = paneId;
  if (from.pane.id !== paneId && from.pane.tabs.length === 0) removePane(from.workspace, from.pane.id);
}

function replaceNode(node: Node, id: string, make: (found: Node) => Node): Node {
  if (node.id === id) return make(node);
  if (node.type === "split") {
    node.a = replaceNode(node.a, id, make);
    node.b = replaceNode(node.b, id, make);
  }
  return node;
}

/** Quita un panel del árbol; su hermano ocupa el hueco. El último panel no se quita. */
function removePane(w: Workspace, paneId: string) {
  const prune = (node: Node): Node => {
    if (node.type === "pane") return node;
    if (node.a.type === "pane" && node.a.id === paneId) return node.b;
    if (node.b.type === "pane" && node.b.id === paneId) return node.a;
    node.a = prune(node.a);
    node.b = prune(node.b);
    return node;
  };
  w.root = prune(w.root);
  if (w.expandedPane === paneId) w.expandedPane = null;
  if (w.activePane === paneId) w.activePane = panesOf(w.root)[0].id;
}

export function splitPane(s: AppState, paneId: string, dir: Direction, before = false): Pane | null {
  const found = locatePane(s, paneId);
  if (!found) return null;
  const fresh = emptyPane();
  found.workspace.root = replaceNode(found.workspace.root, paneId, (old) => ({
    type: "split",
    id: newId("s"),
    dir,
    ratio: 0.5,
    a: before ? fresh : old,
    b: before ? old : fresh,
  }));
  found.workspace.activePane = fresh.id;
  found.workspace.expandedPane = null;
  return fresh;
}

/** Cerrar un panel no pierde trabajo: sus pestañas pasan al panel vecino. */
export function closePane(s: AppState, paneId: string) {
  const found = locatePane(s, paneId);
  if (!found) return;
  const panes = panesOf(found.workspace.root);
  if (panes.length === 1) return;
  const index = panes.findIndex((p) => p.id === paneId);
  const neighbour = panes[index > 0 ? index - 1 : 1];
  neighbour.tabs.push(...found.pane.tabs.splice(0));
  neighbour.active = found.pane.active ?? neighbour.active;
  found.pane.active = null;
  orderPinned(s, neighbour);
  removePane(found.workspace, paneId);
  found.workspace.activePane = neighbour.id;
}

export function swapPanes(s: AppState, first: string, second: string) {
  const a = locatePane(s, first)?.pane;
  const b = locatePane(s, second)?.pane;
  if (!a || !b || a === b) return;
  const tabs = a.tabs.splice(0);
  const active = a.active;
  a.tabs.push(...b.tabs.splice(0));
  a.active = b.active;
  b.tabs.push(...tabs);
  b.active = active;
}

export function toggleExpand(w: Workspace, paneId: string) {
  w.expandedPane = w.expandedPane === paneId ? null : paneId;
  w.activePane = paneId;
}

export function cycleTab(s: AppState, step: 1 | -1) {
  const pane = activePane(activeWorkspace(s));
  if (!pane.tabs.length) return;
  const index = pane.active ? pane.tabs.indexOf(pane.active) : 0;
  activateTab(s, pane.tabs[(index + step + pane.tabs.length) % pane.tabs.length]);
}

export function cyclePane(s: AppState) {
  const workspace = activeWorkspace(s);
  const panes = panesOf(workspace.root);
  const next = panes[(panes.findIndex((p) => p.id === workspace.activePane) + 1) % panes.length];
  workspace.activePane = next.id;
  if (workspace.expandedPane) workspace.expandedPane = next.id;
}

export function cycleWorkspace(s: AppState, step: 1 | -1) {
  const index = s.workspaces.findIndex((w) => w.id === s.activeWorkspace);
  s.activeWorkspace = s.workspaces[(index + step + s.workspaces.length) % s.workspaces.length].id;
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

/** Devuelve los ids de las pestañas cerradas. El último espacio no se elimina. */
export function removeWorkspace(s: AppState, id: string): string[] {
  if (s.workspaces.length === 1) return [];
  const workspace = s.workspaces.find((w) => w.id === id);
  if (!workspace) return [];
  const ids = panesOf(workspace.root).flatMap((p) => [...p.tabs]);
  ids.forEach((tabId) => closeTab(s, tabId));
  s.workspaces.splice(s.workspaces.indexOf(workspace), 1);
  if (s.activeWorkspace === id) s.activeWorkspace = s.workspaces[0].id;
  return ids;
}

export function moveTabToWorkspace(s: AppState, tabId: string, workspaceId: string) {
  const target = s.workspaces.find((w) => w.id === workspaceId);
  if (!target || locateTab(s, tabId)?.workspace.id === workspaceId) return;
  moveTab(s, tabId, activePane(target).id);
}

/** Cierra las demás pestañas no fijadas del mismo panel y devuelve sus ids. */
export function closeOthers(s: AppState, tabId: string): string[] {
  const found = locateTab(s, tabId);
  if (!found) return [];
  const ids = found.pane.tabs.filter((id) => id !== tabId && !s.tabs[id].pinned);
  ids.forEach((id) => closeTab(s, id));
  activateTab(s, tabId);
  return ids;
}

/** Arranque "en limpio": conserva espacios y pestañas fijadas. */
export function startFresh(s: AppState) {
  for (const workspace of s.workspaces) {
    const pinned = panesOf(workspace.root).flatMap((p) => p.tabs).filter((id) => s.tabs[id]?.pinned);
    for (const pane of panesOf(workspace.root)) {
      for (const id of pane.tabs) if (!s.tabs[id]?.pinned) delete s.tabs[id];
    }
    const root = emptyPane();
    root.tabs = pinned;
    root.active = pinned[0] ?? null;
    workspace.root = root;
    workspace.activePane = root.id;
    workspace.expandedPane = null;
  }
}

/**
 * Reconstruye un estado fiable a partir de lo leído del disco: descarta lo que no
 * tenga la forma esperada en lugar de fallar al arrancar.
 */
export function restoreState(raw: unknown): AppState {
  const base = createState();
  if (!isObject(raw) || raw.version !== 1 || !Array.isArray(raw.workspaces)) return base;

  const s: AppState = { ...base, workspaces: [], tabs: {} };
  if (Array.isArray(raw.customProviders)) {
    s.customProviders = raw.customProviders.filter(
      (p) => isObject(p) && typeof p.id === "string" && typeof p.name === "string" && /^https?:\/\//.test(String(p.url)),
    ) as AppState["customProviders"];
  }
  const rawTabs = isObject(raw.tabs) ? raw.tabs : {};
  const used = new Set<string>();

  const readTab = (value: unknown, id: string): Tab | null => {
    if (!isObject(value) || !/^https?:\/\//.test(String(value.url))) return null;
    return {
      id,
      providerId: String(value.providerId ?? "web"),
      url: String(value.url),
      title: String(value.title ?? ""),
      customTitle: typeof value.customTitle === "string" ? value.customTitle : null,
      pinned: value.pinned === true,
      zoom: typeof value.zoom === "number" && value.zoom >= 0.25 && value.zoom <= 4 ? value.zoom : 1,
      neverSuspend: value.neverSuspend === true,
      lastActive: typeof value.lastActive === "number" ? value.lastActive : 0,
      favicon: typeof value.favicon === "string" && value.favicon.startsWith("data:image/") ? value.favicon : null,
    };
  };

  const readNode = (value: unknown, depth: number): Node => {
    if (isObject(value) && value.type === "split" && depth < 32) {
      return {
        type: "split",
        id: String(value.id ?? newId("s")),
        dir: value.dir === "column" ? "column" : "row",
        ratio: typeof value.ratio === "number" ? Math.min(0.95, Math.max(0.05, value.ratio)) : 0.5,
        a: readNode(value.a, depth + 1),
        b: readNode(value.b, depth + 1),
      };
    }
    const pane = emptyPane();
    if (isObject(value) && value.type === "pane") {
      pane.id = String(value.id ?? pane.id);
      for (const id of Array.isArray(value.tabs) ? value.tabs : []) {
        if (typeof id !== "string" || used.has(id)) continue;
        const tab = readTab((rawTabs as Record<string, unknown>)[id], id);
        if (!tab) continue;
        used.add(id);
        s.tabs[id] = tab;
        pane.tabs.push(id);
      }
      pane.active = typeof value.active === "string" && pane.tabs.includes(value.active) ? value.active : (pane.tabs[0] ?? null);
    }
    return pane;
  };

  for (const w of raw.workspaces) {
    if (!isObject(w)) continue;
    const root = readNode(w.root, 0);
    const panes = panesOf(root);
    const has = (id: unknown) => panes.some((p) => p.id === id);
    s.workspaces.push({
      id: String(w.id ?? newId("w")),
      name: String(w.name || "Espacio"),
      color: typeof w.color === "string" ? w.color : WORKSPACE_COLORS[0],
      icon: typeof w.icon === "string" ? w.icon : WORKSPACE_ICONS[0],
      root,
      activePane: has(w.activePane) ? String(w.activePane) : panes[0].id,
      expandedPane: has(w.expandedPane) ? String(w.expandedPane) : null,
    });
  }
  if (!s.workspaces.length) s.workspaces = base.workspaces;
  s.activeWorkspace = s.workspaces.some((w) => w.id === raw.activeWorkspace) ? String(raw.activeWorkspace) : s.workspaces[0].id;

  if (Array.isArray(raw.closed)) {
    for (const entry of raw.closed.slice(0, MAX_CLOSED)) {
      if (!isObject(entry)) continue;
      const tab = readTab(entry.tab, newId("t"));
      if (tab) {
        s.closed.push({ tab, workspaceId: String(entry.workspaceId), paneId: String(entry.paneId), index: Number(entry.index) || 0 });
      }
    }
  }

  // Ajustes: solo claves conocidas y del mismo tipo que el valor por defecto.
  if (isObject(raw.settings)) {
    const out = s.settings as unknown as Record<string, unknown>;
    for (const [key, fallback] of Object.entries(defaultSettings())) {
      const value = raw.settings[key];
      if (value === undefined) continue;
      if (key === "downloadDir" || key === "remoteFolder") out[key] = typeof value === "string" ? value : null;
      else if (Array.isArray(fallback)) out[key] = Array.isArray(value) ? value.filter((v) => typeof v === "string") : fallback;
      else if (key === "shortcuts") out[key] = { ...(fallback as object), ...(isObject(value) ? value : {}) };
      else if (typeof value === typeof fallback) out[key] = value;
    }
    const known = [...BUILTIN_PROVIDERS, ...s.customProviders].some((p) => p.id === s.settings.defaultProvider);
    if (!known) s.settings.defaultProvider = "chatgpt";
    if (s.settings.tabLayout !== "horizontal") s.settings.tabLayout = "vertical";
    if (s.settings.tabGrouping !== "provider") s.settings.tabGrouping = "pane";
    // Desde 0.1: el buscador pasa a Ctrl+K si seguía con el atajo anterior.
    const before = Number(raw.revision ?? 1);
    if (before < 2 && s.settings.shortcuts.search === "Ctrl+Shift+A") s.settings.shortcuts.search = "Ctrl+K";
  }
  if (isObject(raw.sidebar)) {
    s.sidebar.visible = raw.sidebar.visible !== false;
    s.sidebar.compact = raw.sidebar.compact === true;
    const width = Number(raw.sidebar.width);
    if (width > 0) s.sidebar.width = Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, width));
  }
  return s;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
