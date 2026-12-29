import { describe, expect, it } from "vitest";
import { canSplit, computeLayout, dropZone, GAP, MIN_PANE } from "../src/lib/core/layout";
import type { Node } from "../src/lib/core/types";

const pane = (id: string): Node => ({ type: "pane", id, tabs: [], active: null });
const split = (id: string, dir: "row" | "column", ratio: number, a: Node, b: Node): Node => ({ type: "split", id, dir, ratio, a, b });
const area = { x: 0, y: 0, width: 1200, height: 800 };

describe("geometría de paneles", () => {
  it("cuadrícula de cuatro sin solapes", () => {
    const grid = split("r", "row", 0.5,
      split("l", "column", 0.5, pane("1"), pane("2")),
      split("d", "column", 0.5, pane("3"), pane("4")));
    const { panes, splitters } = computeLayout(grid, area);
    expect(panes).toHaveLength(4);
    expect(splitters).toHaveLength(3);
    for (const a of panes) {
      for (const b of panes) {
        if (a === b) continue;
        const overlap =
          a.rect.x < b.rect.x + b.rect.width && b.rect.x < a.rect.x + a.rect.width &&
          a.rect.y < b.rect.y + b.rect.height && b.rect.y < a.rect.y + a.rect.height;
        expect(overlap).toBe(false);
      }
    }
    expect(panes.reduce((n, p) => n + p.rect.width * p.rect.height, 0)).toBeGreaterThan(area.width * area.height * 0.97);
  });

  it("respeta los mínimos aunque la proporción pida menos", () => {
    const { panes } = computeLayout(split("r", "row", 0.05, pane("1"), pane("2")), area);
    expect(panes[0].rect.width).toBe(MIN_PANE.width);
    expect(panes[0].rect.width + GAP + panes[1].rect.width).toBe(area.width);
  });

  it("se adapta si no caben los mínimos", () => {
    const { panes } = computeLayout(split("r", "row", 0.5, pane("1"), pane("2")), { ...area, width: 300 });
    expect(panes.every((p) => p.rect.width > 0 && p.rect.width < MIN_PANE.width)).toBe(true);
  });

  it("decide cuándo dividir y la zona de destino", () => {
    expect(canSplit(area, "row")).toBe(true);
    expect(canSplit({ ...area, width: 400 }, "row")).toBe(false);
    expect(dropZone(area, 600, 400)).toBe("center");
    expect(dropZone(area, 20, 400)).toBe("left");
    expect(dropZone(area, 600, 790)).toBe("bottom");
  });
});
