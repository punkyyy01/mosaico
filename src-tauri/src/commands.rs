//! Única superficie IPC. Los comandos son síncronos: se ejecutan en el hilo principal,
//! que es el propietario de los objetos COM de WebView2.

use tauri::{AppHandle, Manager, State};

use crate::browser::{self, Prefs, ViewSpec};
use crate::persistence::{self, Loaded};
use crate::remote::{self, RemoteState};
use crate::{security, shell, AppPaths};

#[tauri::command]
pub fn state_load(paths: State<AppPaths>) -> Loaded {
    persistence::load(&paths.data)
}

#[tauri::command]
pub fn state_save(paths: State<AppPaths>, data: String) -> Result<(), String> {
    persistence::save(&paths.data, &data).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn views_sync(views: Vec<ViewSpec>) {
    browser::sync(views);
}

#[tauri::command]
pub fn view_action(id: String, action: String) -> Result<(), String> {
    browser::action(&id, &action)
}

#[tauri::command]
pub fn view_navigate(id: String, url: String) -> Result<(), String> {
    let url = security::web_url(&url).ok_or("URL no permitida")?;
    browser::navigate(&id, url.as_str())
}

#[tauri::command]
pub fn view_close(id: String) {
    browser::close(&id);
}

#[tauri::command]
pub fn view_suspend(id: String) {
    browser::suspend(&id);
}

#[tauri::command]
pub fn set_shortcuts(combos: Vec<String>) {
    browser::set_shortcuts(combos);
}

#[tauri::command]
pub fn set_browser_prefs(prefs: Prefs) {
    browser::set_prefs(prefs);
}

#[tauri::command]
pub fn clear_web_data() -> Result<(), String> {
    browser::clear_data()
}

#[tauri::command]
pub fn open_external(url: String) -> Result<(), String> {
    let url = security::web_url(&url).ok_or("URL no permitida")?;
    browser::native::open_path(url.as_str())
}

#[tauri::command]
pub fn open_data_dir(paths: State<AppPaths>) -> Result<(), String> {
    browser::native::open_path(&paths.data.to_string_lossy())
}

#[tauri::command]
pub fn pick_folder(app: AppHandle) -> Option<String> {
    let owner = app.get_webview_window("main")?.hwnd().ok()?;
    browser::native::pick_folder(owner)
}

#[tauri::command]
pub fn diagnostics() -> Result<(), String> {
    crate::diagnostics::request()
}

#[tauri::command]
pub fn shell_focus() {
    browser::focus_shell();
}

#[tauri::command]
pub fn window_action(app: AppHandle, action: String) -> Result<(), String> {
    shell::apply_close(&app, &action)
}

#[tauri::command]
pub fn remote_start(app: AppHandle, folder: Option<String>) -> RemoteState {
    remote::start(&app, folder)
}

#[tauri::command]
pub fn remote_stop(app: AppHandle) {
    remote::stop(&app);
}

#[tauri::command]
pub fn remote_status() -> RemoteState {
    remote::state()
}
