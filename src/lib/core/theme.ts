// Temas y color de acento. Los colores de superficie viven en styles/tokens.css; aquí solo lo
// que hace falta en TypeScript: nombres, muestras para Configuración y la barra de Windows.
import type { Settings } from "./types";

export type ThemeId = Settings["theme"];

export interface Theme {
  id: ThemeId;
  name: string;
  help: string;
  dark: boolean;
  /** Fondo, superficie, texto y acento propio; coinciden con tokens.css. */
  bg: string;
  surface: string;
  text: string;
  accent: string;
}

export const THEMES: Theme[] = [
  { id: "graphite", name: "Grafito", help: "Gris neutro para todo el día", dark: true, bg: "#151517", surface: "#1d1d20", text: "#ededef", accent: "#d97757" },
  { id: "terracotta", name: "Terracota", help: "Grises cálidos, con barro", dark: true, bg: "#1f1815", surface: "#29201c", text: "#f3ebe6", accent: "#e07f5c" },
  { id: "oled", name: "OLED", help: "Negro puro", dark: true, bg: "#000000", surface: "#0b0b0c", text: "#ececee", accent: "#dd7a58" },
  { id: "light", name: "Claro", help: "Papel neutro", dark: false, bg: "#e9e9ec", surface: "#fbfbfc", text: "#1c1c20", accent: "#b4532f" },
];

export const ACCENTS = ["#d97757", "#e0a03e", "#4fa67a", "#3f9fb0", "#5b8def", "#8f7be8", "#cf6a9b", "#8e939c"];

export const themeOf = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[0];

function luminance(hex: string): number {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Texto sobre el acento: el de más contraste entre casi negro y blanco. */
export function onAccent(hex: string): string {
  const l = luminance(hex);
  return (l + 0.05) / 0.06 >= 1.05 / (l + 0.05) ? "#17100d" : "#ffffff";
}

export const hexRgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
