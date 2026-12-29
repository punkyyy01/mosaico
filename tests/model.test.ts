import { describe, expect, it } from "vitest";
import * as m from "../src/lib/core/model";
import { normalizeUrl } from "../src/lib/core/providers";
import { comboFromEvent, defaultShortcuts, rejectReason } from "../src/lib/core/shortcuts";

const fresh = () => m.createState();
const pane = (s: ReturnType<typeof fresh>) => m.activePane(m.activeWorkspace(s));

describe("pestañas", () => {
  it("abre varias del mismo proveedor de forma independiente", () => {
    const s = fresh();
    const a = m.addTab(s, { providerId: "claude-code" })!;
    const b = m.addTab(s, { providerId: "claude-code" })!;
    expect(a.id).not.toBe(b.id);
    expect(pane(s).tabs).toEqual([a.id, b.id]);
    expect(pane(s).active).toBe(b.id);
  });

  it("cierra y recupera en la misma posición con su nombre", () => {
    const s = fresh();
    const [a, b, c] = ["chatgpt", "claude", "gemini"].map((providerId) => m.addTab(s, { providerId })!);
    s.tabs[b.id].customTitle = "Tesis";
    m.closeTab(s, b.id);
    expect(pane(s).tabs).toEqual([a.id, c.id]);
    const restored = m.reopenTab(s)!;
    expect(pane(s).tabs.indexOf(restored.id)).toBe(1);
    expect(s.tabs[restored.id].customTitle).toBe("Tesis");
    expect(s.closed).toHaveLength(0);
  });

  it("mantiene las fijadas delante y permite reordenar", () => {
    const s = fresh();
    const [a, b, c] = ["chatgpt", "claude", "gemini"].map((providerId) => m.addTab(s, { providerId })!);
    m.togglePin(s, c.id);
    expect(pane(s).tabs).toEqual([c.id, a.id, b.id]);
    m.moveTab(s, b.id, pane(s).id, 1);
    expect(pane(s).tabs).toEqual([c.id, b.id, a.id]);
    m.moveTab(s, b.id, pane(s).id, 0); // no puede adelantar a una fijada
    expect(pane(s).tabs[0]).toBe(c.id);
  });

  it("duplica junto al original", () => {
    const s = fresh();
    const a = m.addTab(s, { providerId: "claude", url: "https://claude.ai/chat/1" })!;
    const b = m.duplicateTab(s, a.id)!;
    expect(s.tabs[b.id].url).toBe("https://claude.ai/chat/1");
    expect(pane(s).tabs).toEqual([a.id, b.id]);
  });
});

describe("paneles", () => {
  it("divide de forma anidada y cerrar un panel conserva sus pestañas", () => {
    const s = fresh();
    const tab = m.addTab(s, { providerId: "chatgpt" })!;
    const right = m.splitPane(s, pane(s).id, "row")!;
    const other = m.addTab(s, { providerId: "claude-code", paneId: right.id })!;
    const below = m.splitPane(s, right.id, "column")!;
    expect(m.panesOf(m.activeWorkspace(s).root)).toHaveLength(3);
    m.closePane(s, below.id);
    m.closePane(s, right.id);
    expect(m.panesOf(m.activeWorkspace(s).root)).toHaveLength(1);
    expect(pane(s).tabs).toEqual([tab.id, other.id]);
  });

  it("mover la última pestaña fuera elimina el panel vacío", () => {
    const s = fresh();
    const left = pane(s).id;
    m.addTab(s, { providerId: "chatgpt" });
    const right = m.splitPane(s, left, "row")!;
    const t = m.addTab(s, { providerId: "claude", paneId: right.id })!;
    m.moveTab(s, t.id, left);
    expect(m.panesOf(m.activeWorkspace(s).root).map((p) => p.id)).toEqual([left]);
  });

  it("intercambia contenidos y expande/restaura", () => {
    const s = fresh();
    const left = pane(s).id;
    const a = m.addTab(s, { providerId: "chatgpt" })!;
    const right = m.splitPane(s, left, "row")!;
    const b = m.addTab(s, { providerId: "claude", paneId: right.id })!;
    m.swapPanes(s, left, right.id);
    const panes = m.panesOf(m.activeWorkspace(s).root);
    expect(panes[0].tabs).toEqual([b.id]);
    expect(panes[1].tabs).toEqual([a.id]);
    const w = m.activeWorkspace(s);
    m.toggleExpand(w, right.id);
    expect(w.expandedPane).toBe(right.id);
    m.toggleExpand(w, right.id);
    expect(w.expandedPane).toBeNull();
  });
});

describe("espacios", () => {
  it("crea, mueve pestañas, reordena y elimina", () => {
    const s = fresh();
    const tab = m.addTab(s, { providerId: "chatgpt" })!;
    const general = s.workspaces[0].id;
    const uni = m.addWorkspace(s, "Universidad", "#fff", "★");
    m.moveTabToWorkspace(s, tab.id, uni.id);
    expect(m.locateTab(s, tab.id)!.workspace.id).toBe(uni.id);
    m.moveWorkspace(s, uni.id, 0);
    expect(s.workspaces.map((w) => w.id)).toEqual([uni.id, general]);
    expect(m.removeWorkspace(s, uni.id)).toEqual([tab.id]);
    expect(s.activeWorkspace).toBe(general);
    expect(m.removeWorkspace(s, general)).toEqual([]); // el último no se borra
    expect(s.closed).toHaveLength(1);
  });

  it("arranque en limpio conserva solo las fijadas", () => {
    const s = fresh();
    const a = m.addTab(s, { providerId: "chatgpt" })!;
    const b = m.addTab(s, { providerId: "claude" })!;
    m.togglePin(s, b.id);
    m.startFresh(s);
    expect(pane(s).tabs).toEqual([b.id]);
    expect(s.tabs[a.id]).toBeUndefined();
  });
});

describe("persistencia", () => {
  it("ida y vuelta sin pérdidas", () => {
    const s = fresh();
    m.addTab(s, { providerId: "claude-code" });
    m.splitPane(s, pane(s).id, "column");
    m.addTab(s, { providerId: "gemini" });
    s.settings.suspendMinutes = 0;
    expect(m.restoreState(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });

  it("sobrevive a datos dañados", () => {
    for (const bad of [null, 5, [], {}, { version: 1, workspaces: "x" }, { version: 99 }]) {
      expect(m.restoreState(bad).workspaces).toHaveLength(1);
    }
    const s = m.restoreState({
      version: 1,
      workspaces: [{ root: { type: "split", a: { type: "pane", tabs: ["x", "y", "x"] }, b: null }, activePane: "no" }],
      tabs: { x: { url: "https://claude.ai" }, y: { url: "file:///c:/" } },
      settings: { suspendMinutes: "mucho", closeAction: "tray" },
    });
    expect(Object.keys(s.tabs)).toEqual(["x"]);
    expect(s.settings.suspendMinutes).toBe(30);
    expect(s.settings.closeAction).toBe("tray");
  });
});

describe("atajos y URL", () => {
  const key = (code: string, k: string, mods: Partial<Record<"ctrlKey" | "shiftKey" | "altKey", boolean>>) => ({
    code, key: k, ctrlKey: false, shiftKey: false, altKey: false, ...mods,
  });

  it("usa el mismo formato que el núcleo nativo", () => {
    expect(comboFromEvent(key("KeyT", "T", { ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+T");
    expect(comboFromEvent(key("Comma", ",", { ctrlKey: true }))).toBe("Ctrl+Comma");
    expect(comboFromEvent(key("F6", "F6", {}))).toBe("F6");
    expect(comboFromEvent(key("ControlLeft", "Control", { ctrlKey: true }))).toBeNull();
  });

  it("los atajos por defecto son válidos y únicos", () => {
    const combos = Object.values(defaultShortcuts());
    expect(new Set(combos).size).toBe(combos.length);
    expect(combos.map(rejectReason).filter(Boolean)).toEqual([]);
    expect(rejectReason("T")).not.toBeNull();
    expect(rejectReason("Ctrl+V")).not.toBeNull();
    expect(rejectReason("Ctrl+Alt+E")).not.toBeNull();
  });

  it("normaliza solo direcciones web", () => {
    expect(normalizeUrl("claude.ai/code")).toBe("https://claude.ai/code");
    expect(normalizeUrl("http://localhost:3000")).toBe("http://localhost:3000/");
    for (const bad of ["javascript:alert(1)", "file:///c:/x", "hola mundo", "palabra", ""]) {
      expect(normalizeUrl(bad)).toBeNull();
    }
  });
});
