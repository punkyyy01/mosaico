// Menús nativos: se dibujan por encima de las vistas web sin tener que ocultarlas.
import { Menu, type MenuOptions } from "@tauri-apps/api/menu";
import * as model from "../core/model";
import * as store from "../state/store.svelte";
import { app, ui } from "../state/store.svelte";

type Items = NonNullable<MenuOptions["items"]>;
const separator = { item: "Separator" } as const;
let current: Menu | null = null;

async function popup(items: Items) {
  try {
    await current?.close();
    current = await Menu.new({ items });
    await current.popup();
  } catch (error) {
    store.toast(String(error));
  }
}

const providerItems = (run: (id: string) => void): Items =>
  store.providers().map((p) => ({ text: p.name, action: () => run(p.id) }));

export const providerMenu = (paneId?: string) =>
  popup([
    ...providerItems((id) => store.newTab(id, paneId)),
    separator,
    { text: "Gestionar proveedores…", action: () => store.openOverlay("settings", "providers") },
  ]);

export function tabMenu(tabId: string) {
  const tab = app.tabs[tabId];
  const found = model.locateTab(app, tabId);
  if (!tab || !found) return;
  const others = model.panesOf(found.workspace.root).filter((p) => p.id !== found.pane.id);
  const state = store.rt(tabId);
  const closable = found.pane.tabs.filter((id) => id !== tabId && !app.tabs[id].pinned).length;
  const items: Items = [
    { text: "Renombrar", action: () => { store.activate(tabId); ui.renaming = tabId; } },
    ...(tab.customTitle ? [{ text: "Usar título automático", action: () => (tab.customTitle = null) }] : []),
    { text: "Duplicar", action: () => model.duplicateTab(app, tabId) },
    { text: tab.pinned ? "Desfijar" : "Fijar", action: () => model.togglePin(app, tabId) },
    separator,
    {
      text: "Mover a espacio",
      enabled: app.workspaces.length > 1,
      items: app.workspaces.filter((w) => w.id !== found.workspace.id).map((w) => ({
        text: w.name,
        action: () => model.moveTabToWorkspace(app, tabId, w.id),
      })),
    },
    {
      text: "Mover a panel",
      items: [
        ...others.map((p, i) => ({
          text: p.active ? model.tabTitle(app, app.tabs[p.active]).slice(0, 40) : `Panel vacío ${i + 1}`,
          action: () => model.moveTab(app, tabId, p.id),
        })),
        ...(others.length ? [separator] : []),
        { text: "Nuevo panel a la derecha", action: () => moveToNewPane(tabId, "row") },
        { text: "Nuevo panel abajo", action: () => moveToNewPane(tabId, "column") },
      ],
    },
    separator,
    { text: "Copiar enlace", action: () => store.copyLink(tabId) },
    { text: "Abrir en el navegador", action: () => store.openInBrowser(tabId) },
    { text: "Recargar", enabled: state.loaded, action: () => store.tabAction(tabId, "reload") },
    { text: "No suspender nunca", checked: tab.neverSuspend, action: () => (tab.neverSuspend = !tab.neverSuspend) },
    { text: "Liberar memoria", enabled: state.loaded && found.pane.active !== tabId, action: () => store.unload(tabId) },
    separator,
    { text: "Cerrar", action: () => store.closeTab(tabId) },
    { text: "Cerrar las demás", enabled: closable > 0, action: () => store.closeOtherTabs(tabId) },
    { text: "Recuperar pestaña cerrada", enabled: app.closed.length > 0, action: () => store.reopen() },
  ];
  return popup(items);
}

function moveToNewPane(tabId: string, dir: "row" | "column") {
  const found = model.locateTab(app, tabId);
  if (!found) return;
  store.activate(tabId);
  const pane = store.split(found.pane.id, dir);
  if (pane) model.moveTab(app, tabId, pane.id);
}

export function paneMenu(paneId: string) {
  const found = model.locatePane(app, paneId);
  if (!found) return;
  const tabId = found.pane.active;
  const panes = model.panesOf(found.workspace.root);
  const next = panes[(panes.findIndex((p) => p.id === paneId) + 1) % panes.length];
  const state = tabId ? store.rt(tabId) : null;
  const loaded = !!state?.loaded;
  const act = (action: string) => () => tabId && store.tabAction(tabId, action);
  return popup([
    { text: "Atrás", enabled: !!state?.canBack, action: act("back") },
    { text: "Adelante", enabled: !!state?.canForward, action: act("forward") },
    { text: state?.loading ? "Detener" : "Recargar", enabled: !!tabId, action: act(state?.loading ? "stop" : "reload") },
    separator,
    { text: "Ver o editar la dirección", enabled: !!tabId, action: () => { found.workspace.activePane = paneId; store.runAction("showAddress"); } },
    { text: "Copiar enlace", enabled: !!tabId, action: () => tabId && store.copyLink(tabId) },
    { text: "Abrir en el navegador", enabled: !!tabId, action: () => tabId && store.openInBrowser(tabId) },
    {
      text: "Zoom",
      enabled: loaded,
      items: [
        { text: "Acercar", action: act("zoomIn") },
        { text: "Alejar", action: act("zoomOut") },
        { text: "Restablecer al 100 %", action: act("zoomReset") },
      ],
    },
    { text: "Imprimir…", enabled: loaded, action: act("print") },
    separator,
    { text: "Dividir a la derecha", action: () => store.split(paneId, "row") },
    { text: "Dividir abajo", action: () => store.split(paneId, "column") },
    { text: "Intercambiar con el siguiente", enabled: panes.length > 1, action: () => model.swapPanes(app, paneId, next.id) },
    { text: found.workspace.expandedPane ? "Restaurar distribución" : "Expandir panel", enabled: panes.length > 1, action: () => model.toggleExpand(found.workspace, paneId) },
    { text: "Cerrar panel (conserva las pestañas)", enabled: panes.length > 1, action: () => store.closePane(paneId) },
  ]);
}

export function workspaceMenu(id: string) {
  const index = app.workspaces.findIndex((w) => w.id === id);
  return popup(workspaceItems(id, index));
}

function workspaceItems(id: string, index: number): Items {
  return [
    { text: "Editar espacio…", action: () => (ui.dialog = { kind: "workspace", id }) },
    { text: "Subir", enabled: index > 0, action: () => model.moveWorkspace(app, id, index - 1) },
    { text: "Bajar", enabled: index < app.workspaces.length - 1, action: () => model.moveWorkspace(app, id, index + 1) },
    { text: "Eliminar…", enabled: app.workspaces.length > 1, action: () => store.removeWorkspace(id) },
  ];
}

export function workspaceSwitcher() {
  const id = app.activeWorkspace;
  return popup([
    ...app.workspaces.map((w) => ({ text: `${w.icon}  ${w.name}`, checked: w.id === id, action: () => store.switchWorkspace(w.id) })),
    separator,
    { text: "Nuevo espacio…", action: () => (ui.dialog = { kind: "workspace", id: null }) },
    { text: "Este espacio", items: workspaceItems(id, app.workspaces.findIndex((w) => w.id === id)) },
  ]);
}

export function closedMenu() {
  return popup(
    app.closed.length
      ? app.closed.slice(0, 12).map((c, index) => ({
          text: `${model.tabTitle(app, c.tab).slice(0, 48)}  ·  ${store.provider(c.tab.providerId).name}`,
          action: () => store.reopen(index),
        }))
      : [{ text: "No hay pestañas cerradas", enabled: false }],
  );
}
