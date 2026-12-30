// Menús nativos: se dibujan por encima de las vistas web sin tener que ocultarlas.
import { Menu, type MenuOptions } from "@tauri-apps/api/menu";
import * as model from "../core/model";
import type { MainTab, Pane } from "../core/types";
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
  const favorites = app.settings.favoriteProviders;
  const shown = store.favorites().map((p) => p.id);
  const at = shown.indexOf(providerId);
  return popup([
    { text: "Nueva pestaña principal", action: () => store.newTab(providerId) },
    { text: "Pestaña interna en el panel actual", enabled: !!main, action: () => main && store.newTab(providerId, model.activePane(main).id) },
    { text: "En una división a la derecha", enabled: !!main, action: () => store.newInSplit(providerId, "right") },
    { text: "En una división abajo", enabled: !!main, action: () => store.newInSplit(providerId, "bottom") },
    separator,
    ...(at > 0 ? [{ text: "Mover antes", action: () => store.placeProvider(providerId, shown[at - 1], false) }] : []),
    ...(at >= 0 && at < shown.length - 1 ? [{ text: "Mover después", action: () => store.placeProvider(providerId, shown[at + 1], true) }] : []),
    ...(favorites.includes(providerId) ? [{ text: "Quitar de accesos rápidos", action: () => store.toggleFavorite(providerId) }] : []),
    { text: "Ocultar la fila de accesos rápidos", action: () => (app.settings.showQuickAccess = false) },
    { text: "Gestionar accesos rápidos…", action: () => store.openOverlay("settings", "providers") },
  ]);
}

const spaceItems = (source: model.Source, own: string): Items =>
  app.workspaces
    .filter((w) => w.id !== own)
    .map((w) => ({ text: `${w.icon}  ${w.name}`, action: () => store.sendToWorkspace(source, w.id) }));

/** Une grupos de destinos en un solo submenú; sin destinos, la entrada no aparece. */
function moveMenu(...groups: Items[]): Items {
  const items = groups.filter((g) => g.length).flatMap((g, i) => (i ? [separator, ...g] : g));
  return items.length ? [{ text: "Mover a", items }] : [];
}

const paneName = (p: Pane) => (p.active ? short(model.title(app, app.conversations[p.active])) : "panel vacío");

/** A un lateral de otra pestaña principal (formando o ampliando un mosaico). */
const beside = (source: model.Source, main: MainTab): Items =>
  otherMains(main).flatMap((t): Items => [
    { text: `Junto a ${nameOf(t)}`, action: () => store.combine(source, t.id) },
    ...(model.isMosaic(t) ? [{ text: `Debajo de ${nameOf(t)}`, action: () => store.move(source, { kind: "edge", mainId: t.id, side: "bottom" }) }] : []),
  ]);

/** Como pestaña dentro de un panel concreto. */
const asTab = (source: model.Source, panes: Pane[]): Items =>
  panes.map((p) => ({ text: `Como pestaña con ${paneName(p)}`, action: () => store.move(source, { kind: "tabs", paneId: p.id }) }));

const otherPanes = (main: MainTab) => otherMains(main).flatMap((t) => model.panesOf(t.root).filter((p) => p.active));

/** Acciones poco frecuentes sobre la página, agrupadas. */
function moreItems(id: string): Items[number] {
  const c = app.conversations[id];
  const state = store.rt(id);
  const shown = store.visibleViews().some((v) => v.id === id);
  return {
    text: "Más",
    items: [
      { text: "Copiar enlace", action: () => store.copyLink(id) },
      { text: "Abrir en el navegador", action: () => store.openInBrowser(id) },
      ...(state.loaded ? [{ text: "Recargar", action: () => store.tabAction(id, "reload") }] : []),
      { text: "No suspender nunca", checked: c.neverSuspend, action: () => (c.neverSuspend = !c.neverSuspend) },
      ...(state.loaded && !shown ? [{ text: "Liberar memoria", action: () => store.unload(id) }] : []),
      ...(app.closed.length ? [separator, { text: "Recuperar lo último cerrado", action: () => store.reopen() }] : []),
    ],
  };
}

const rename = (id: string) => () => (ui.renaming = id);
const automaticTitle = (id: string): Items =>
  app.conversations[id].customTitle ? [{ text: "Usar título automático", action: () => (app.conversations[id].customTitle = null) }] : [];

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
const closeOthers = (main: MainTab): Items =>
  otherMains(main).some((t) => !t.pinned) ? [{ text: "Cerrar las demás", action: () => store.closeOtherMains(main.id) }] : [];

function singleItems(main: MainTab, id: string): Items {
  const { workspace } = model.locateMain(app, main.id)!;
  const source = { kind: "main", id: main.id } as const;
  const split = (side: "right" | "bottom") => () => {
    store.activate(id);
    store.split(model.locate(app, id)!.pane.id, side);
  };
  return [
    { text: "Renombrar", action: rename(id) },
    { text: "Duplicar", action: () => model.duplicateConversation(app, id) },
    ...moveMenu(spaceItems(source, workspace.id), beside(source, main), asTab(source, otherPanes(main))),
    { text: "Dividir a la derecha", action: split("right") },
    { text: "Dividir abajo", action: split("bottom") },
    separator,
    { text: main.pinned ? "Desfijar" : "Fijar", action: () => model.togglePin(app, main.id) },
    ...automaticTitle(id),
    moreItems(id),
    separator,
    { text: "Cerrar conversación", action: () => store.closeMain(main.id) },
    ...closeOthers(main),
  ];
}

function memberItems(id: string): Items {
  const { workspace, main, pane } = model.locate(app, id)!;
  const source = { kind: "conversation", id } as const;
  const panes = model.panesOf(main.root);
  const divide = (zone: "right" | "bottom") => () => {
    if (pane.tabs.length > 1) store.move(source, { kind: "pane", paneId: pane.id, zone });
    else {
      store.activate(id);
      store.split(pane.id, zone);
    }
  };
  return [
    { text: "Renombrar", action: rename(id) },
    { text: "Duplicar", action: () => model.duplicateConversation(app, id) },
    { text: "Separar del mosaico", action: () => model.extract(app, id) && store.focusActiveView() },
    ...moveMenu(
      spaceItems(source, workspace.id),
      asTab(source, panes.filter((p) => p.id !== pane.id)),
      beside(source, main),
      asTab(source, otherPanes(main)),
    ),
    { text: "Dividir a la derecha", action: divide("right") },
    { text: "Dividir abajo", action: divide("bottom") },
    separator,
    ...(panes.length > 1
      ? [{ text: main.expandedPane === pane.id ? "Restaurar distribución" : "Ver sola (temporalmente)", action: () => { store.activate(id); model.toggleExpand(main, pane.id); } }]
      : []),
    ...automaticTitle(id),
    moreItems(id),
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
  const count = model.conversationsOf(main.root).length;
  return [
    { text: "Renombrar", action: rename(main.id) },
    { text: "Duplicar", action: () => model.duplicateMain(app, main.id) },
    { text: "Añadir conversación", items: providerItems((id) => store.addToMosaic(main.id, id)) },
    ...moveMenu(spaceItems(source, workspace.id), beside(source, main)),
    {
      text: "Distribución",
      items: [
        ...PRESETS.map(([preset, text]) => ({ text, action: () => { store.activateMain(main.id); model.arrange(app, main.id, preset); } })),
        { text: "Tres columnas", action: () => store.applyShape(main.id, model.PRESET_SHAPES.find((s) => s.id === "three")!.shape) },
        ...(app.templates.length
          ? [separator, ...app.templates.map((t) => ({ text: t.name, action: () => store.applyShape(main.id, t.shape) }))]
          : []),
        separator,
        ...(main.root.type === "split" ? [{ text: "Guardar como plantilla…", action: () => (ui.dialog = { kind: "template", mainId: main.id }) }] : []),
        { text: "Equilibrar tamaños", action: () => model.balance(main.root) },
      ],
    },
    separator,
    { text: main.pinned ? "Desfijar" : "Fijar", action: () => model.togglePin(app, main.id) },
    ...(main.name ? [{ text: "Usar nombre automático", action: () => (main.name = null) }] : []),
    { text: "Separar en pestañas (no cierra nada)", action: () => model.ungroup(app, main.id) && store.focusActiveView() },
    separator,
    { text: `Cerrar mosaico (${count} conversaciones)`, action: () => store.closeMain(main.id) },
    ...closeOthers(main),
  ];
}

export function paneMenu(paneId: string) {
  const found = model.locatePane(app, paneId);
  if (!found) return;
  const { workspace, main, pane } = found;
  const id = pane.active;
  const panes = model.panesOf(main.root);
  const several = panes.length > 1;
  const source = { kind: "pane", id: paneId } as const;

  const page = (): Items[number] => {
    const c = app.conversations[id!];
    const state = store.rt(id!);
    const act = (action: string) => () => store.tabAction(id!, action);
    return {
      text: "Página",
      items: [
        ...(state.canBack ? [{ text: "Atrás", action: act("back") }] : []),
        ...(state.canForward ? [{ text: "Adelante", action: act("forward") }] : []),
        { text: state.loading ? "Detener" : "Recargar", action: act(state.loading ? "stop" : "reload") },
        { text: "Ver o editar la dirección", action: () => { model.focusPane(app, paneId); store.runAction("showAddress"); } },
        { text: "Copiar enlace", action: () => store.copyLink(id!) },
        { text: "Abrir en el navegador", action: () => store.openInBrowser(id!) },
        ...(state.loaded
          ? [
              separator,
              { text: "Acercar", action: act("zoomIn") },
              { text: "Alejar", action: act("zoomOut") },
              { text: "Zoom al 100 %", action: act("zoomReset") },
              { text: "Imprimir…", action: act("print") },
            ]
          : []),
        separator,
        { text: "No suspender nunca", checked: c.neverSuspend, action: () => (c.neverSuspend = !c.neverSuspend) },
      ],
    };
  };

  const swaps: Items = panes
    .filter((p) => p.id !== paneId)
    .map((p) => ({ text: `Intercambiar con ${paneName(p)}`, action: () => store.move(source, { kind: "swap", paneId: p.id }, false) }));
  const separate: Items =
    several && id
      ? [{
          text: "Pestaña independiente",
          action: () => {
            const at = model.locateMain(app, main.id)!;
            store.move(source, { kind: "list", workspaceId: at.workspace.id, index: at.index + 1 });
          },
        }]
      : [];

  return popup([
    { text: "Nueva pestaña aquí", items: providerItems((p) => store.newTab(p, paneId)) },
    { text: "Dividir a la derecha", action: () => store.split(paneId, "right") },
    { text: "Dividir abajo", action: () => store.split(paneId, "bottom") },
    ...(id ? moveMenu(spaceItems(source, workspace.id), separate, swaps) : moveMenu(swaps)),
    ...(several ? [{ text: main.expandedPane ? "Restaurar distribución" : "Expandir panel", action: () => model.toggleExpand(main, paneId) }] : []),
    ...(id ? [page()] : []),
    ...(id || several ? [separator] : []),
    ...(id ? [{ text: "Cerrar conversación", action: () => store.closeTab(id) }] : []),
    ...(several ? [{ text: "Cerrar panel (conserva las conversaciones)", action: () => store.closePane(paneId) }] : []),
  ]);
}

export function workspaceMenu(id: string, inline = false) {
  const index = app.workspaces.findIndex((w) => w.id === id);
  if (index < 0) return;
  const unpinned = app.workspaces[index].tabs.filter((t) => !t.pinned).reduce((n, t) => n + model.conversationsOf(t.root).length, 0);
  const several = app.workspaces.length > 1;
  return popup([
    ...(inline ? [{ text: "Renombrar", action: () => (ui.renaming = id) }] : []),
    { text: "Editar nombre, color e icono…", action: () => (ui.dialog = { kind: "workspace", id }) },
    ...(index > 0 ? [{ text: "Subir", action: () => model.moveWorkspace(app, id, index - 1) }] : []),
    ...(index < app.workspaces.length - 1 ? [{ text: "Bajar", action: () => model.moveWorkspace(app, id, index + 1) }] : []),
    ...(unpinned || several ? [separator] : []),
    ...(unpinned ? [{ text: `Cerrar las no fijadas (${unpinned})`, action: () => store.closeUnpinned(id) }] : []),
    ...(several ? [{ text: "Eliminar espacio…", action: () => store.removeWorkspace(id) }] : []),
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
