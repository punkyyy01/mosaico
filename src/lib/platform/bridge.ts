// Única puerta entre la interfaz y el núcleo nativo.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";

export interface ViewSpec {
  id: string;
  url: string;
  zoom: number;
  rect: { x: number; y: number; width: number; height: number };
}

export interface ViewEvent {
  id: string;
  kind: string;
  value: unknown;
}

export interface ProcessInfo {
  pid: number;
  kind: "core" | "browser" | "renderer" | "gpu" | "utility" | "other";
  private_bytes: number;
  working_set: number;
  views: string[];
  ui: boolean;
}

export const stateLoad = () => invoke<{ data: string | null; source: "main" | "backup" | "none" }>("state_load");
export const stateSave = (data: string) => invoke<void>("state_save", { data });
export const statePreserve = () => invoke<void>("state_preserve");
export const viewsSync = (views: ViewSpec[]) => invoke<void>("views_sync", { views });
export const viewAction = (id: string, action: string) => invoke<void>("view_action", { id, action });
export const viewNavigate = (id: string, url: string) => invoke<void>("view_navigate", { id, url });
export const viewClose = (id: string) => invoke<void>("view_close", { id });
export const viewSuspend = (id: string) => invoke<void>("view_suspend", { id });
export const setShortcuts = (combos: string[]) => invoke<void>("set_shortcuts", { combos });
export const setBrowserPrefs = (prefs: { downloadDir: string | null; askDownload: boolean; externalLinksInBrowser: boolean }) =>
  invoke<void>("set_browser_prefs", { prefs });
export const clearWebData = () => invoke<void>("clear_web_data");
export const openExternal = (url: string) => invoke<void>("open_external", { url });
export const openDataDir = () => invoke<void>("open_data_dir");
export const pickFolder = () => invoke<string | null>("pick_folder");
export const requestDiagnostics = () => invoke<void>("diagnostics");
export const shellFocus = () => invoke<void>("shell_focus");
export const windowAction = (action: "exit" | "tray" | "minimize") => invoke<void>("window_action", { action });

export interface RemoteState {
  running: boolean;
  folder: string | null;
  sessionUrl: string | null;
  envUrl: string | null;
  error: string | null;
}

export const remoteStart = (folder: string | null) => invoke<RemoteState>("remote_start", { folder });
export const remoteStop = () => invoke<void>("remote_stop");
export const onRemoteState = (handler: (state: RemoteState) => void) =>
  listen<RemoteState>("remote-state", (e) => handler(e.payload));

export const viewsSnapshot = () => invoke<{ id: string; image: string }[]>("views_snapshot");
export const copyText = (text: string) => invoke<void>("copy_text", { text });

export const onViewEvent = (handler: (event: ViewEvent) => void) =>
  listen<ViewEvent>("view-event", (e) => handler(e.payload));
export const onCloseRequested = (handler: () => void) => listen("close-requested", handler);
export const onDiagnostics = (handler: (processes: ProcessInfo[]) => void) =>
  listen<ProcessInfo[]>("diagnostics", (e) => handler(e.payload));

// ---------- Ventana y barra de título integrada ----------

export const minimizeWindow = () => getCurrentWindow().minimize();
export const toggleMaximize = () => getCurrentWindow().toggleMaximize();
export const isMaximized = () => getCurrentWindow().isMaximized();
/** Pasa por el mismo camino que la X nativa: respeta «Al cerrar la ventana». */
export const closeWindow = () => getCurrentWindow().close();
/** Zona del botón maximizar, en píxeles físicos, para las distribuciones de Windows 11. */
export const maximizeArea = (rect: { x: number; y: number; width: number; height: number } | null) =>
  invoke<void>("window_maximize_area", { rect });
export const setChrome = (chrome: { dark: boolean; background: [number, number, number]; integrated: boolean }) =>
  invoke<void>("window_chrome", { chrome });
export const onMaximizeHover = (handler: (hover: boolean) => void) => listen<boolean>("maximize-hover", (e) => handler(e.payload));
