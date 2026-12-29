// Estado reactivo y casos de uso. Los componentes solo leen y llaman a estas funciones.
import * as model from "../core/model";
import { normalizeUrl, orderedProviders, providerOf } from "../core/providers";
import { ACTIONS, type ActionId } from "../core/shortcuts";
import { canSplit, computeLayout, PANE_HEADER, type Rect } from "../core/layout";
import type { AppState, Direction } from "../core/types";
import * as bridge from "../platform/bridge";

export interface TabRuntime {
  loaded: boolean;
  loading: boolean;
  error: string | null;
  canBack: boolean;
  canForward: boolean;
  audio: boolean;
  suspended: boolean;
  downloads: number;
  hiddenSince: number | null;
}

export type Dialog =
  | { kind: "confirm"; title: string; message: string; confirm: string; run: () => void }
  | { kind: "workspace"; id: string | null }
  | null;

export const app: AppState = $state(model.createState());
export const runtime: Record<string, TabRuntime> = $state({});
export const ui = $state({
  ready: false,
  overlay: null as "settings" | "search" | null,
  settingsSection: "general",
  focusMode: false,
  /** Panel cuya dirección se está mostrando para verla o editarla. */
  addressPane: null as string | null,
  /** Las vistas web están ocultas y sustituidas por su captura (diálogos y arrastres). */
  covered: false,
  shots: {} as Record<string, string>,
  dialog: null as Dialog,
  dragging: false,
  renaming: null as string | null,
  toast: null as { id: number; text: string; action?: { label: string; run: () => void } } | null,
  /** Zona donde se colocan los paneles, en píxeles CSS de la ventana. */
  area: { x: 0, y: 0, width: 0, height: 0 } as Rect,
  dpr: window.devicePixelRatio,
  focusRequest: 0,
  /** Se incrementa para volver a crear las vistas visibles. */
  viewEpoch: 0,
  processes: [] as bridge.ProcessInfo[],
  remote: null as bridge.RemoteState | null,
  /** Pestañas que esperan la sesión del PC antes de cargar su página. */
  waitingRemote: {} as Record<string, boolean>,
});

export const overlayOpen = () => ui.overlay !== null || ui.dialog !== null || ui.dragging;

export function rt(id: string): TabRuntime {
  return (
    runtime[id] ?? {
      loaded: false, loading: false, error: null, canBack: false, canForward: false,
      audio: false, suspended: false, downloads: 0, hiddenSince: null,
    }
  );
}

function ensureRuntime(id: string): TabRuntime {
  runtime[id] ??= rt(id);
  return runtime[id];
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let toastId = 0;
export function toast(text: string, action?: { label: string; run: () => void }) {
  ui.toast = { id: ++toastId, text, action };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (ui.toast = null), action ? 7000 : 4000);
}

// ---------- Superposiciones ----------

let coverRequest = 0;

/** Sustituye las páginas por su captura para que la interfaz pueda dibujarse encima. */
export async function cover() {
  // Ya cubierto: las páginas están ocultas y una captura nueva saldría vacía.
  if (ui.covered) return;
  const request = ++coverRequest;
  const shots = await bridge.viewsSnapshot().catch(() => []);
  if (request !== coverRequest || !overlayOpen()) return;
  ui.shots = Object.fromEntries(shots.map((s) => [s.id, s.image]));
  ui.covered = true;
}

export function uncover() {
  coverRequest += 1;
  if (!ui.covered) return;
  ui.covered = false;
  ui.shots = {};
  focusActiveView();
}

let settingsBefore = "";

export function openOverlay(name: "search" | "settings", section?: string) {
  if (section) ui.settingsSection = section;
  if (name === "settings" && ui.overlay !== "settings") settingsBefore = JSON.stringify([app.settings, app.customProviders]);
  ui.overlay = name;
  bridge.shellFocus().catch(report);
}

export function closeOverlay() {
  const changed = ui.overlay === "settings" && settingsBefore !== JSON.stringify([app.settings, app.customProviders]);
  ui.overlay = null;
  ui.dialog = null;
  if (changed) toast("Configuración guardada");
  focusActiveView();
}

const report = (error: unknown) => toast(String(error));

// ---------- Disposición ----------

export function visibleLayout() {
  const workspace = model.activeWorkspace(app);
  const expanded = workspace.expandedPane
    ? model.panesOf(workspace.root).find((p) => p.id === workspace.expandedPane)
    : null;
  return computeLayout(expanded ?? workspace.root, ui.area);
}

export function contentRect(pane: Rect): Rect {
  const header = ui.focusMode ? 0 : PANE_HEADER;
  return { x: pane.x, y: pane.y + header, width: pane.width, height: Math.max(0, pane.height - header) };
}

export function visibleViews(): bridge.ViewSpec[] {
  ui.viewEpoch; // dependencia reactiva
  if (!ui.ready || ui.covered || ui.area.width <= 0) return [];
  const panes = model.panesOf(model.activeWorkspace(app).root);
  const k = ui.dpr;
  return visibleLayout().panes.flatMap((box) => {
    const id = panes.find((p) => p.id === box.id)?.active;
    const tab = id ? app.tabs[id] : null;
    if (!tab || ui.waitingRemote[tab.id]) return [];
    const r = contentRect(box.rect);
    if (r.width < 1 || r.height < 1) return [];
    return [{ id: tab.id, url: tab.url, zoom: tab.zoom, rect: { x: r.x * k, y: r.y * k, width: r.width * k, height: r.height * k } }];
  });
}

let lastSync = "";
export function syncViews(views: bridge.ViewSpec[]) {
  // La URL solo se usa al crear la vista: no debe provocar una nueva sincronización.
  const key = JSON.stringify([ui.viewEpoch, views.map((v) => [v.id, v.rect])]);
  if (key === lastSync) return;
  lastSync = key;
  const now = Date.now();
  const shown = new Set(views.map((v) => v.id));
  for (const [id, state] of Object.entries(runtime)) {
    if (shown.has(id)) continue;
    state.hiddenSince ??= now;
  }
  for (const id of shown) {
    const state = ensureRuntime(id);
    state.loaded = true;
    state.hiddenSince = null;
  }
  bridge.viewsSync(views).catch(report);
}

export function focusActiveView() {
  ui.focusRequest += 1;
}

export function activeTabId(): string | null {
  return model.activePane(model.activeWorkspace(app)).active;
}

// ---------- Pestañas ----------

export function newTab(providerId = app.settings.defaultProvider, paneId?: string, url?: string) {
  ui.overlay = null;
  const before = new Set(Object.keys(app.tabs));
  model.addTab(app, { providerId, paneId, url });
  const id = Object.keys(app.tabs).find((key) => !before.has(key));
  if (id && !url && providerId === "claude-code") connectRemote(id);
  focusActiveView();
}

// ---------- Claude Code en este PC ----------

const REMOTE_WAIT = 25_000;

export function ensureRemote() {
  if (!app.settings.remoteControl) return;
  bridge.remoteStart(app.settings.remoteFolder).then(applyRemote).catch(report);
}

function connectRemote(tabId: string) {
  if (!app.settings.remoteControl) return;
  ui.waitingRemote[tabId] = true;
  setTimeout(() => releaseRemote(tabId, "Tu PC no respondió a tiempo: se abre claude.ai/code."), REMOTE_WAIT);
  ensureRemote();
}

/** Primera pestaña: la sesión preparada en el PC. Las siguientes: una sesión nueva en el mismo equipo. */
function releaseRemote(tabId: string, problem?: string) {
  if (!ui.waitingRemote[tabId]) return;
  delete ui.waitingRemote[tabId];
  const tab = app.tabs[tabId];
  if (!tab) return;
  const { sessionUrl, envUrl } = ui.remote ?? {};
  const taken = Object.values(app.tabs).some((t) => t.id !== tabId && t.url === sessionUrl);
  const url = taken ? (envUrl ?? sessionUrl) : (sessionUrl ?? envUrl);
  if (url) tab.url = url;
  else if (problem) toast(problem);
}

export function applyRemote(state: bridge.RemoteState) {
  ui.remote = state;
  for (const id of Object.keys(ui.waitingRemote)) {
    if (state.sessionUrl) releaseRemote(id);
    else if (state.error) releaseRemote(id, state.error);
  }
}

export function setRemote(enabled: boolean, folder = app.settings.remoteFolder) {
  app.settings.remoteControl = enabled;
  app.settings.remoteFolder = folder;
  if (enabled) ensureRemote();
  else bridge.remoteStop().catch(report);
}

export function activate(tabId: string) {
  ui.overlay = null;
  model.activateTab(app, tabId);
  focusActiveView();
}

function discardView(id: string) {
  delete runtime[id];
  bridge.viewClose(id).catch(report);
}

export function closeTab(tabId: string, force = false) {
  const tab = app.tabs[tabId];
  if (!tab) return;
  if (!force && rt(tabId).downloads > 0) {
    ui.dialog = {
      kind: "confirm",
      title: "Hay una descarga en curso",
      message: "Si cierras la pestaña, la descarga puede cancelarse.",
      confirm: "Cerrar igualmente",
      run: () => closeTab(tabId, true),
    };
    return;
  }
  model.closeTab(app, tabId);
  discardView(tabId);
  toast("Pestaña cerrada", { label: "Deshacer", run: () => reopen(0) });
}

export function closeOtherTabs(tabId: string) {
  const ids = model.closeOthers(app, tabId);
  ids.forEach(discardView);
  if (ids.length) toast(ids.length === 1 ? "1 pestaña cerrada" : `${ids.length} pestañas cerradas`);
  focusActiveView();
}

export function copyLink(tabId: string) {
  const tab = app.tabs[tabId];
  if (tab) bridge.copyText(tab.url).then(() => toast("Enlace copiado"), report);
}

export function switchWorkspace(id: string) {
  app.activeWorkspace = id;
  ui.overlay = null;
  focusActiveView();
}

export function moveProvider(id: string, delta: -1 | 1) {
  const ids = allProvidersOrdered().map((p) => p.id);
  const from = ids.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= ids.length) return;
  [ids[from], ids[to]] = [ids[to], ids[from]];
  app.settings.providerOrder = ids;
}

export function toggleHidden(id: string) {
  const hidden = app.settings.hiddenProviders;
  if (hidden.includes(id)) app.settings.hiddenProviders = hidden.filter((p) => p !== id);
  else if (app.settings.defaultProvider === id) toast("Elige antes otro proveedor predeterminado.");
  else app.settings.hiddenProviders = [...hidden, id];
}

export function toggleFavorite(id: string) {
  const favorites = app.settings.favoriteProviders;
  app.settings.favoriteProviders = favorites.includes(id) ? favorites.filter((p) => p !== id) : [...favorites, id];
}

export function reopen(index = 0) {
  if (!model.reopenTab(app, index)) toast("No hay pestañas cerradas.");
  focusActiveView();
}

/** Libera la memoria de una pestaña sin cerrarla; se recarga al volver a ella. */
export function unload(tabId: string) {
  const pane = model.locateTab(app, tabId)?.pane;
  if (pane?.active === tabId) return toast("Cambia a otra pestaña antes de liberar su memoria.");
  discardView(tabId);
}

export function navigate(tabId: string, input: string) {
  const url = normalizeUrl(input);
  if (!url) return toast("Dirección no válida: solo se admiten páginas web (http/https).");
  app.tabs[tabId].url = url;
  bridge.viewNavigate(tabId, url).catch(report);
  focusActiveView();
}

export function tabAction(tabId: string, action: string) {
  if (action === "reload" && !rt(tabId).loaded) return void (ui.viewEpoch += 1);
  bridge.viewAction(tabId, action).catch(report);
}

export function openInBrowser(tabId: string) {
  const tab = app.tabs[tabId];
  if (tab) bridge.openExternal(tab.url).catch(report);
}

// ---------- Paneles y espacios ----------

export function split(paneId: string, dir: Direction, before = false) {
  const box = visibleLayout().panes.find((p) => p.id === paneId);
  const workspace = model.activeWorkspace(app);
  if (workspace.expandedPane) workspace.expandedPane = null;
  else if (box && !canSplit(box.rect, dir)) {
    toast("No hay sitio para otro panel aquí: agranda la ventana u oculta la barra lateral.");
    return null;
  }
  return model.splitPane(app, paneId, dir, before);
}

export function closePane(paneId: string) {
  model.closePane(app, paneId);
}

export function removeWorkspace(id: string) {
  const workspace = app.workspaces.find((w) => w.id === id);
  if (!workspace) return;
  if (app.workspaces.length === 1) return toast("Debe existir al menos un espacio.");
  const count = model.panesOf(workspace.root).reduce((n, p) => n + p.tabs.length, 0);
  ui.dialog = {
    kind: "confirm",
    title: `Eliminar «${workspace.name}»`,
    message: count ? `Se cerrarán sus ${count} pestañas (podrás recuperarlas entre las cerradas).` : "El espacio está vacío.",
    confirm: "Eliminar",
    run: () => model.removeWorkspace(app, id).forEach(discardView),
  };
}

// ---------- Ajustes y datos ----------

export function clearData() {
  ui.dialog = {
    kind: "confirm",
    title: "Borrar datos de navegación",
    message: "Se borrarán cookies, almacenamiento y caché de todos los servicios. Tendrás que iniciar sesión de nuevo. No se puede deshacer.",
    confirm: "Borrar datos",
    run: () => bridge.clearWebData().catch(report),
  };
}

export function resetConfiguration() {
  ui.dialog = {
    kind: "confirm",
    title: "Restablecer configuración",
    message: "Se eliminarán espacios, pestañas, servicios personalizados y preferencias. Las sesiones iniciadas se conservan. No se puede deshacer.",
    confirm: "Restablecer",
    run: () => {
      Object.keys(app.tabs).forEach(discardView);
      Object.assign(app, model.createState());
      ui.overlay = null;
    },
  };
}

export function addCustomProvider(name: string, address: string, color: string): boolean {
  const url = normalizeUrl(address);
  if (!name.trim() || !url) {
    toast("Indica un nombre y una dirección web válida.");
    return false;
  }
  app.customProviders.push({ id: model.newId("custom"), name: name.trim(), url, color });
  return true;
}

export function removeCustomProvider(id: string) {
  app.customProviders = app.customProviders.filter((p) => p.id !== id);
  const settings = app.settings;
  for (const key of ["providerOrder", "hiddenProviders", "favoriteProviders"] as const) settings[key] = settings[key].filter((p) => p !== id);
  if (app.settings.defaultProvider === id) app.settings.defaultProvider = "chatgpt";
}

export const allProvidersOrdered = () => orderedProviders(app.customProviders, app.settings.providerOrder);
/** Los que se ofrecen al abrir pestañas. */
export const providers = () => allProvidersOrdered().filter((p) => !app.settings.hiddenProviders.includes(p.id));
export const favorites = () => providers().filter((p) => app.settings.favoriteProviders.includes(p.id));
export const provider = (id: string) => providerOf(id, app.customProviders);

// ---------- Atajos ----------

export function runAction(action: ActionId) {
  if (ui.dialog) return;
  const workspace = model.activeWorkspace(app);
  const pane = model.activePane(workspace);
  if (action === "search" || action === "settings") {
    return ui.overlay === action ? closeOverlay() : openOverlay(action);
  }
  if (ui.overlay) closeOverlay();
  switch (action) {
    case "newTab": return newTab();
    case "closeTab":
      // Las fijadas no se cierran con el teclado.
      if (pane.active && !app.tabs[pane.active].pinned) closeTab(pane.active);
      return;
    case "reopenTab": return reopen();
    case "nextTab": model.cycleTab(app, 1); break;
    case "prevTab": model.cycleTab(app, -1); break;
    case "toggleSidebar":
      if (ui.focusMode) ui.focusMode = false;
      else app.sidebar.visible = !app.sidebar.visible;
      return;
    case "focusMode": ui.focusMode = !ui.focusMode; break;
    case "showAddress":
      if (!pane.active) return;
      ui.focusMode = false;
      ui.addressPane = pane.id;
      bridge.shellFocus().catch(report);
      return;
    case "splitRight": split(pane.id, "row"); return;
    case "splitDown": split(pane.id, "column"); return;
    case "expandPane": model.toggleExpand(workspace, pane.id); break;
    case "nextPane": model.cyclePane(app); break;
    case "nextWorkspace": model.cycleWorkspace(app, 1); break;
    case "prevWorkspace": model.cycleWorkspace(app, -1); break;
  }
  focusActiveView();
}

export function actionFor(combo: string): ActionId | null {
  return ACTIONS.find((a) => app.settings.shortcuts[a.id] === combo)?.id ?? null;
}

// ---------- Eventos del núcleo ----------

export function handleViewEvent({ id, kind, value }: bridge.ViewEvent) {
  if (kind === "dataCleared") {
    if (value) {
      Object.keys(runtime).forEach(discardView);
      ui.viewEpoch += 1;
      toast("Datos de navegación borrados.");
    } else toast("No se pudieron borrar los datos.");
    return;
  }
  const tab = app.tabs[id];
  if (!tab) return;
  const state = ensureRuntime(id);
  switch (kind) {
    case "title": if (value && value !== "about:blank") tab.title = String(value); break;
    case "url": tab.url = String(value); break;
    case "favicon": tab.favicon = String(value); break;
    case "zoom": tab.zoom = Number(value); break;
    case "loading": state.loading = value === true; if (value) state.error = null; break;
    case "error":
      state.error = value ? String(value) : null;
      if (value && model.locateTab(app, id)?.pane.active === id) toast("No se pudo cargar la página", { label: "Reintentar", run: () => tabAction(id, "reload") });
      break;
    case "history": Object.assign(state, { canBack: (value as { back: boolean }).back, canForward: (value as { forward: boolean }).forward }); break;
    case "audio": state.audio = value === true; break;
    case "downloads": state.downloads = Number(value); break;
    case "suspended": state.suspended = value === true; break;
    case "suspendSkipped": state.hiddenSince = Date.now(); break;
    case "focus": {
      const found = model.locateTab(app, id);
      if (found) found.workspace.activePane = found.pane.id;
      break;
    }
    case "newTab": {
      const found = model.locateTab(app, id);
      model.addTab(app, { providerId: tab.providerId, url: String(value), paneId: found?.pane.id, index: found ? found.index + 1 : undefined });
      break;
    }
    case "shortcut": {
      const found = model.locateTab(app, id);
      if (found) found.workspace.activePane = found.pane.id;
      const action = actionFor(String(value));
      if (action) runAction(action);
      break;
    }
    case "failed": state.loaded = false; state.error = String(value); toast(String(value)); break;
  }
}

/** Suspende las pestañas ocultas durante más del tiempo configurado. */
export function suspendIdle(now = Date.now()) {
  const minutes = app.settings.suspendMinutes;
  if (!minutes) return;
  for (const [id, state] of Object.entries(runtime)) {
    const tab = app.tabs[id];
    if (!tab || !state.loaded || state.suspended || state.hiddenSince === null) continue;
    if (tab.neverSuspend || app.settings.protectedProviders.includes(tab.providerId)) continue;
    if (state.audio || state.loading || state.downloads > 0) continue;
    if (now - state.hiddenSince >= minutes * 60_000) bridge.viewSuspend(id).catch(report);
  }
}

// ---------- Persistencia ----------

export async function load() {
  try {
    const { data, source } = await bridge.stateLoad();
    if (data) {
      const restored = model.restoreState(JSON.parse(data));
      if (restored.settings.startup === "fresh") model.startFresh(restored);
      Object.assign(app, restored);
    }
    if (source === "backup") toast("La configuración estaba dañada: se ha recuperado la copia anterior.");
  } catch (error) {
    report(error);
  }
  ui.ready = true;
  // Una pestaña restaurada de una sesión del PC necesita el servidor en marcha.
  if (Object.values(app.tabs).some((t) => t.url.startsWith("https://claude.ai/code/session_"))) ensureRemote();
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saved = "";
let saving: Promise<void> = Promise.resolve();

export function saveNow(): Promise<void> {
  clearTimeout(saveTimer);
  const data = JSON.stringify(app);
  if (data === saved) return saving;
  saved = data;
  saving = bridge.stateSave(data).catch((error) => {
    saved = "";
    report(error);
  });
  return saving;
}

export function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}
