// Atajos centralizados. El formato de combinación debe coincidir con `src-tauri/src/keys.rs`.

export const ACTIONS = [
  { id: "newTab", label: "Nueva pestaña principal", combo: "Ctrl+T" },
  { id: "closeTab", label: "Cerrar la conversación activa", combo: "Ctrl+W" },
  { id: "reopenTab", label: "Recuperar lo último cerrado", combo: "Ctrl+Shift+T" },
  { id: "nextTab", label: "Pestaña o mosaico siguiente", combo: "Ctrl+Tab" },
  { id: "prevTab", label: "Pestaña o mosaico anterior", combo: "Ctrl+Shift+Tab" },
  { id: "nextInner", label: "Pestaña interna siguiente", combo: "Ctrl+PageDown" },
  { id: "prevInner", label: "Pestaña interna anterior", combo: "Ctrl+PageUp" },
  { id: "search", label: "Buscar y ejecutar acciones", combo: "Ctrl+K" },
  { id: "settings", label: "Abrir configuración", combo: "Ctrl+Comma" },
  { id: "toggleSidebar", label: "Mostrar u ocultar barra lateral", combo: "Ctrl+Shift+B" },
  { id: "splitRight", label: "Dividir panel a la derecha", combo: "Ctrl+Shift+D" },
  { id: "splitDown", label: "Dividir panel hacia abajo", combo: "Ctrl+Shift+E" },
  { id: "expandPane", label: "Expandir o restaurar panel", combo: "Ctrl+Shift+Enter" },
  { id: "focusMode", label: "Modo de concentración", combo: "Ctrl+Shift+F" },
  { id: "showAddress", label: "Ver o editar la dirección", combo: "Ctrl+L" },
  { id: "nextPane", label: "Panel siguiente", combo: "F6" },
  { id: "nextWorkspace", label: "Espacio siguiente", combo: "Ctrl+Shift+PageDown" },
  { id: "prevWorkspace", label: "Espacio anterior", combo: "Ctrl+Shift+PageUp" },
  { id: "tab1", label: "Ir a la pestaña principal 1", combo: "Ctrl+1" },
  { id: "tab2", label: "Ir a la pestaña principal 2", combo: "Ctrl+2" },
  { id: "tab3", label: "Ir a la pestaña principal 3", combo: "Ctrl+3" },
  { id: "tab4", label: "Ir a la pestaña principal 4", combo: "Ctrl+4" },
  { id: "tab5", label: "Ir a la pestaña principal 5", combo: "Ctrl+5" },
  { id: "tab6", label: "Ir a la pestaña principal 6", combo: "Ctrl+6" },
  { id: "tab7", label: "Ir a la pestaña principal 7", combo: "Ctrl+7" },
  { id: "tab8", label: "Ir a la pestaña principal 8", combo: "Ctrl+8" },
  { id: "tab9", label: "Ir a la pestaña principal 9", combo: "Ctrl+9" },
] as const;

export type ActionId = (typeof ACTIONS)[number]["id"];

export function defaultShortcuts(): Record<string, string> {
  return Object.fromEntries(ACTIONS.map((a) => [a.id, a.combo]));
}

const NAMED: Record<string, string> = {
  Tab: "Tab",
  Enter: "Enter",
  Space: "Space",
  PageUp: "PageUp",
  PageDown: "PageDown",
  End: "End",
  Home: "Home",
  ArrowLeft: "Left",
  ArrowUp: "Up",
  ArrowRight: "Right",
  ArrowDown: "Down",
  Comma: "Comma",
  Period: "Period",
  NumpadEnter: "Enter",
};

export interface KeyLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function comboFromEvent(e: KeyLike): string | null {
  let name: string | null = null;
  if (/^[a-z]$/i.test(e.key)) name = e.key.toUpperCase();
  else if (/^Key[A-Z]$/.test(e.code)) name = e.code.slice(3);
  else if (/^Digit[0-9]$/.test(e.code)) name = e.code.slice(5);
  else if (/^F([1-9]|1[0-2])$/.test(e.code)) name = e.code;
  else name = NAMED[e.code] ?? null;
  if (!name) return null;
  return `${e.ctrlKey ? "Ctrl+" : ""}${e.altKey ? "Alt+" : ""}${e.shiftKey ? "Shift+" : ""}${name}`;
}

/** Motivo por el que no se puede asignar una combinación, o null si es válida. */
export function rejectReason(combo: string): string | null {
  const isFunctionKey = /(^|\+)F\d+$/.test(combo);
  if (!isFunctionKey && !/(Ctrl|Alt)\+/.test(combo)) return "Debe incluir Ctrl o Alt (o ser una tecla F).";
  if (combo.startsWith("Ctrl+Alt+")) return "Ctrl+Alt equivale a AltGr y rompería la escritura de símbolos.";
  if (/^Ctrl\+[ACVXYZ]$/.test(combo)) return "Está reservada para editar texto.";
  if (combo === "Alt+F4") return "La reserva Windows.";
  return null;
}
