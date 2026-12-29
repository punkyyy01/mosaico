import { describe, expect, it } from "vitest";
import * as model from "../src/lib/core/model";
import { orderedProviders, originOf } from "../src/lib/core/providers";
import { rank, score, type Entry } from "../src/lib/core/search";
import { comboFromEvent, defaultShortcuts } from "../src/lib/core/shortcuts";

/** Estado tal como lo guardaba la 0.1.0-alpha.1. */
function legacy() {
  const state = JSON.parse(JSON.stringify(model.createState()));
  delete state.revision;
  delete state.sidebar.compact;
  state.sidebar.width = 190;
  for (const key of ["tabLayout", "tabGrouping", "providerOrder", "hiddenProviders", "favoriteProviders"]) delete state.settings[key];
  state.settings.shortcuts.search = "Ctrl+Shift+A";
  return state;
}

describe("migración desde 0.1", () => {
  it("conserva pestañas y espacios y añade las preferencias nuevas", () => {
    const old = legacy();
    const pane = old.workspaces[0].root;
    old.tabs = { a: { url: "https://claude.ai/chat/1", providerId: "claude", title: "Uno", pinned: true, zoom: 1.2 } };
    pane.tabs = ["a"];
    pane.active = "a";
    const s = model.restoreState(old);
    expect(s.tabs.a).toMatchObject({ url: "https://claude.ai/chat/1", title: "Uno", pinned: true, zoom: 1.2 });
    expect(s.settings.tabLayout).toBe("vertical");
    expect(s.settings.shortcuts.search).toBe("Ctrl+K");
    expect(s.sidebar).toMatchObject({ compact: false, width: model.SIDEBAR.min });
    expect(s.revision).toBe(model.REVISION);
  });

  it("respeta un atajo de búsqueda personalizado y no vuelve a migrar", () => {
    const old = legacy();
    old.settings.shortcuts.search = "Ctrl+P";
    expect(model.restoreState(old).settings.shortcuts.search).toBe("Ctrl+P");
    const current = JSON.parse(JSON.stringify(model.createState()));
    current.settings.shortcuts.search = "Ctrl+Shift+A";
    expect(model.restoreState(current).settings.shortcuts.search).toBe("Ctrl+Shift+A");
  });

  it("los atajos por defecto no se repiten", () => {
    const combos = Object.values(defaultShortcuts());
    expect(new Set(combos).size).toBe(combos.length);
    expect(comboFromEvent({ key: "k", code: "KeyK", ctrlKey: true, shiftKey: false, altKey: false })).toBe("Ctrl+K");
  });
});

describe("cerrar las demás", () => {
  it("respeta las fijadas y deja activa la elegida", () => {
    const s = model.createState();
    const [a, b, c] = ["chatgpt", "claude", "gemini"].map((providerId) => model.addTab(s, { providerId })!.id);
    model.togglePin(s, b);
    expect(model.closeOthers(s, c)).toEqual([a]);
    const pane = model.activePane(model.activeWorkspace(s));
    expect(pane.tabs).toEqual([b, c]);
    expect(pane.active).toBe(c);
  });
});

describe("proveedores", () => {
  it("aplica el orden elegido y deja los nuevos al final", () => {
    const ids = orderedProviders([], ["gemini", "claude"]).map((p) => p.id);
    expect(ids.slice(0, 3)).toEqual(["gemini", "claude", "chatgpt"]);
    expect(ids).toHaveLength(6);
  });

  it("señala cuándo la página no es la del servicio", () => {
    expect(originOf("https://claude.ai/code/x", "https://claude.ai/code/")).toEqual({ host: "claude.ai", secure: true, foreign: false });
    expect(originOf("https://accounts.google.com/signin", "https://claude.ai/").foreign).toBe(true);
    expect(originOf("https://claude.ai.evil.test/", "https://claude.ai/").foreign).toBe(true);
    expect(originOf("http://gemini.google.com/", "https://gemini.google.com/").secure).toBe(false);
  });
});

describe("buscador", () => {
  const entries: Entry[] = [
    { group: "actions", label: "Nueva conversación" },
    { group: "tabs", label: "Plan de viaje", extra: "Claude https://claude.ai" },
    { group: "providers", label: "Claude" },
  ];

  it("ordena por coincidencia, sin acentos", () => {
    expect(score("conversacion", "Nueva conversación")).toBeGreaterThan(0);
    expect(rank("claude", entries).map((g) => g.group)).toEqual(["providers", "tabs"]);
    expect(rank("viaje", entries)[0].items[0].label).toBe("Plan de viaje");
    expect(rank("zzz", entries)).toEqual([]);
  });

  it("sin texto muestra primero las pestañas", () => {
    expect(rank("", entries)[0].group).toBe("tabs");
  });
});
