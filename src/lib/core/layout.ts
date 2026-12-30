// Geometría de paneles: funciones puras sobre el árbol de distribución.
import type { Direction, Node, Pane } from "./types";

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
export const GAP = 6;
/** Alto de la cabecera de cada panel; coincide con --header. */
export const PANE_HEADER = 34;
/** Borde de cada panel: la vista web se dibuja por dentro para que el panel activo se vea. */
export const PANE_BORDER = 1;
/** Franja junto al borde de la superficie que divide la distribución completa. */
export const EDGE = 22;

export function panesOf(node: Node): Pane[] {
  return node.type === "pane" ? [node] : [...panesOf(node.a), ...panesOf(node.b)];
}

export function minSize(node: Node): { width: number; height: number } {
  if (node.type === "pane") return MIN_PANE;
  const a = minSize(node.a);
  const b = minSize(node.b);
  return node.dir === "row"
    ? { width: a.width + b.width + GAP, height: Math.max(a.height, b.height) }
    : { width: Math.max(a.width, b.width), height: a.height + b.height + GAP };
}

export function fits(node: Node, area: Rect): boolean {
  const min = minSize(node);
  return min.width <= area.width && min.height <= area.height;
}

/** Cuántas columnas (`row`) o filas (`column`) ocupa un subárbol. */
export function span(node: Node, dir: Direction): number {
  if (node.type === "pane") return 1;
  const a = span(node.a, dir);
  const b = span(node.b, dir);
  return node.dir === dir ? a + b : Math.max(a, b);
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

/** Rectángulos en una cuadrícula unitaria, para el icono de distribución. */
export function miniLayout(node: Node, rect: Rect = { x: 0, y: 0, width: 1, height: 1 }): Rect[] {
  if (node.type === "pane") return [rect];
  const r = Math.min(0.75, Math.max(0.25, node.ratio));
  return node.dir === "row"
    ? [
        ...miniLayout(node.a, { ...rect, width: rect.width * r }),
        ...miniLayout(node.b, { ...rect, x: rect.x + rect.width * r, width: rect.width * (1 - r) }),
      ]
    : [
        ...miniLayout(node.a, { ...rect, height: rect.height * r }),
        ...miniLayout(node.b, { ...rect, y: rect.y + rect.height * r, height: rect.height * (1 - r) }),
      ];
}

export function canSplit(pane: Rect, dir: Direction): boolean {
  return dir === "row" ? pane.width >= MIN_PANE.width * 2 + GAP : pane.height >= MIN_PANE.height * 2 + GAP;
}

export type Side = "left" | "right" | "top" | "bottom";
export type DropZone = "center" | Side;

/** `previous`: la zona anterior en ese panel; se mantiene junto a la frontera para no parpadear. */
export function dropZone(rect: Rect, x: number, y: number, previous?: DropZone): DropZone {
  const fx = (x - rect.x) / rect.width;
  const fy = (y - rect.y) / rect.height;
  const edges: [Side, number][] = [
    ["left", fx],
    ["right", 1 - fx],
    ["top", fy],
    ["bottom", 1 - fy],
  ];
  const [zone, distance] = edges.reduce((best, e) => (e[1] < best[1] ? e : best));
  const next: DropZone = distance < 0.25 ? zone : "center";
  if (!previous || previous === next) return next;
  const margin = 0.03;
  if (previous === "center") return distance > 0.25 - margin ? "center" : next;
  const held = edges.find((e) => e[0] === previous)![1];
  return held < 0.25 + margin && held - distance < margin ? previous : next;
}

/** Borde exterior de la superficie bajo el puntero, si está en la franja. */
export function outerZone(area: Rect, x: number, y: number): Side | null {
  if (x < area.x || y < area.y || x > area.x + area.width || y > area.y + area.height) return null;
  const distances: [Side, number][] = [
    ["left", x - area.x],
    ["right", area.x + area.width - x],
    ["top", y - area.y],
    ["bottom", area.y + area.height - y],
  ];
  const [side, distance] = distances.reduce((best, e) => (e[1] < best[1] ? e : best));
  return distance <= EDGE ? side : null;
}
