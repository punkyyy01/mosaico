// Secuencias aleatorias (con semilla) de todas las operaciones; tras cada una se comprueban
// las invariantes, que los movimientos no pierdan ni dupliquen y que un rechazo no toque nada.
import { describe, expect, it } from "vitest";
import * as m from "../src/lib/core/model";
import type { AppState } from "../src/lib/core/types";

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const sides = ["left", "right", "top", "bottom"] as const;

function run(seed: number, steps: number) {
  const next = rng(seed);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)];
  const s: AppState = m.createState();
  let moves = 0;

  const all = () => ({
    conversations: Object.keys(s.conversations),
    mains: s.workspaces.flatMap((w) => w.tabs.map((t) => t.id)),
    panes: s.workspaces.flatMap((w) => w.tabs.flatMap((t) => m.panesOf(t.root).map((p) => p.id))),
  });

  for (let step = 0; step < steps; step++) {
    const { conversations, mains, panes } = all();
    const roll = next();
    let did = "";
    if (roll < 0.14 || !conversations.length) {
      did = "añadir";
      m.addConversation(s, { providerId: pick(["claude", "chatgpt", "gemini"]), paneId: next() < 0.3 && panes.length ? pick(panes) : undefined });
    } else if (roll < 0.62) {
      const source: m.Source = pick([
        { kind: "conversation", id: pick(conversations) },
        { kind: "pane", id: pick(panes) },
        { kind: "main", id: pick(mains) },
      ] as const);
      const destination: m.Destination = pick([
        { kind: "tabs", paneId: pick(panes), index: Math.floor(next() * 4) },
        { kind: "pane", paneId: pick(panes), zone: pick([...sides, "center"] as const) },
        { kind: "edge", mainId: pick(mains), side: pick(sides) },
        { kind: "list", workspaceId: pick(s.workspaces).id, index: next() < 0.5 ? Math.floor(next() * 5) : undefined },
        { kind: "swap", paneId: pick(panes) },
      ] as const);
      did = `mover ${JSON.stringify(source)} -> ${JSON.stringify(destination)}`;
      const before = JSON.stringify(s);
      const ids = conversations.sort().join();
      // Igual que la interfaz: tras un movimiento se activa lo movido.
      if (m.move(s, source, destination)) moves++;
      else expect(JSON.stringify(s), did).toBe(before);
      expect(Object.keys(s.conversations).sort().join(), did).toBe(ids);
    } else if (roll < 0.66) (did = "dividir"), panes.length && m.splitPane(s, pick(panes), pick(sides));
    else if (roll < 0.71) (did = "cerrar"), m.closeConversation(s, pick(conversations));
    else if (roll < 0.74) (did = "cerrar pestaña"), mains.length && m.closeMain(s, pick(mains));
    else if (roll < 0.76) (did = "cerrar panel"), panes.length && m.closePane(s, pick(panes));
    else if (roll < 0.81) (did = "recuperar"), m.reopen(s, Math.floor(next() * Math.max(1, s.closed.length)));
    else if (roll < 0.83) (did = "desagrupar"), mains.length && m.ungroup(s, pick(mains));
    else if (roll < 0.85) (did = "extraer"), m.extract(s, pick(conversations));
    else if (roll < 0.87) (did = "plantilla"), mains.length && m.arrange(s, pick(mains), pick(["columns", "rows", "grid", "mainLeft", "mainTop"] as const));
    else if (roll < 0.88) (did = "duplicar"), conversations.length < 40 && m.duplicateConversation(s, pick(conversations));
    else if (roll < 0.89) (did = "duplicar mosaico"), mains.length && conversations.length < 40 && m.duplicateMain(s, pick(mains));
    else if (roll < 0.9) (did = "fijar"), mains.length && m.togglePin(s, pick(mains));
    else if (roll < 0.92) (did = "reordenar"), m.reorderInMosaic(s, pick(conversations), next() < 0.5 ? pick(conversations) : null);
    else if (roll < 0.95) (did = "activar"), m.activate(s, pick(conversations));
    else if (roll < 0.97) (did = "activar pestaña"), mains.length && m.activateMain(s, pick(mains));
    else if (roll < 0.98) (did = "nuevo mosaico"), m.newMosaic(s);
    else if (roll < 0.99 && s.workspaces.length < 4) (did = "espacio"), m.addWorkspace(s, "E", "#000", "●");
    else if (roll < 0.993) (did = "eliminar espacio"), m.removeWorkspace(s, pick(s.workspaces).id);
    else {
      did = "guardar y leer";
      const read = m.readState(JSON.parse(JSON.stringify(s)));
      expect(read.issues, did).toEqual([]);
      expect(read.state, did).toEqual(s);
    }
    expect(m.checkInvariants(s), `semilla ${seed}, paso ${step}: ${did}`).toEqual([]);
  }
  return moves;
}

describe("secuencias aleatorias", () => {
  it("mantienen las invariantes en 60 000 operaciones", () => {
    let moves = 0;
    for (let seed = 1; seed <= 40; seed++) moves += run(seed, 1500);
    expect(moves).toBeGreaterThan(5000);
  }, 120_000);
});
