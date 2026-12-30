// Estado reactivo y casos de uso. Los componentes solo leen y llaman a estas funciones.
import * as model from "../core/model";
import { normalizeUrl, orderedProviders, providerOf } from "../core/providers";
import { ACTIONS, type ActionId } from "../core/shortcuts";
import { canSplit, computeLayout, fits, PANE_BORDER, PANE_HEADER, type Rect, type Side } from "../core/layout";
import type { AppState, MainTab, Shape } from "../core/types";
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
  | { kind: "removeWorkspace"; id: string }
  | { kind: "layouts" }
  | { kind: "template"; mainId: string }
  | { kind: "welcome" }
  | null;

/** Lo que se puede soltar en un destino: algo abierto o un proveedor (crea la conversación). */
export type DropSource = model.Source | { kind: "provider"; id: string };

export const app: AppState = $state(model.createState());
export const runtime: Record<string, TabRuntime> = $state({});
export const ui = $state({
  ready: false,
  loadError: null as string | null,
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
  /** Pestaña principal que se previsualiza durante un arrastre, sin activarla. */
  peek: null as string | null,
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
  /** Pantalla de inicio sobre la superficie, sin cerrar nada. */
  home: false,
  /** El buscador abre su resultado en este panel. */
  searchTarget: null as string | null,
  /** Selector de espacios desplegado. */
  spacesOpen: false,
  /** Ventana estrecha: la barra lateral pasa a compacta sin guardar el cambio. */
  narrow: false,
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
let prefetched: Promise<{ id: string; image: string }[]> | null = null;

/** Captura por adelantado al pulsar sobre algo arrastrable: al empezar ya está lista. */
export function prefetchShots() {
  if (!ui.covered) prefetched = bridge.viewsSnapshot().catch(() => []);
}

export const dropPrefetch = () => (prefetched = null);

/** Sustituye las páginas por su captura para que la interfaz pueda dibujarse encima. */
export async function cover() {
  // Ya cubierto: las páginas están ocultas y una captura nueva saldría vacía.
  if (ui.covered) return;
  const request = ++coverRequest;
  const shots = await (prefetched ?? bridge.viewsSnapshot().catch(() => []));
  prefetched = null;
  // Decodificadas antes de ocultar las páginas: sin fotograma en blanco.
  await Promise.all(
    shots.map((s) => {
      const image = new Image();
      image.src = s.image;
      return image.decode().catch(() => {});
    }),
  );
  if (request !== coverRequest || !overlayOpen()) return;
  ui.shots = Object.fromEntries(shots.map((s) => [s.id, s.image]));
  ui.covered = true;
}

export function uncover() {
  coverRequest += 1;
  if (!ui.covered) return;
  ui.covered = false;
  // Las imágenes se quedan un instante detrás de las páginas mientras vuelven.
  setTimeout(() => !ui.covered && (ui.shots = {}), 300);
  focusActiveView();
}

let settingsBefore = "";

export function openOverlay(name: "search" | "settings", section?: string) {
  if (section) ui.settingsSection = section;
  if (name === "settings" && ui.overlay !== "settings") settingsBefore = JSON.stringify([app.settings, app.customProviders]);
  ui.overlay = name;
  ui.spacesOpen = false;
  if (name !== "search") ui.searchTarget = null;
  bridge.shellFocus().catch(report);
}

export function closeOverlay() {
  const changed = ui.overlay === "settings" && settingsBefore !== JSON.stringify([app.settings, app.customProviders]);
  ui.overlay = null;
  ui.dialog = null;
  ui.searchTarget = null;
  if (changed) toast("Configuración guardada");
  focusActiveView();
}

const report = (error: unknown) => toast(String(error));

/** Abrir el buscador para rellenar un panel concreto. */
export function searchInto(paneId: string) {
  model.focusPane(app, paneId);
  ui.searchTarget = paneId;
  openOverlay("search");
}

export function toggleHome() {
  ui.home = !ui.home;
  ui.overlay = null;
  if (!ui.home) focusActiveView();
}

/** Cierra lo que tapa la superficie antes de mostrar un resultado. */
function reveal() {
  ui.overlay = null;
  ui.home = false;
  ui.searchTarget = null;
  ui.spacesOpen = false;
}

// ---------- Disposición ----------

/** La pestaña principal en pantalla: la activa o la que se previsualiza. */
export function visibleMain(): MainTab | null {
  return (ui.peek && model.locateMain(app, ui.peek)?.main) || model.activeMain(model.activeWorkspace(app));
}

export function visibleLayout() {
  const main = visibleMain();
  if (!main) return { panes: [], splitters: [] };
  const expanded = main.expandedPane ? model.panesOf(main.root).find((p) => p.id === main.expandedPane) : null;
  return computeLayout(expanded ?? main.root, ui.area);
}

export function contentRect(pane: Rect): Rect {
  const header = ui.focusMode ? PANE_BORDER : PANE_HEADER;
  return {
    x: pane.x + PANE_BORDER,
    y: pane.y + header,
    width: Math.max(0, pane.width - PANE_BORDER * 2),
    height: Math.max(0, pane.height - header - PANE_BORDER),
  };
}

export function visibleViews(): bridge.ViewSpec[] {
  ui.viewEpoch; // dependencia reactiva
  const main = visibleMain();
  if (!ui.ready || ui.covered || ui.home || !main || ui.area.width <= 0) return [];
  const panes = model.panesOf(main.root);
  const k = ui.dpr;
  return visibleLayout().panes.flatMap((box) => {
    const id = panes.find((p) => p.id === box.id)?.active;
    const c = id ? app.conversations[id] : null;
    if (!c || ui.waitingRemote[c.id]) return [];
    const r = contentRect(box.rect);
    if (r.width < 1 || r.height < 1) return [];
    return [{ id: c.id, url: c.url, zoom: c.zoom, rect: { x: r.x * k, y: r.y * k, width: r.width * k, height: r.height * k } }];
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
  return model.activeConversation(app);
}

// ---------- Conversaciones ----------

/** Sin `paneId` crea una pestaña principal; con él, una pestaña interna de ese panel. */
export function newTab(providerId = app.settings.defaultProvider, paneId?: string, url?: string) {
  reveal();
  const c = model.addConversation(app, { providerId, paneId, url });
  // El destino elegido queda activo, se llegue por clic, teclado o menú.
  if (c && paneId) model.focusPane(app, paneId);
  if (c && !url && providerId === "claude-code") connectRemote(c.id);
  focusActiveView();
}

/** Nueva conversación en una división del panel activo. */
export function newInSplit(providerId: string, side: Side) {
  const main = model.activeMain(model.activeWorkspace(app));
  if (!main) return newTab(providerId);
  const pane = split(model.activePane(main).id, side);
  if (pane) newTab(providerId, pane.id);
}

/** Añade un panel al lateral de un mosaico; si no cabe, entra como pestaña interna. */
export function addToMosaic(mainId: string, providerId: string) {
  const found = model.locateMain(app, mainId);
  if (!found) return;
  model.activateMain(app, mainId);
  const main = found.main;
  const probe = $state.snapshot(app) as AppState;
  const pane = model.splitPane(probe, main.activePane, "right");
  const roomy = !!pane && (ui.area.width <= 0 || fits(model.locateMain(probe, mainId)!.main.root, ui.area));
  if (!roomy) return newTab(providerId, main.activePane);
  newTab(providerId, model.activePane(main).id);
  const c = model.activePane(main).tabs.at(-1)!;
  model.move(app, { kind: "conversation", id: c }, { kind: "edge", mainId, side: "right" });
  activate(c);
}

/** Lateral por el que combinar con otra pestaña: a la derecha y, si no cabe, debajo. */
export function combineSide(source: DropSource, mainId: string): "right" | "bottom" {
  const right = simulate(source, { kind: "edge", mainId, side: "right" });
  if (!right?.tooSmall) return "right";
  return simulate(source, { kind: "edge", mainId, side: "bottom" })?.tooSmall === false ? "bottom" : "right";
}

export const combine = (source: DropSource, mainId: string) =>
  move(source, { kind: "edge", mainId, side: combineSide(source, mainId) });

/** Sin forma: la creación rápida de dos columnas. */
export function newMosaic(shape?: Shape) {
  if (shape !== undefined && ui.area.width > 0 && !fits(model.treeFrom(shape), ui.area)) {
    return toast("Esa distribución no cabe: agranda la ventana u oculta la barra lateral.");
  }
  reveal();
  if (shape === undefined) model.newMosaic(app);
  else model.newFromShape(app, shape);
  focusActiveView();
}

export function applyShape(mainId: string, shape: Shape) {
  const probe = $state.snapshot(app) as AppState;
  if (!model.applyShape(probe, mainId, shape)) return;
  if (ui.area.width > 0 && !fits(model.locateMain(probe, mainId)!.main.root, ui.area)) {
    return toast("Esa distribución no cabe: agranda la ventana u oculta la barra lateral.");
  }
  reveal();
  model.applyShape(app, mainId, shape);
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
  const tab = app.conversations[tabId];
  if (!tab) return;
  const { sessionUrl, envUrl } = ui.remote ?? {};
  const taken = Object.values(app.conversations).some((t) => t.id !== tabId && t.url === sessionUrl);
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

export function activate(id: string) {
  reveal();
  model.activate(app, id);
  focusActiveView();
}

export function activateMain(id: string) {
  reveal();
  model.activateMain(app, id);
  focusActiveView();
}

function discardView(id: string) {
  delete runtime[id];
  bridge.viewClose(id).catch(report);
}

/** Cerrar con una descarga en marcha pide confirmación. */
function guardDownloads(ids: string[], run: () => void, force: boolean) {
  if (force || !ids.some((id) => rt(id).downloads > 0)) return run();
  ui.dialog = {
    kind: "confirm",
    title: "Hay una descarga en curso",
    message: "Si cierras, la descarga puede cancelarse.",
    confirm: "Cerrar igualmente",
    run,
  };
}

export function closeTab(id: string, force = false) {
  if (!app.conversations[id]) return;
  guardDownloads([id], () => {
    model.closeConversation(app, id);
    discardView(id);
    toast("Conversación cerrada", { label: "Deshacer", run: () => reopen(0) });
    focusActiveView();
  }, force);
}

export function closeMain(mainId: string, force = false) {
  const main = model.locateMain(app, mainId)?.main;
  if (!main) return;
  const ids = model.conversationsOf(main.root);
  guardDownloads(ids, () => {
    model.closeMain(app, mainId).forEach(discardView);
    if (ids.length) toast(ids.length === 1 ? "Conversación cerrada" : `Mosaico cerrado (${ids.length} conversaciones)`, { label: "Deshacer", run: () => reopen(0) });
    focusActiveView();
  }, force);
}

/** Cierra las demás pestañas principales sin fijar del espacio. */
export function closeOtherMains(mainId: string) {
  const found = model.locateMain(app, mainId);
  if (!found) return;
  const others = found.workspace.tabs.filter((t) => t.id !== mainId && !t.pinned);
  guardDownloads(others.flatMap((t) => model.conversationsOf(t.root)), () => {
    model.activateMain(app, mainId);
    const ids = others.map((t) => t.id).flatMap((id) => model.closeMain(app, id));
    ids.forEach(discardView);
    if (ids.length) toast(ids.length === 1 ? "1 conversación cerrada" : `${ids.length} conversaciones cerradas`);
    focusActiveView();
  }, false);
}

export function copyLink(tabId: string) {
  const tab = app.conversations[tabId];
  if (tab) bridge.copyText(tab.url).then(() => toast("Enlace copiado"), report);
}

export function switchWorkspace(id: string) {
  app.activeWorkspace = id;
  reveal();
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
  reveal();
  if (!model.reopen(app, index)) toast("No hay nada que recuperar.");
  focusActiveView();
}

/** Libera la memoria de una pestaña sin cerrarla; se recarga al volver a ella. */
export function unload(tabId: string) {
  if (visibleViews().some((v) => v.id === tabId)) return toast("Cambia a otra pestaña antes de liberar su memoria.");
  discardView(tabId);
}

export function navigate(tabId: string, input: string) {
  const url = normalizeUrl(input);
  if (!url) return toast("Dirección no válida: solo se admiten páginas web (http/https).");
  app.conversations[tabId].url = url;
  bridge.viewNavigate(tabId, url).catch(report);
  focusActiveView();
}

export function tabAction(tabId: string, action: string) {
  if (action === "reload" && !rt(tabId).loaded) return void (ui.viewEpoch += 1);
  bridge.viewAction(tabId, action).catch(report);
}

export function openInBrowser(tabId: string) {
  const tab = app.conversations[tabId];
  if (tab) bridge.openExternal(tab.url).catch(report);
}

// ---------- Paneles, mosaicos y espacios ----------

export function split(paneId: string, side: Side) {
  const main = model.locatePane(app, paneId)?.main;
  if (!main) return null;
  const box = visibleLayout().panes.find((p) => p.id === paneId);
  if (main.expandedPane) main.expandedPane = null;
  else if (box && !canSplit(box.rect, side === "left" || side === "right" ? "row" : "column")) {
    toast("No hay sitio para otro panel aquí: agranda la ventana u oculta la barra lateral.");
    return null;
  }
  return model.splitPane(app, paneId, side);
}

export function closePane(paneId: string) {
  model.closePane(app, paneId);
  focusActiveView();
}

/** Pestaña principal en la que terminaría lo que se suelta. */
function destinationMain(state: AppState, destination: model.Destination): MainTab | null {
  if (destination.kind === "edge") return model.locateMain(state, destination.mainId)?.main ?? null;
  if (destination.kind === "list") return null;
  return model.locatePane(state, destination.paneId)?.main ?? null;
}

const apply = (state: AppState, source: DropSource, destination: model.Destination) =>
  source.kind === "provider" ? !!model.createAt(state, source.id, destination) : model.move(state, source, destination);

/** Aplica el movimiento a una copia: sirve de previsualización y de comprobación previa. */
export function simulate(source: DropSource, destination: model.Destination) {
  const copy = $state.snapshot(app) as AppState;
  const before = destinationMain($state.snapshot(app) as AppState, destination);
  if (!apply(copy, source, destination)) return null;
  const main = destinationMain(copy, destination);
  // No se admite dejar paneles por debajo del tamaño usable (salvo que ya lo estuvieran).
  const tooSmall = !!main && ui.area.width > 0 && !fits(main.root, ui.area) && (!before || fits(before.root, ui.area));
  return { state: copy, main, tooSmall };
}

/** Conversación que debe quedar a la vista tras mover `source`. */
function leadOf(source: model.Source): string | null {
  if (source.kind === "conversation") return source.id;
  const node = source.kind === "pane" ? model.locatePane(app, source.id)?.pane : model.locateMain(app, source.id)?.main.root;
  if (!node) return null;
  const main = source.kind === "main" ? model.locateMain(app, source.id)!.main : null;
  return (main ? model.activePane(main).active : null) ?? model.conversationsOf(node)[0] ?? null;
}

const NO_ROOM = "No caben tantos paneles aquí: agranda la ventana u oculta la barra lateral.";

/** `reveal`: mostrar el resultado. Reordenar o enviar a otro espacio no cambia lo que se ve. */
export function move(source: DropSource, destination: model.Destination, show = true) {
  const plan = simulate(source, destination);
  if (!plan) return false;
  if (plan.tooSmall) {
    toast(NO_ROOM);
    return false;
  }
  if (source.kind === "provider") {
    // La conversación nace directamente en el destino.
    const c = model.createAt(app, source.id, destination);
    if (!c) return false;
    if (source.id === "claude-code") connectRemote(c.id);
    if (show) activate(c.id);
    else focusActiveView();
    return true;
  }
  const lead = leadOf(source);
  model.move(app, source, destination);
  if (show && lead) {
    ui.home = false;
    model.activate(app, lead);
  }
  focusActiveView();
  return true;
}

/** Envía una conversación, panel o mosaico a otro espacio sin cerrarlo ni cambiar de vista. */
export function sendToWorkspace(source: DropSource, workspaceId: string) {
  const target = app.workspaces.find((w) => w.id === workspaceId);
  if (target && move(source, { kind: "list", workspaceId }, false)) {
    toast(source.kind === "provider" ? `Abierta en «${target.name}»` : `Movido a «${target.name}»`, { label: "Ir", run: () => switchWorkspace(workspaceId) });
  }
}

export const conversationCount = (workspaceId: string) =>
  app.workspaces.find((w) => w.id === workspaceId)?.tabs.reduce((n, t) => n + model.conversationsOf(t.root).length, 0) ?? 0;

const plural = (n: number) => (n === 1 ? "1 conversación" : `${n} conversaciones`);

export function closeUnpinned(workspaceId: string) {
  const workspace = app.workspaces.find((w) => w.id === workspaceId);
  if (!workspace) return;
  const ids = workspace.tabs.filter((t) => !t.pinned).flatMap((t) => model.conversationsOf(t.root));
  if (!ids.length) return toast("No hay conversaciones sin fijar.");
  const lost = ids.length > model.MAX_CLOSED ? ` Solo se podrán recuperar las últimas ${model.MAX_CLOSED} entradas.` : "";
  ui.dialog = {
    kind: "confirm",
    title: `Cerrar ${plural(ids.length)} de «${workspace.name}»`,
    message: `Las fijadas se conservan.${lost}`,
    confirm: "Cerrar",
    run: () =>
      guardDownloads(ids, () => {
        model.closeUnpinned(app, workspaceId).forEach(discardView);
        focusActiveView();
      }, false),
  };
}

export function removeWorkspace(id: string) {
  if (!app.workspaces.some((w) => w.id === id)) return;
  if (app.workspaces.length === 1) return toast("Debe existir al menos un espacio.");
  ui.dialog = { kind: "removeWorkspace", id };
}

/** Con `moveTo` traslada el contenido; sin él lo cierra (avisando si hay descargas). */
export function deleteWorkspace(id: string, moveTo?: string) {
  const ids = app.workspaces.find((w) => w.id === id)?.tabs.flatMap((t) => model.conversationsOf(t.root)) ?? [];
  const run = () => {
    model.deleteWorkspace(app, id, moveTo).forEach(discardView);
    focusActiveView();
  };
  if (moveTo) run();
  else guardDownloads(ids, run, false);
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
      Object.keys(app.conversations).forEach(discardView);
      Object.assign(app, model.createState());
      reveal();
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
  if (action === "search" || action === "settings") {
    return ui.overlay === action ? closeOverlay() : openOverlay(action);
  }
  if (ui.overlay) closeOverlay();
  // Cualquier acción sobre la superficie sale de la pantalla de inicio.
  if (action !== "toggleSidebar") ui.home = false;
  const main = model.activeMain(model.activeWorkspace(app));
  const pane = main ? model.activePane(main) : null;
  const position = /^tab([1-9])$/.exec(action);
  if (position) {
    model.selectMain(app, Number(position[1]) - 1);
    return focusActiveView();
  }
  switch (action) {
    case "newTab": return newTab();
    case "closeTab":
      // Las fijadas no se cierran con el teclado. Un panel vacío se quita.
      if (!main || main.pinned) return;
      if (pane!.active) return closeTab(pane!.active);
      if (model.panesOf(main.root).length > 1) return closePane(pane!.id);
      return closeMain(main.id);
    case "reopenTab": return reopen();
    case "nextTab": model.cycleTab(app, 1); break;
    case "prevTab": model.cycleTab(app, -1); break;
    case "nextInner": model.cycleInner(app, 1); break;
    case "prevInner": model.cycleInner(app, -1); break;
    case "toggleSidebar":
      if (ui.focusMode) ui.focusMode = false;
      else app.sidebar.visible = !app.sidebar.visible;
      return;
    case "focusMode": ui.focusMode = !ui.focusMode; break;
    case "showAddress":
      if (!pane?.active) return;
      ui.focusMode = false;
      ui.addressPane = pane.id;
      bridge.shellFocus().catch(report);
      return;
    case "splitRight":
    case "splitDown":
      if (pane) split(pane.id, action === "splitRight" ? "right" : "bottom");
      else newMosaic();
      return;
    case "expandPane": if (main) model.toggleExpand(main, pane!.id); break;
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
  const tab = app.conversations[id];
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
      if (value && visibleViews().some((v) => v.id === id)) toast("No se pudo cargar la página", { label: "Reintentar", run: () => tabAction(id, "reload") });
      break;
    case "history": Object.assign(state, { canBack: (value as { back: boolean }).back, canForward: (value as { forward: boolean }).forward }); break;
    case "audio": state.audio = value === true; break;
    case "downloads": state.downloads = Number(value); break;
    case "suspended": state.suspended = value === true; break;
    case "suspendSkipped": state.hiddenSince = Date.now(); break;
    case "focus": {
      const found = model.locate(app, id);
      if (found) found.main.activePane = found.pane.id;
      break;
    }
    case "newTab": {
      const found = model.locate(app, id);
      if (!found) break;
      const shown = model.activeConversation(app) === id;
      // En un mosaico el enlace se queda en su panel; si no, va a una pestaña principal contigua.
      const where = model.isMosaic(found.main)
        ? { paneId: found.pane.id, index: found.index + 1 }
        : { workspaceId: found.workspace.id, mainIndex: found.workspace.tabs.indexOf(found.main) + 1 };
      const created = model.addConversation(app, { providerId: tab.providerId, url: String(value), activate: shown, ...where });
      if (created && !shown) break;
      focusActiveView();
      break;
    }
    case "shortcut": {
      const found = model.locate(app, id);
      if (found) found.main.activePane = found.pane.id;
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
    const tab = app.conversations[id];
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
      let problem = false;
      try {
        const { state, issues } = model.readState(JSON.parse(data));
        problem = issues.length > 0;
        if (problem) console.warn("Estado reparado:", issues);
        if (state.settings.startup === "fresh") model.startFresh(state);
        Object.assign(app, state);
      } catch (error) {
        problem = true;
        console.error(error);
      }
      // Antes de que nada se sobrescriba, el archivo tal como estaba queda aparte.
      if (problem) {
        await bridge.statePreserve();
        toast("Parte de la configuración no se pudo leer: se ha guardado una copia del archivo original.");
      }
    }
    if (source === "backup") toast("La configuración estaba dañada: se ha recuperado la copia anterior.");
    ui.ready = true;
  } catch (error) {
    // Sin poder leer o resguardar el estado no se arranca encima: así no se sobrescribe.
    ui.loadError = String(error);
    return;
  }
  // Una pestaña restaurada de una sesión del PC necesita el servidor en marcha.
  if (Object.values(app.conversations).some((t) => t.url.startsWith("https://claude.ai/code/session_"))) ensureRemote();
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

/** Reordena los accesos rápidos cambiando el orden de proveedores. */
export function placeProvider(id: string, overId: string, after: boolean) {
  if (id === overId) return;
  const ids = allProvidersOrdered().map((p) => p.id).filter((p) => p !== id);
  ids.splice(ids.indexOf(overId) + (after ? 1 : 0), 0, id);
  app.settings.providerOrder = ids;
}

export function rememberAction(key: string) {
  app.settings.recentActions = [key, ...app.settings.recentActions.filter((k) => k !== key)].slice(0, 4);
}
