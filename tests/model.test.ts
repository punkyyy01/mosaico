import { describe, expect, it } from "vitest";
import { computeLayout, miniLayout, outerZone } from "../src/lib/core/layout";
import * as m from "../src/lib/core/model";
import { normalizeUrl } from "../src/lib/core/providers";
import { comboFromEvent, defaultShortcuts, rejectReason } from "../src/lib/core/shortcuts";
import type { AppState, Node } from "../src/lib/core/types";

const ws = (s: AppState) => m.activeWorkspace(s);
const main = (s: AppState) => m.activeMain(ws(s))!;
const add = (s: AppState, providerId = "claude") => m.addConversation(s, { providerId })!.id;
const mainOf = (s: AppState, id: string) => m.locate(s, id)!.main;
const ok = (s: AppState) => expect(m.checkInvariants(s)).toEqual([]);
/** Forma del árbol: "a", ["row", x, y]… */
const shape = (s: AppState, node: Node): unknown =>
  node.type === "pane" ? node.tabs.map((id) => s.conversations[id].customTitle ?? id).join("+") : [node.dir, shape(s, node.a), shape(s, node.b)];
const named = (s: AppState, name: string, providerId = "claude") => {
  const id = add(s, providerId);
  s.conversations[id].customTitle = name;
  return id;
};
const combine = (s: AppState, id: string, target: string, side: "right" | "bottom" = "right") =>
  expect(m.move(s, { kind: "main", id: mainOf(s, id).id }, { kind: "edge", mainId: mainOf(s, target).id, side })).toBe(true);
const toPane = (s: AppState, id: string, over: string, zone: "left" | "right" | "top" | "bottom" | "center") =>
  m.move(s, { kind: "conversation", id }, { kind: "pane", paneId: m.locate(s, over)!.pane.id, zone });

/** 2x2 con A B arriba y C D abajo. */
function grid(s: AppState) {
  const [a, b, c, d] = ["A", "B", "C", "D"].map((n) => named(s, n));
  combine(s, b, a);
  expect(toPane(s, c, a, "bottom")).toBe(true);
  expect(toPane(s, d, b, "bottom")).toBe(true);
  return [a, b, c, d];
}

describe("pestañas principales", () => {
  it("cada conversación nueva es una pestaña independiente y activa", () => {
    const s = m.createState();
    const [a, b] = [add(s), add(s)];
    expect(ws(s).tabs).toHaveLength(2);
    expect(m.activeConversation(s)).toBe(b);
    expect(m.isMosaic(mainOf(s, a))).toBe(false);
    ok(s);
  });

  it("combinar dos crea un mosaico y quedarse con una lo deshace", () => {
    const s = m.createState();
    const [a, b] = [add(s), add(s)];
    combine(s, b, a);
    expect(ws(s).tabs).toHaveLength(1);
    const mosaic = main(s);
    mosaic.name = "Desarrollo";
    expect(m.isMosaic(mosaic)).toBe(true);
    m.closeConversation(s, b);
    expect(m.isMosaic(main(s))).toBe(false);
    expect(main(s).name).toBeNull();
    expect(main(s).root.type).toBe("pane");
    ok(s);
  });

  it("organiza quince conversaciones en tres mosaicos y seis pestañas", () => {
    const s = m.createState();
    const ids = Array.from({ length: 15 }, () => add(s));
    combine(s, ids[1], ids[0]);
    toPane(s, ids[2], ids[0], "bottom");
    toPane(s, ids[3], ids[1], "bottom");
    combine(s, ids[5], ids[4]);
    toPane(s, ids[6], ids[5], "bottom");
    combine(s, ids[8], ids[7]);
    expect(ws(s).tabs).toHaveLength(9);
    const sizes = ws(s).tabs.map((t) => m.conversationsOf(t.root).length);
    expect(sizes).toEqual([4, 3, 2, 1, 1, 1, 1, 1, 1]);
    const before = JSON.stringify(ws(s).tabs.map((t) => t.root));
    for (let i = 0; i < 40; i++) m.cycleMain(s, i % 3 ? 1 : -1);
    expect(JSON.stringify(ws(s).tabs.map((t) => t.root))).toBe(before);
    expect(Object.keys(s.conversations).sort()).toEqual([...ids].sort());
    ok(s);
  });

  it("seleccionar una conversación de un mosaico no altera su distribución", () => {
    const s = m.createState();
    const [a] = grid(s);
    add(s);
    const before = JSON.stringify(mainOf(s, a).root.type === "split" && shape(s, mainOf(s, a).root));
    m.activate(s, a);
    expect(m.activeConversation(s)).toBe(a);
    expect(JSON.stringify(shape(s, main(s).root))).toBe(before);
  });

  it("cambia de conversación interna sin tocar las demás regiones", () => {
    const s = m.createState();
    const [a, b] = grid(s);
    const extra = [named(s, "E"), named(s, "F")];
    for (const id of extra) expect(toPane(s, id, a, "center")).toBe(true);
    const pane = m.locate(s, a)!.pane;
    expect(pane.tabs).toEqual([a, ...extra]);
    m.activate(s, a);
    m.cycleInner(s, 1);
    expect(pane.active).toBe(extra[0]);
    expect(m.locate(s, b)!.pane.active).toBe(b);
    ok(s);
  });

  it("extrae, mueve entre mosaicos y combina mosaicos conservando su forma", () => {
    const s = m.createState();
    const [a, b, c] = grid(s);
    expect(m.extract(s, c)).toBe(true);
    expect(mainOf(s, c)).not.toBe(mainOf(s, a));
    expect(m.conversationsOf(mainOf(s, a).root)).toHaveLength(3);
    const [e, f] = [named(s, "E"), named(s, "F")];
    combine(s, f, e, "bottom");
    expect(toPane(s, b, e, "right")).toBe(true);
    expect(mainOf(s, b)).toBe(mainOf(s, e));
    const second = shape(s, mainOf(s, e).root);
    const first = shape(s, mainOf(s, a).root);
    m.move(s, { kind: "main", id: mainOf(s, e).id }, { kind: "edge", mainId: mainOf(s, a).id, side: "right" });
    expect(shape(s, mainOf(s, a).root)).toEqual(["row", first, second]);
    ok(s);
  });

  it("añade una quinta conversación ocupando todo el lateral de un 2x2", () => {
    const s = m.createState();
    const [a] = grid(s);
    const square = shape(s, mainOf(s, a).root);
    const e = named(s, "E");
    m.move(s, { kind: "conversation", id: e }, { kind: "edge", mainId: mainOf(s, a).id, side: "right" });
    expect(shape(s, mainOf(s, a).root)).toEqual(["row", square, "E"]);
    const boxes = computeLayout(mainOf(s, a).root, { x: 0, y: 0, width: 1500, height: 900 }).panes;
    const last = boxes.at(-1)!.rect;
    expect(last.height).toBe(900);
    expect(last.width).toBeGreaterThan(480);
    expect(last.width).toBeLessThan(520);
  });

  it("intercambia dos paneles completos con sus pestañas internas", () => {
    const s = m.createState();
    const [a, b] = grid(s);
    const e = named(s, "E");
    toPane(s, e, a, "center");
    const [first, second] = [m.locate(s, a)!.pane, m.locate(s, b)!.pane];
    expect(m.move(s, { kind: "pane", id: first.id }, { kind: "swap", paneId: second.id })).toBe(true);
    expect(first.tabs).toEqual([b]);
    expect(second.tabs).toEqual([a, e]);
    ok(s);
  });

  it("extrae un panel entero como pestaña independiente", () => {
    const s = m.createState();
    const [a] = grid(s);
    const e = named(s, "E");
    toPane(s, e, a, "center");
    const pane = m.locate(s, a)!.pane.id;
    expect(m.move(s, { kind: "pane", id: pane }, { kind: "list", workspaceId: ws(s).id })).toBe(true);
    expect(mainOf(s, a)).toBe(mainOf(s, e));
    expect(m.conversationsOf(mainOf(s, a).root)).toEqual([a, e]);
    expect(ws(s).tabs).toHaveLength(2);
    ok(s);
  });

  it("al quitar un panel conserva la proporción de los que quedan", () => {
    const s = m.createState();
    const [a, b, c] = ["A", "B", "C"].map((n) => named(s, n));
    combine(s, b, a);
    combine(s, c, a);
    const root = mainOf(s, a).root as Extract<Node, { type: "split" }>;
    root.ratio = 0.8;
    (root.a as typeof root).ratio = 0.75; // A 60 %, B 20 %, C 20 %
    m.closeConversation(s, b);
    expect((mainOf(s, a).root as typeof root).ratio).toBeCloseTo(0.75);
  });

  it("desagrupa sin cerrar nada", () => {
    const s = m.createState();
    const ids = grid(s);
    expect(m.ungroup(s, main(s).id)).toBe(true);
    expect(ws(s).tabs.map((t) => m.conversationsOf(t.root)[0])).toEqual([ids[0], ids[2], ids[1], ids[3]]);
    expect(Object.keys(s.conversations)).toHaveLength(4);
    ok(s);
  });

  it("cierra y recupera un mosaico completo con su distribución", () => {
    const s = m.createState();
    grid(s);
    main(s).name = "Desarrollo";
    const before = shape(s, main(s).root);
    add(s);
    m.closeMain(s, ws(s).tabs[0].id);
    expect(Object.keys(s.conversations)).toHaveLength(1);
    m.reopen(s);
    expect(main(s).name).toBe("Desarrollo");
    expect(shape(s, main(s).root)).toEqual(before);
    expect(ws(s).tabs[0]).toBe(main(s));
    ok(s);
  });

  it("recupera una conversación en su panel", () => {
    const s = m.createState();
    const [a] = grid(s);
    const e = named(s, "E");
    toPane(s, e, a, "center");
    m.closeConversation(s, e);
    const back = m.reopen(s)!;
    expect(m.locate(s, back)!.pane.tabs).toContain(a);
    ok(s);
  });

  it("mueve conversaciones y mosaicos entre espacios sin cambiar su identidad", () => {
    const s = m.createState();
    const general = ws(s);
    const [a, b] = grid(s);
    const uni = m.addWorkspace(s, "Universidad", "#000", "●");
    expect(m.moveToWorkspace(s, { kind: "conversation", id: a }, uni.id)).toBe(true);
    expect(m.locate(s, a)!.workspace.id).toBe(uni.id);
    expect(m.moveToWorkspace(s, { kind: "main", id: mainOf(s, b).id }, uni.id)).toBe(true);
    expect(general.tabs).toHaveLength(0);
    expect(uni.tabs).toHaveLength(2);
    ok(s);
  });

  it("rechaza sin cambiar nada los movimientos imposibles", () => {
    const s = m.createState();
    const [a] = grid(s);
    const alone = named(s, "Z");
    const before = JSON.stringify(s);
    const own = m.locate(s, a)!.pane.id;
    const mosaic = mainOf(s, a).id;
    for (const [source, destination] of [
      [{ kind: "main", id: mosaic }, { kind: "edge", mainId: mosaic, side: "right" }],
      [{ kind: "main", id: mosaic }, { kind: "pane", paneId: own, zone: "left" }],
      [{ kind: "pane", id: own }, { kind: "pane", paneId: own, zone: "center" }],
      [{ kind: "conversation", id: a }, { kind: "pane", paneId: own, zone: "right" }],
      [{ kind: "conversation", id: a }, { kind: "tabs", paneId: own, index: 1 }],
      [{ kind: "main", id: mainOf(s, alone).id }, { kind: "list", workspaceId: ws(s).id }],
      [{ kind: "conversation", id: "no-existe" }, { kind: "tabs", paneId: own }],
      [{ kind: "conversation", id: a }, { kind: "tabs", paneId: "no-existe" }],
    ] as const) {
      expect(m.move(s, source, destination)).toBe(false);
      expect(JSON.stringify(s)).toBe(before);
    }
  });

  it("no pierde nada al mover la única conversación a un panel vacío de su mosaico", () => {
    const s = m.createState();
    const a = add(s);
    const empty = m.splitPane(s, main(s).activePane, "right")!;
    expect(m.move(s, { kind: "conversation", id: a }, { kind: "pane", paneId: empty.id, zone: "center" })).toBe(true);
    expect(m.locate(s, a)!.pane.id).toBe(empty.id);
    ok(s);
  });

  it("descarta los paneles vacíos al salir y los mosaicos sin nada", () => {
    const s = m.createState();
    const a = add(s);
    m.splitPane(s, main(s).activePane, "right");
    m.newMosaic(s);
    expect(ws(s).tabs).toHaveLength(2);
    expect(mainOf(s, a).root.type).toBe("pane");
    m.activate(s, a);
    expect(ws(s).tabs).toHaveLength(1);
    ok(s);
  });

  it("reordena dentro del mosaico sin cambiar su forma", () => {
    const s = m.createState();
    const [a, b, c, d] = grid(s);
    expect(m.reorderInMosaic(s, d, a)).toBe(true);
    expect(m.conversationsOf(main(s).root)).toEqual([d, a, c, b]);
    expect(main(s).root.type).toBe("split");
    ok(s);
  });

  it("aplica plantillas y reparte un panel con varias pestañas", () => {
    const s = m.createState();
    const [a, b, c] = [add(s), add(s), add(s)];
    for (const id of [b, c]) toPane(s, id, a, "center");
    m.activate(s, a);
    expect(main(s).root.type).toBe("pane");
    m.arrange(s, main(s).id, "mainLeft");
    expect(m.panesOf(main(s).root)).toHaveLength(3);
    for (const preset of ["rows", "grid", "columns", "mainTop"] as const) m.arrange(s, main(s).id, preset);
    expect(m.conversationsOf(main(s).root)).toEqual([a, b, c]);
    ok(s);
  });

  it("las fijadas van delante y sobreviven al arranque en limpio", () => {
    const s = m.createState();
    const [a, b, c] = [add(s), add(s), add(s)];
    m.togglePin(s, mainOf(s, c).id);
    expect(ws(s).tabs.map((t) => m.conversationsOf(t.root)[0])).toEqual([c, a, b]);
    m.startFresh(s);
    expect(Object.keys(s.conversations)).toEqual([c]);
    ok(s);
  });

  it("duplica un mosaico con conversaciones nuevas", () => {
    const s = m.createState();
    grid(s);
    m.duplicateMain(s, main(s).id);
    expect(ws(s).tabs).toHaveLength(2);
    expect(Object.keys(s.conversations)).toHaveLength(8);
    ok(s);
  });
});

describe("persistencia", () => {
  const pane = (id: string, ...tabs: string[]) => ({ type: "pane", id, tabs, active: tabs[0] ?? null });
  const tab = (url: string, extra = {}) => ({ url, providerId: "claude", title: "", pinned: false, zoom: 1, ...extra });
  const legacy = (root: unknown, tabs: Record<string, unknown>) => ({
    version: 1,
    revision: 2,
    workspaces: [{ id: "w", name: "General", color: "#fff", icon: "◆", root, activePane: "b", expandedPane: null }],
    activeWorkspace: "w",
    tabs,
    closed: [{ tab: tab("https://claude.ai/cerrada"), workspaceId: "w", paneId: "a", index: 0 }],
    settings: { tabGrouping: "pane", shortcuts: { search: "Ctrl+K", newTab: "Ctrl+1" } },
  });

  it("de 0.2: una distribución dividida pasa a ser un mosaico idéntico", () => {
    const root = { type: "split", id: "s", dir: "row", ratio: 0.7, a: pane("a", "t1", "t2"), b: pane("b", "t3") };
    const { state: s, issues } = m.readState(
      legacy(root, { t1: tab("https://a.test", { pinned: true, zoom: 1.2 }), t2: tab("https://b.test"), t3: tab("https://c.test") }),
    );
    expect(issues).toEqual([]);
    expect(ws(s).tabs).toHaveLength(1);
    expect(main(s)).toMatchObject({ pinned: true, activePane: "b", root: { type: "split", ratio: 0.7 } });
    expect(s.conversations.t1).toMatchObject({ url: "https://a.test", zoom: 1.2 });
    expect(s.closed).toHaveLength(1);
    expect(s.settings.shortcuts.newTab).toBe("Ctrl+1");
    expect(s.settings.shortcuts.tab1).toBe(""); // no pisa la combinación que ya usaba
    expect(s.revision).toBe(m.REVISION);
    ok(s);
  });

  it("de 0.2: un solo panel pasa a ser pestañas independientes", () => {
    const s = m.restoreState(legacy(pane("b", "t1", "t2"), { t1: tab("https://a.test"), t2: tab("https://b.test", { pinned: true }) }));
    expect(ws(s).tabs.map((t) => [m.conversationsOf(t.root)[0], t.pinned])).toEqual([["t2", true], ["t1", false]]);
    expect(m.activeConversation(s)).toBe("t1");
    ok(s);
  });

  it("es idempotente y el ida y vuelta no cambia nada", () => {
    const s = m.createState();
    const [a] = grid(s);
    toPane(s, add(s), a, "center");
    add(s);
    m.closeMain(s, ws(s).tabs[0].id);
    m.reopen(s);
    add(s);
    m.closeConversation(s, m.activeConversation(s)!);
    const once = m.readState(JSON.parse(JSON.stringify(s)));
    expect(once.issues).toEqual([]);
    expect(once.state).toEqual(s);
    expect(m.readState(JSON.parse(JSON.stringify(once.state))).state).toEqual(once.state);
  });

  it("repara duplicados, referencias rotas y huérfanas, y lo declara", () => {
    const good = m.createState();
    add(good);
    add(good);
    const raw = JSON.parse(JSON.stringify(good));
    const [first, second] = raw.workspaces[0].tabs;
    const lost = second.root.tabs[0];
    second.id = first.id;
    second.root.tabs = [first.root.tabs[0], "fantasma"];
    const { state, issues } = m.readState(raw);
    expect(issues.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(state.conversations)).toContain(lost);
    ok(state);
  });

  it("no toma por bueno un formato que no conoce", () => {
    for (const raw of [null, 3, [], {}, { version: 9, workspaces: [] }]) expect(m.readState(raw).issues).not.toEqual([]);
  });

  it("admite anidamientos profundos", () => {
    const s = m.createState();
    add(s);
    for (let i = 0; i < 60; i++) {
      const id = add(s);
      m.move(s, { kind: "conversation", id }, { kind: "edge", mainId: ws(s).tabs[0].id, side: i % 2 ? "right" : "bottom" });
    }
    const back = m.readState(JSON.parse(JSON.stringify(s)));
    expect(back.issues).toEqual([]);
    expect(Object.keys(back.state.conversations)).toHaveLength(61);
  });
});

describe("geometría y atajos", () => {
  it("el icono refleja el árbol y el borde exterior se distingue del interior", () => {
    const s = m.createState();
    grid(s);
    expect(miniLayout(main(s).root)).toHaveLength(4);
    const area = { x: 100, y: 50, width: 1000, height: 600 };
    expect(outerZone(area, 1095, 300)).toBe("right");
    expect(outerZone(area, 600, 300)).toBeNull();
    expect(outerZone(area, 50, 300)).toBeNull();
  });

  it("atajos sin repetir y direcciones seguras", () => {
    const combos = Object.values(defaultShortcuts());
    expect(new Set(combos).size).toBe(combos.length);
    expect(combos.map((c) => rejectReason(c)).filter(Boolean)).toEqual([]);
    expect(comboFromEvent({ key: "1", code: "Digit1", ctrlKey: true, shiftKey: false, altKey: false })).toBe("Ctrl+1");
    expect(comboFromEvent({ key: "PageDown", code: "PageDown", ctrlKey: true, shiftKey: false, altKey: false })).toBe("Ctrl+PageDown");
    expect(normalizeUrl("claude.ai")).toBe("https://claude.ai/");
    expect(normalizeUrl("file:///c:/x")).toBeNull();
  });
});

describe("Ctrl+Tab", () => {
  it("recorre las pestañas del panel y, con una sola, las principales", () => {
    const s = m.createState();
    const a = m.addConversation(s, { providerId: "gemini" })!;
    const pane = m.locate(s, a.id)!.pane.id;
    const b = m.addConversation(s, { providerId: "chatgpt", paneId: pane })!;
    const c = m.addConversation(s, { providerId: "claude", activate: false })!;
    m.activate(s, a.id);
    m.cycleTab(s, 1);
    expect(m.activeConversation(s)).toBe(b.id);
    m.cycleTab(s, 1);
    expect(m.activeConversation(s)).toBe(a.id);
    m.activate(s, c.id);
    m.cycleTab(s, 1);
    expect(m.locate(s, m.activeConversation(s)!)!.pane.id).toBe(pane);
  });
});

describe("gestión de espacios", () => {
  const setup = () => {
    const s = m.createState();
    const first = ws(s).id;
    const a = add(s);
    const b = add(s);
    m.togglePin(s, mainOf(s, a).id);
    const other = m.addWorkspace(s, "Otro", "#fff", "●").id;
    return { s, first, other, a, b };
  };

  it("eliminar trasladando conserva conversaciones, fijadas e ids", () => {
    const { s, first, other, a, b } = setup();
    expect(m.deleteWorkspace(s, first, other)).toEqual([]);
    expect(s.workspaces.map((w) => w.id)).toEqual([other]);
    expect(mainOf(s, a).pinned).toBe(true);
    expect(s.conversations[b]).toBeDefined();
    expect(s.closed).toHaveLength(0);
    ok(s);
  });

  it("eliminar sin destino cierra, y el último espacio o un destino inválido no se tocan", () => {
    const { s, first, other } = setup();
    expect(m.deleteWorkspace(s, first, first)).toEqual([]);
    expect(m.deleteWorkspace(s, first, "no-existe")).toEqual([]);
    expect(s.workspaces).toHaveLength(2);
    expect(m.deleteWorkspace(s, first)).toHaveLength(2);
    expect(m.deleteWorkspace(s, other)).toEqual([]);
    expect(s.workspaces).toHaveLength(1);
    ok(s);
  });

  it("cerrar las no fijadas respeta las fijadas", () => {
    const { s, first, a, b } = setup();
    expect(m.closeUnpinned(s, first)).toEqual([b]);
    expect(s.conversations[a]).toBeDefined();
    expect(s.closed).toHaveLength(1);
    ok(s);
  });
});
