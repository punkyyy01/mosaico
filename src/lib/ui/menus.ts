// Menús nativos: se dibujan por encima de las vistas web sin tener que ocultarlas.
import { Menu, type MenuOptions } from "@tauri-apps/api/menu";
import * as model from "../core/model";
import type { MainTab } from "../core/types";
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

const short = (text: string) => (text.length > 40 ? `${text.slice(0, 39)}…` : text);
const nameOf = (main: MainTab) => short(model.mainTitle(app, main));

const providerItems = (run: (id: string) => void): Items =>
  store.providers().map((p) => ({ text: p.name, action: () => run(p.id) }));

export const providerMenu = (paneId?: string) =>
  popup([
    ...providerItems((id) => store.newTab(id, paneId)),
    separator,
    { text: "Gestionar proveedores…", action: () => store.openOverlay("settings", "providers") },
  ]);

export function favoriteMenu(providerId: string) {
  const main = model.activeMain(model.activeWorkspace(app));
  return popup([
    { text: "Nueva pestaña principal", action: () => store.newTab(providerId) },
    { text: "Pestaña interna en el panel actual", enabled: !!main, action: () => main && store.newTab(providerId, model.activePane(main).id) },
    { text: "En una división a la derecha", enabled: !!main, action: () => store.newInSplit(providerId, "right") },
    { text: "En una división abajo", enabled: !!main, action: () => store.newInSplit(providerId, "bottom") },
  ]);
}

const workspaceTargets = (source: model.Source, own: string): Items[number] => ({
  text: "Mover a espacio",
  enabled: app.workspaces.length > 1,
  items: app.workspaces.filter((w) => w.id !== own).map((w) => ({ text: w.name, action: () => store.move(source, { kind: "list", workspaceId: w.id }, false) })),
});

/** Enlace, recarga y memoria de una conversación. */
function pageItems(id: string): Items {
  const c = app.conversations[id];
  const state = store.rt(id);
  const shown = store.visibleViews().some((v) => v.id === id);
  return [
    { text: "Copiar enlace", action: () => store.copyLink(id) },
    { text: "Abrir en el navegador", action: () => store.openInBrowser(id) },
    { text: "Recargar", enabled: state.loaded, action: () => store.tabAction(id, "reload") },
    { text: "No suspender nunca", checked: c.neverSuspend, action: () => (c.neverSuspend = !c.neverSuspend) },
    { text: "Liberar memoria", enabled: state.loaded && !shown, action: () => store.unload(id) },
  ];
}

const rename = (id: string) => () => (ui.renaming = id);

/** Menú de una conversación: individual o dentro de un mosaico. */
export function conversationMenu(id: string) {
  const found = model.locate(app, id);
  if (!found) return;
  return model.isMosaic(found.main) ? popup(memberItems(id)) : popup(singleItems(found.main, id));
}

/** Menú de una pestaña principal. */
export function mainMenu(mainId: string) {
  const found = model.locateMain(app, mainId);
  if (!found) return;
  const ids = model.conversationsOf(found.main.root);
  return popup(ids.length === 1 ? singleItems(found.main, ids[0]) : mosaicItems(found.main));
}

const otherMains = (main: MainTab) => model.locateMain(app, main.id)!.workspace.tabs.filter((t) => t.id !== main.id);

function singleItems(main: MainTab, id: string): Items {
  const c = app.conversations[id];
  const { workspace } = model.locateMain(app, main.id)!;
  const source = { kind: "main", id: main.id } as const;
  const others = otherMains(main);
  const mosaics = others.filter(model.isMosaic);
  const split = (side: "right" | "bottom") => () => {
    store.activate(id);
    store.split(model.locate(app, id)!.pane.id, side);
  };
  return [
    { text: "Renombrar", action: rename(id) },
    ...(c.customTitle ? [{ text: "Usar título automático", action: () => (c.customTitle = null) }] : []),
    { text: main.pinned ? "Desfijar" : "Fijar", action: () => model.togglePin(app, main.id) },
    { text: "Duplicar", action: () => model.duplicateConversation(app, id) },
    separator,
    {
      text: "Combinar con",
      enabled: others.length > 0,
      items: others.map((t) => ({ text: nameOf(t), action: () => store.combine(source, t.id) })),
    },
    {
      text: "Mover a mosaico",
      enabled: mosaics.length > 0,
      items: mosaics.map((t) => ({ text: nameOf(t), items: intoMosaic(source, t) })),
    },
    workspaceTargets(source, workspace.id),
    { text: "Dividir a la derecha", action: split("right") },
    { text: "Dividir abajo", action: split("bottom") },
    separator,
    ...pageItems(id),
    separator,
    { text: "Cerrar", action: () => store.closeMain(main.id) },
    { text: "Cerrar las demás", enabled: others.some((t) => !t.pinned), action: () => store.closeOtherMains(main.id) },
    { text: "Recuperar lo último cerrado", enabled: app.closed.length > 0, action: () => store.reopen() },
  ];
}

/** Destinos dentro de un mosaico: panel nuevo en un lateral o pestaña en uno existente. */
function intoMosaic(source: model.Source, target: MainTab): Items {
  const panes = model.panesOf(target.root).filter((p) => p.active);
  return [
    { text: "Panel nuevo a la derecha", action: () => store.move(source, { kind: "edge", mainId: target.id, side: "right" }) },
    { text: "Panel nuevo abajo", action: () => store.move(source, { kind: "edge", mainId: target.id, side: "bottom" }) },
    separator,
    ...panes.map((p) => ({
      text: `En el panel de ${short(model.title(app, app.conversations[p.active!]))}`,
      action: () => store.move(source, { kind: "tabs", paneId: p.id }),
    })),
  ];
}

function memberItems(id: string): Items {
  const { workspace, main, pane } = model.locate(app, id)!;
  const c = app.conversations[id];
  const source = { kind: "conversation", id } as const;
  const panes = model.panesOf(main.root).filter((p) => p.id !== pane.id);
  const mosaics = otherMains(main).filter(model.isMosaic);
  const singles = otherMains(main).filter((t) => !model.isMosaic(t));
  const divide = (zone: "right" | "bottom") => () => {
    if (pane.tabs.length > 1) store.move(source, { kind: "pane", paneId: pane.id, zone });
    else {
      store.activate(id);
      store.split(pane.id, zone);
    }
  };
  return [
    { text: "Activar", action: () => store.activate(id) },
    {
      text: main.expandedPane === pane.id ? "Restaurar distribución" : "Ver sola (temporalmente)",
      enabled: model.panesOf(main.root).length > 1,
      action: () => { store.activate(id); model.toggleExpand(main, pane.id); },
    },
    { text: "Extraer como pestaña independiente", action: () => model.extract(app, id) && store.focusActiveView() },
    separator,
    { text: "Renombrar", action: rename(id) },
    ...(c.customTitle ? [{ text: "Usar título automático", action: () => (c.customTitle = null) }] : []),
    { text: "Duplicar", action: () => model.duplicateConversation(app, id) },
    {
      text: "Mover a otro panel",
      enabled: panes.length > 0,
      items: panes.map((p) => ({
        text: p.active ? short(model.title(app, app.conversations[p.active])) : "Panel vacío",
        action: () => store.move(source, { kind: "tabs", paneId: p.id }),
      })),
    },
    {
      text: "Mover a otro mosaico",
      enabled: mosaics.length + singles.length > 0,
      items: [
        ...mosaics.map((t) => ({ text: nameOf(t), items: intoMosaic(source, t) })),
        ...singles.map((t) => ({ text: `Combinar con ${nameOf(t)}`, action: () => store.combine(source, t.id) })),
      ],
    },
    workspaceTargets(source, workspace.id),
    { text: "Dividir a la derecha", action: divide("right") },
    { text: "Dividir abajo", action: divide("bottom") },
    separator,
    ...pageItems(id),
    separator,
    { text: "Cerrar conversación", action: () => store.closeTab(id) },
  ];
}

const PRESETS: [model.Preset, string][] = [
  ["columns", "Columnas"],
  ["rows", "Filas"],
  ["grid", "Cuadrícula"],
  ["mainLeft", "Una grande a la izquierda"],
  ["mainTop", "Una grande arriba"],
];

function mosaicItems(main: MainTab): Items {
  const { workspace } = model.locateMain(app, main.id)!;
  const source = { kind: "main", id: main.id } as const;
  const others = otherMains(main);
  const count = model.conversationsOf(main.root).length;
  return [
    { text: "Renombrar", action: rename(main.id) },
    ...(main.name ? [{ text: "Usar nombre automático", action: () => (main.name = null) }] : []),
    { text: main.pinned ? "Desfijar" : "Fijar", action: () => model.togglePin(app, main.id) },
    { text: "Duplicar", action: () => model.duplicateMain(app, main.id) },
    separator,
    { text: "Añadir conversación", items: providerItems((id) => store.addToMosaic(main.id, id)) },
    {
      text: "Combinar con",
      enabled: others.length > 0,
      items: others.map((t) => ({ text: nameOf(t), action: () => store.combine(source, t.id) })),
    },
    {
      text: "Cambiar distribución",
      items: PRESETS.map(([preset, text]) => ({ text, action: () => { store.activateMain(main.id); model.arrange(app, main.id, preset); } })),
    },
    { text: "Equilibrar tamaños", enabled: count > 1, action: () => model.balance(main.root) },
    { text: "Desagrupar (no cierra nada)", action: () => model.ungroup(app, main.id) && store.focusActiveView() },
    workspaceTargets(source, workspace.id),
    separator,
    { text: `Cerrar mosaico (${count} conversaciones)`, action: () => store.closeMain(main.id) },
    { text: "Cerrar las demás", enabled: others.some((t) => !t.pinned), action: () => store.closeOtherMains(main.id) },
    { text: "Recuperar lo último cerrado", enabled: app.closed.length > 0, action: () => store.reopen() },
  ];
}

export function paneMenu(paneId: string) {
  const found = model.locatePane(app, paneId);
  if (!found) return;
  const { main, pane } = found;
  const id = pane.active;
  const panes = model.panesOf(main.root);
  const others = panes.filter((p) => p.id !== paneId);
  const state = id ? store.rt(id) : null;
  const loaded = !!state?.loaded;
  const act = (action: string) => () => id && store.tabAction(id, action);
  const source = { kind: "pane", id: paneId } as const;
  return popup([
    { text: "Atrás", enabled: !!state?.canBack, action: act("back") },
    { text: "Adelante", enabled: !!state?.canForward, action: act("forward") },
    { text: state?.loading ? "Detener" : "Recargar", enabled: !!id, action: act(state?.loading ? "stop" : "reload") },
    { text: "Ver o editar la dirección", enabled: !!id, action: () => { model.focusPane(app, paneId); store.runAction("showAddress"); } },
    { text: "Copiar enlace", enabled: !!id, action: () => id && store.copyLink(id) },
    { text: "Abrir en el navegador", enabled: !!id, action: () => id && store.openInBrowser(id) },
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
    { text: "Nueva pestaña en este panel", items: providerItems((p) => store.newTab(p, paneId)) },
    { text: "Dividir a la derecha", action: () => store.split(paneId, "right") },
    { text: "Dividir abajo", action: () => store.split(paneId, "bottom") },
    {
      text: "Intercambiar con",
      enabled: others.length > 0,
      items: others.map((p) => ({
        text: p.active ? short(model.title(app, app.conversations[p.active])) : "Panel vacío",
        action: () => store.move(source, { kind: "swap", paneId: p.id }, false),
      })),
    },
    {
      text: "Extraer panel como pestaña independiente",
      enabled: panes.length > 1 && !!id,
      action: () => {
        const at = model.locateMain(app, main.id)!;
        store.move(source, { kind: "list", workspaceId: at.workspace.id, index: at.index + 1 });
      },
    },
    { text: main.expandedPane ? "Restaurar distribución" : "Expandir panel", enabled: panes.length > 1, action: () => model.toggleExpand(main, paneId) },
    { text: "Cerrar panel (conserva las conversaciones)", enabled: panes.length > 1, action: () => store.closePane(paneId) },
    separator,
    { text: "Cerrar conversación", enabled: !!id, action: () => id && store.closeTab(id) },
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

export function closedLabel(item: (typeof app.closed)[number]): string {
  if (item.kind === "mosaic") {
    const records = Object.fromEntries(item.conversations.map((c) => [c.id, c]));
    return `${short(model.mainTitle(app, item.main, records))}  ·  mosaico de ${item.conversations.length}`;
  }
  return `${short(model.title(app, item.conversation))}  ·  ${store.provider(item.conversation.providerId).name}`;
}

export function closedMenu() {
  return popup(
    app.closed.length
      ? app.closed.slice(0, 12).map((c, index) => ({ text: closedLabel(c), action: () => store.reopen(index) }))
      : [{ text: "No hay nada cerrado", enabled: false }],
  );
}
