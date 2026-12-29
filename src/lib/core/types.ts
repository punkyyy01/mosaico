export interface Provider {
  id: string;
  name: string;
  url: string;
  color: string;
}

export interface Tab {
  id: string;
  providerId: string;
  url: string;
  title: string;
  customTitle: string | null;
  pinned: boolean;
  zoom: number;
  neverSuspend: boolean;
  lastActive: number;
  favicon: string | null;
}

export interface Pane {
  type: "pane";
  id: string;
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

export interface Workspace {
  id: string;
  name: string;
  color: string;
  icon: string;
  root: Node;
  activePane: string;
  expandedPane: string | null;
}

export interface ClosedTab {
  tab: Tab;
  workspaceId: string;
  paneId: string;
  index: number;
}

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
  tabLayout: "vertical" | "horizontal";
  tabGrouping: "pane" | "provider";
  /** Orden elegido; los que no aparecen van al final. */
  providerOrder: string[];
  hiddenProviders: string[];
  favoriteProviders: string[];
}

export interface AppState {
  version: 1;
  /** Revisión del contenido dentro del formato 1 (2 = Mosaico 0.2). */
  revision: number;
  workspaces: Workspace[];
  activeWorkspace: string;
  tabs: Record<string, Tab>;
  closed: ClosedTab[];
  customProviders: Provider[];
  settings: Settings;
  sidebar: { visible: boolean; width: number; compact: boolean };
}
