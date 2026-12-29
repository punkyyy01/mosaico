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

export const providerMenu = (paneId?: string) => popup(providerItems((id) => store.newTab(id, paneId)));

export function tabMenu(tabId: string) {
  const tab = app.tabs[tabId];
  const found = model.locateTab(app, tabId);
  if (!tab || !found) return;
  const others = model.panesOf(found.workspace.root).filter((p) => p.id !== found.pane.id);
  const state = store.rt(tabId);
  const items: Items = [
    { text: "Renombrar", action: () => { store.activate(tabId); ui.renaming = tabId; } },
    ...(tab.customTitle ? [{ text: "Usar título automático", action: () => (tab.customTitle = null) }] : []),
    { text: "Duplicar", action: () => model.duplicateTab(app, tabId) },
    { text: tab.pinned ? "Desfijar" : "Fijar", action: () => model.togglePin(app, tabId) },
    { text: tab.neverSuspend ? "Permitir suspensión" : "No suspender nunca", action: () => (tab.neverSuspend = !tab.neverSuspend) },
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
      enabled: others.length > 0,
      items: others.map((p, i) => ({
        text: p.active ? model.tabTitle(app, app.tabs[p.active]).slice(0, 40) : `Panel vacío ${i + 1}`,
        action: () => model.moveTab(app, tabId, p.id),
      })),
    },
    {
      text: "Abrir en un panel a la derecha",
      action: () => {
        const pane = store.split(found.pane.id, "row");
        if (pane) model.moveTab(app, tabId, pane.id);
      },
    },
    separator,
    { text: "Recargar", enabled: state.loaded, action: () => store.tabAction(tabId, "reload") },
    { text: "Abrir en el navegador predeterminado", action: () => store.openInBrowser(tabId) },
    { text: "Liberar memoria", enabled: state.loaded && found.pane.active !== tabId, action: () => store.unload(tabId) },
    separator,
    { text: "Cerrar", action: () => store.closeTab(tabId) },
  ];
  return popup(items);
}

export function paneMenu(paneId: string) {
  const found = model.locatePane(app, paneId);
  if (!found) return;
  const tabId = found.pane.active;
  const panes = model.panesOf(found.workspace.root);
  const next = panes[(panes.findIndex((p) => p.id === paneId) + 1) % panes.length];
  const loaded = !!tabId && store.rt(tabId).loaded;
  const act = (action: string) => () => tabId && store.tabAction(tabId, action);
  return popup([
    { text: "Dividir a la derecha", action: () => store.split(paneId, "row") },
    { text: "Dividir a la izquierda", action: () => store.split(paneId, "row", true) },
    { text: "Dividir abajo", action: () => store.split(paneId, "column") },
    { text: "Dividir arriba", action: () => store.split(paneId, "column", true) },
    { text: "Intercambiar con el panel siguiente", enabled: panes.length > 1, action: () => model.swapPanes(app, paneId, next.id) },
    { text: "Cerrar panel (conserva las pestañas)", enabled: panes.length > 1, action: () => store.closePane(paneId) },
    separator,
    { text: "Acercar", enabled: loaded, action: act("zoomIn") },
    { text: "Alejar", enabled: loaded, action: act("zoomOut") },
    { text: "Zoom 100 %", enabled: loaded, action: act("zoomReset") },
    { text: "Imprimir…", enabled: loaded, action: act("print") },
  ]);
}

export function workspaceMenu(id: string) {
  const index = app.workspaces.findIndex((w) => w.id === id);
  return popup([
    { text: "Editar (nombre, color, icono)", action: () => (ui.dialog = { kind: "workspace", id }) },
    { text: "Subir", enabled: index > 0, action: () => model.moveWorkspace(app, id, index - 1) },
    { text: "Bajar", enabled: index < app.workspaces.length - 1, action: () => model.moveWorkspace(app, id, index + 1) },
    separator,
    { text: "Eliminar", enabled: app.workspaces.length > 1, action: () => store.removeWorkspace(id) },
  ]);
}
