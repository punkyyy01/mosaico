// Geometría de paneles: función pura árbol + rectángulo -> rectángulos.
import type { Direction, Node } from "./types";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PaneBox {
  id: string;
  rect: Rect;
}

export interface SplitterBox {
  id: string;
  dir: Direction;
  rect: Rect;
  /** Área completa de la división, para convertir un arrastre en proporción. */
  area: Rect;
}

export const MIN_PANE = { width: 280, height: 190 };
export const GAP = 5;
/** Alto de la cabecera de cada panel; coincide con --header. */
export const PANE_HEADER = 40;

export function minSize(node: Node): { width: number; height: number } {
  if (node.type === "pane") return MIN_PANE;
  const a = minSize(node.a);
  const b = minSize(node.b);
  return node.dir === "row"
    ? { width: a.width + b.width + GAP, height: Math.max(a.height, b.height) }
    : { width: Math.max(a.width, b.width), height: a.height + b.height + GAP };
}

/** Tamaño de `a` respetando mínimos; si no caben, se reparte en proporción a ellos. */
export function firstSize(total: number, ratio: number, minA: number, minB: number): number {
  const available = Math.max(0, total - GAP);
  if (minA + minB >= available) return Math.round((available * minA) / (minA + minB));
  return Math.round(Math.min(available - minB, Math.max(minA, available * ratio)));
}

export function computeLayout(root: Node, rect: Rect): { panes: PaneBox[]; splitters: SplitterBox[] } {
  const panes: PaneBox[] = [];
  const splitters: SplitterBox[] = [];
  const visit = (node: Node, area: Rect) => {
    if (node.type === "pane") {
      panes.push({ id: node.id, rect: area });
      return;
    }
    const row = node.dir === "row";
    const total = row ? area.width : area.height;
    const minA = minSize(node.a)[row ? "width" : "height"];
    const minB = minSize(node.b)[row ? "width" : "height"];
    const size = firstSize(total, node.ratio, minA, minB);
    const rest = Math.max(0, total - size - GAP);
    visit(node.a, row ? { ...area, width: size } : { ...area, height: size });
    splitters.push({
      id: node.id,
      dir: node.dir,
      area,
      rect: row
        ? { x: area.x + size, y: area.y, width: GAP, height: area.height }
        : { x: area.x, y: area.y + size, width: area.width, height: GAP },
    });
    visit(
      node.b,
      row
        ? { x: area.x + size + GAP, y: area.y, width: rest, height: area.height }
        : { x: area.x, y: area.y + size + GAP, width: area.width, height: rest },
    );
  };
  visit(root, rect);
  return { panes, splitters };
}

export function canSplit(pane: Rect, dir: Direction): boolean {
  return dir === "row" ? pane.width >= MIN_PANE.width * 2 + GAP : pane.height >= MIN_PANE.height * 2 + GAP;
}

export type DropZone = "center" | "left" | "right" | "top" | "bottom";

export function dropZone(rect: Rect, x: number, y: number): DropZone {
  const fx = (x - rect.x) / rect.width;
  const fy = (y - rect.y) / rect.height;
  const edges: [DropZone, number][] = [
    ["left", fx],
    ["right", 1 - fx],
    ["top", fy],
    ["bottom", 1 - fy],
  ];
  const [zone, distance] = edges.reduce((best, e) => (e[1] < best[1] ? e : best));
  return distance < 0.25 ? zone : "center";
}
