export interface Provider {
  id: string;
  name: string;
  url: string;
  color: string;
}

/** Una conversación. Su id identifica también su WebView y no cambia al moverla. */
export interface Conversation {
  id: string;
  providerId: string;
  url: string;
  title: string;
  customTitle: string | null;
  zoom: number;
  neverSuspend: boolean;
  lastActive: number;
  favicon: string | null;
}

export interface Pane {
  type: "pane";
  id: string;
  /** Pestañas internas (ids de conversación). */
  tabs: string[];
  active: string | null;
}

export type Direction = "row" | "column";

export interface Split {
  type: "split";
  id: string;
  dir: Direction;
  /** Fracción del espacio que ocupa `a`. */
  ratio: number;
  a: Node;
  b: Node;
}

export type Node = Pane | Split;

/**
 * Pestaña principal. Con una conversación es una pestaña individual; con varias, un
 * mosaico. No hay dos tipos: solo cambia lo que contiene el árbol.
 */
export interface MainTab {
  id: string;
  /** Nombre puesto por el usuario a un mosaico. */
  name: string | null;
  pinned: boolean;
  /** Plegado en la barra lateral. */
  collapsed: boolean;
  root: Node;
  activePane: string;
  expandedPane: string | null;
}

export interface Workspace {
  id: string;
  name: string;
  color: string;
  icon: string;
  tabs: MainTab[];
  activeTab: string | null;
}

export type ClosedItem =
  | {
      kind: "conversation";
      conversation: Conversation;
      workspaceId: string;
      mainId: string;
      paneId: string;
      index: number;
      mainIndex: number;
      pinned: boolean;
    }
  | { kind: "mosaic"; main: MainTab; conversations: Conversation[]; workspaceId: string; index: number };

export interface Settings {
  startup: "restore" | "fresh";
  defaultProvider: string;
  closeAction: "exit" | "tray" | "minimize";
  /** 0 = nunca suspender. */
  suspendMinutes: number;
  protectedProviders: string[];
  downloadMode: "default" | "folder" | "ask";
  downloadDir: string | null;
  externalLinks: "tab" | "browser";
  shortcuts: Record<string, string>;
  /** Abrir Claude Code directamente en una sesión de este PC (Remote Control). */
  remoteControl: boolean;
  /** null = %USERPROFILE%\\dev\\remoto. */
  remoteFolder: string | null;
  /** `vertical`: pestañas en la barra lateral; `horizontal`: en una tira superior. */
  tabLayout: "vertical" | "horizontal";
  /** Orden elegido; los que no aparecen van al final. */
  providerOrder: string[];
  hiddenProviders: string[];
  favoriteProviders: string[];
  theme: "graphite" | "terracotta" | "oled" | "light";
  /** null = el terracota propio del tema. */
  accent: string | null;
  showQuickAccess: boolean;
  titleBar: "integrated" | "system";
  /** La bienvenida ya se vio o se descartó. */
  welcomed: boolean;
  /** Últimas acciones ejecutadas desde el buscador. */
  recentActions: string[];
}

/** Forma de un mosaico sin contenido, para reutilizarla. */
export type Shape = { dir: Direction; ratio: number; a: Shape; b: Shape } | null;

export interface LayoutTemplate {
  id: string;
  name: string;
  shape: Shape;
}

export interface AppState {
  version: 2;
  /** 3 = Mosaico 0.3. */
  revision: number;
  workspaces: Workspace[];
  activeWorkspace: string;
  conversations: Record<string, Conversation>;
  closed: ClosedItem[];
  customProviders: Provider[];
  settings: Settings;
  /** Distribuciones guardadas por el usuario. */
  templates: LayoutTemplate[];
  sidebar: { visible: boolean; width: number; compact: boolean };
}
