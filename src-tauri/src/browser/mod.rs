//! Gestor de vistas: un `CoreWebView2Controller` propio por pestaña, hijo de la ventana
//! principal y en el perfil "web". No son webviews de Tauri: no existe ningún puente IPC.

mod events;
pub mod native;

use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
use std::path::PathBuf;

use tauri::{AppHandle, Emitter};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::{
    CallDevToolsProtocolMethodCompletedHandler, CreateCoreWebView2ControllerCompletedHandler, ExecuteScriptCompletedHandler,
    TrySuspendCompletedHandler,
};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::UI::Shell::{DefSubclassProc, SetWindowSubclass};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DestroyWindow, SetWindowPos, ShowWindow, HWND_TOP, SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_HIDE, WM_SETFOCUS,
    WS_CHILD, WS_CLIPCHILDREN, WS_CLIPSIBLINGS,
};
use windows_core::{w, Interface, BOOL, HSTRING};

pub const PROFILE: &str = "web";
/// Vista temporal usada solo para borrar datos cuando no hay ninguna pestaña cargada.
const CLEANER: &str = "__cleaner";

#[derive(serde::Deserialize, Clone, Copy, Default)]
pub struct Rect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// Una vista que debe estar visible ahora. Las no incluidas se ocultan.
#[derive(serde::Deserialize)]
pub struct ViewSpec {
    pub id: String,
    pub url: String,
    pub zoom: f64,
    /// Píxeles físicos relativos al área cliente.
    pub rect: Rect,
}

#[derive(serde::Deserialize, Default, Clone)]
#[serde(rename_all = "camelCase", default)]
pub struct Prefs {
    pub download_dir: Option<String>,
    pub ask_download: bool,
    pub external_links_in_browser: bool,
}

#[derive(serde::Serialize, Clone)]
pub struct ViewEvent<'a> {
    pub id: &'a str,
    pub kind: &'a str,
    pub value: serde_json::Value,
}

struct View {
    /// Ventana anfitriona propia: fija la posición y el orden sobre la interfaz.
    host: HWND,
    controller: Option<ICoreWebView2Controller>,
    url: String,
    zoom: f64,
    rect: Rect,
    visible: bool,
    downloads: u32,
}

struct Manager {
    app: AppHandle,
    hwnd: HWND,
    env: ICoreWebView2Environment,
    shell: ICoreWebView2Controller,
    views: HashMap<String, View>,
    shortcuts: HashSet<String>,
    prefs: Prefs,
    window_hidden: bool,
    /// Vista que debe tener el teclado; `None` si es de la interfaz propia.
    keyboard: Option<String>,
}

thread_local! {
    static MANAGER: RefCell<Option<Manager>> = const { RefCell::new(None) };
}

/// No llamar a COM dentro del cierre: puede bombear mensajes y reentrar.
fn with<R>(f: impl FnOnce(&mut Manager) -> R) -> Option<R> {
    MANAGER.with(|m| m.try_borrow_mut().ok().and_then(|mut m| m.as_mut().map(f)))
}

pub fn emit(id: &str, kind: &str, value: serde_json::Value) {
    if let Some(app) = with(|m| m.app.clone()) {
        let _ = app.emit_to("main", "view-event", ViewEvent { id, kind, value });
    }
}

pub fn init(app: AppHandle, hwnd: HWND, env: ICoreWebView2Environment, shell: ICoreWebView2Controller) {
    // La interfaz propia no necesita atajos de navegador (recargar, imprimir, zoom…).
    unsafe {
        if let Ok(webview) = shell.CoreWebView2() {
            if let Ok(settings) = webview.Settings() {
                let _ = settings.SetIsZoomControlEnabled(false);
                let _ = settings.SetIsStatusBarEnabled(false);
                if let Ok(s3) = settings.cast::<ICoreWebView2Settings3>() {
                    let _ = s3.SetAreBrowserAcceleratorKeysEnabled(false);
                }
            }
        }
    }
    MANAGER.with(|m| {
        *m.borrow_mut() = Some(Manager {
            app,
            hwnd,
            env,
            shell,
            views: HashMap::new(),
            shortcuts: HashSet::new(),
            prefs: Prefs::default(),
            window_hidden: false,
            keyboard: None,
        })
    });
    unsafe {
        // Instalada después de la de wry: se ejecuta antes y puede corregir lo que ella haga.
        let _ = SetWindowSubclass(hwnd, Some(window_proc), 1, 0);
    }
}

/// Al reactivar la ventana (Alt+Tab, restaurar) wry lleva el foco a la interfaz. Las teclas
/// acabarían en el último botón pulsado, así que se devuelve a la conversación que lo tenía.
unsafe extern "system" fn window_proc(hwnd: HWND, msg: u32, wparam: WPARAM, lparam: LPARAM, _id: usize, _data: usize) -> LRESULT {
    let target = (msg == WM_SETFOCUS).then(keyboard_owner).flatten();
    let result = unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) };
    if let Some(id) = target {
        give_keyboard(&id);
    }
    result
}

fn keyboard_owner() -> Option<String> {
    with(|m| m.keyboard.clone()).flatten()
}

/// Solo si la vista existe y está a la vista: a una oculta no se le puede dar el foco.
fn give_keyboard(id: &str) {
    let controller = with(|m| {
        let hidden = m.window_hidden;
        m.views.get(id).filter(|v| v.visible && !hidden).and_then(|v| v.controller.clone())
    })
    .flatten();
    if let Some(controller) = controller {
        unsafe {
            let _ = controller.MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        }
    }
}

pub fn keyboard_taken(id: &str) {
    with(|m| m.keyboard = Some(id.to_string()));
}

fn controller(id: &str) -> Option<ICoreWebView2Controller> {
    with(|m| m.views.get(id).and_then(|v| v.controller.clone())).flatten()
}

fn webview(id: &str) -> Option<ICoreWebView2> {
    unsafe { controller(id)?.CoreWebView2().ok() }
}

pub fn environment() -> Option<ICoreWebView2Environment> {
    with(|m| m.env.clone())
}

pub fn app() -> Option<AppHandle> {
    with(|m| m.app.clone())
}

pub fn parent() -> Option<HWND> {
    with(|m| m.hwnd)
}

/// (id, URL actual) de cada vista cargada.
pub fn loaded_urls() -> Vec<(String, String)> {
    with(|m| {
        m.views
            .iter()
            .filter(|(_, v)| v.controller.is_some())
            .map(|(id, v)| (id.clone(), v.url.clone()))
            .collect()
    })
    .unwrap_or_default()
}

fn update_url(id: &str, url: &str) {
    with(|m| {
        if let Some(v) = m.views.get_mut(id) {
            v.url = url.to_string();
        }
    });
}

fn prefs() -> Prefs {
    with(|m| m.prefs.clone()).unwrap_or_default()
}

fn is_shortcut(combo: &str) -> bool {
    with(|m| m.shortcuts.contains(combo)).unwrap_or(false)
}

fn count_download(id: &str, delta: i32) {
    let count = with(|m| {
        m.views.get_mut(id).map(|v| {
            v.downloads = v.downloads.saturating_add_signed(delta);
            v.downloads
        })
    })
    .flatten();
    if let Some(count) = count {
        emit(id, "downloads", count.into());
    }
}

/// Aplica a un controller el estado deseado (posición, visibilidad y prioridad de memoria).
fn apply(id: &str) {
    let Some((Some(controller), host, rect, visible)) = with(|m| {
        let hidden = m.window_hidden;
        m.views.get(id).map(|v| (v.controller.clone(), v.host, v.rect, v.visible && !hidden))
    })
    .flatten() else {
        return;
    };
    unsafe {
        if visible {
            let (x, y) = (rect.x.round() as i32, rect.y.round() as i32);
            let width = (rect.x + rect.width).round() as i32 - x;
            let height = (rect.y + rect.height).round() as i32 - y;
            // HWND_TOP: la interfaz propia queda siempre por debajo de las páginas.
            let _ = SetWindowPos(host, Some(HWND_TOP), x, y, width, height, SWP_NOACTIVATE | SWP_SHOWWINDOW);
            let _ = controller.SetBounds(RECT { left: 0, top: 0, right: width, bottom: height });
        } else {
            let _ = ShowWindow(host, SW_HIDE);
        }
        let mut was = BOOL(0);
        let _ = controller.IsVisible(&mut was);
        if was.as_bool() != visible {
            let _ = controller.SetIsVisible(visible);
            if let Ok(wv) = controller.CoreWebView2() {
                // Reduce memoria de las páginas ocultas sin pausar sus scripts.
                if let Ok(wv19) = wv.cast::<ICoreWebView2_19>() {
                    let level = if visible {
                        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
                    } else {
                        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
                    };
                    let _ = wv19.SetMemoryUsageTargetLevel(level);
                }
            }
            if visible {
                emit(id, "suspended", false.into());
                // El foco pudo pedirse antes de que la vista existiera o se mostrara.
                if keyboard_owner().as_deref() == Some(id) {
                    give_keyboard(id);
                }
            }
        }
    }
}

pub fn sync(specs: Vec<ViewSpec>) {
    let Some((create, ids)) = with(|m| {
        for v in m.views.values_mut() {
            v.visible = false;
        }
        let mut create = Vec::new();
        for spec in specs {
            if let Some(v) = m.views.get_mut(&spec.id) {
                v.rect = spec.rect;
                v.visible = true;
            } else if crate::security::web_url(&spec.url).is_some() {
                m.views.insert(
                    spec.id.clone(),
                    View {
                        host: HWND::default(),
                        controller: None,
                        url: spec.url,
                        zoom: spec.zoom,
                        rect: spec.rect,
                        visible: true,
                        downloads: 0,
                    },
                );
                create.push(spec.id);
            }
        }
        (create, m.views.keys().cloned().collect::<Vec<_>>())
    }) else {
        return;
    };
    for id in ids {
        apply(&id);
    }
    for id in create {
        if let Err(e) = create_view(id.clone()) {
            discard(&id);
            emit(&id, "failed", format!("No se pudo crear la vista: {e}").into());
        }
    }
}

fn create_view(id: String) -> windows_core::Result<()> {
    let Some((env, parent)) = with(|m| (m.env.clone(), m.hwnd)) else {
        return Ok(());
    };
    unsafe {
        let host = CreateWindowExW(
            Default::default(),
            w!("STATIC"),
            None,
            WS_CHILD | WS_CLIPCHILDREN | WS_CLIPSIBLINGS,
            0,
            0,
            0,
            0,
            Some(parent),
            None,
            None,
            None,
        )?;
        with(|m| {
            if let Some(v) = m.views.get_mut(&id) {
                v.host = host;
            }
        });
        let env10: ICoreWebView2Environment10 = env.cast()?;
        let options = env10.CreateCoreWebView2ControllerOptions()?;
        options.SetProfileName(&HSTRING::from(PROFILE))?;
        let handler = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(
            move |result, controller| {
                match (result, controller) {
                    (Ok(()), Some(controller)) => ready(&id, controller),
                    (result, _) => {
                        discard(&id);
                        let detail = result.err().map(|e| e.message()).unwrap_or_default();
                        emit(&id, "failed", format!("No se pudo crear la vista. {detail}").into());
                    }
                }
                Ok(())
            },
        ));
        env10.CreateCoreWebView2ControllerWithOptions(host, &options, &handler)
    }
}

/// El controller ya existe: conectar eventos y navegar.
fn ready(id: &str, controller: ICoreWebView2Controller) {
    let wanted = with(|m| {
        m.views.get_mut(id).map(|v| {
            v.controller = Some(controller.clone());
            (v.url.clone(), v.zoom)
        })
    })
    .flatten();
    // La pestaña se cerró mientras se creaba.
    let Some((url, zoom)) = wanted else {
        unsafe {
            let _ = controller.Close();
        }
        return;
    };
    unsafe {
        let _ = controller.SetIsVisible(false);
        let _ = controller.SetZoomFactor(zoom.clamp(0.25, 4.0));
    }
    apply(id);
    if id == CLEANER {
        run_clear(true);
        return;
    }
    if let Err(e) = events::attach(id, &controller) {
        emit(id, "failed", format!("Error al preparar la vista: {}", e.message()).into());
    }
    if let Ok(wv) = unsafe { controller.CoreWebView2() } {
        unsafe {
            let _ = wv.Navigate(&HSTRING::from(url));
        }
    }
}

/// Quita la vista y libera su controller y su ventana anfitriona.
fn discard(id: &str) {
    let Some(view) = with(|m| m.views.remove(id)).flatten() else { return };
    unsafe {
        if let Some(controller) = view.controller {
            let _ = controller.Close();
        }
        if !view.host.is_invalid() {
            let _ = DestroyWindow(view.host);
        }
    }
}

pub fn close(id: &str) {
    discard(id);
}

pub fn navigate(id: &str, url: &str) -> Result<(), String> {
    match webview(id) {
        Some(wv) => unsafe { wv.Navigate(&HSTRING::from(url)).map_err(|e| e.message()) },
        None => {
            update_url(id, url);
            Ok(())
        }
    }
}

pub fn action(id: &str, action: &str) -> Result<(), String> {
    if action == "focus" {
        keyboard_taken(id);
        give_keyboard(id);
        return Ok(());
    }
    let (Some(controller), Some(wv)) = (controller(id), webview(id)) else {
        return Ok(());
    };
    let result = unsafe {
        match action {
            "back" => wv.GoBack(),
            "forward" => wv.GoForward(),
            "reload" => wv.Reload(),
            "stop" => wv.Stop(),
            "zoomIn" | "zoomOut" | "zoomReset" => {
                let mut zoom = 1.0;
                let _ = controller.ZoomFactor(&mut zoom);
                let next = match action {
                    "zoomIn" => zoom * 1.1,
                    "zoomOut" => zoom / 1.1,
                    _ => 1.0,
                };
                let next = next.clamp(0.25, 4.0);
                // El evento de cambio de zoom no salta al asignarlo por código.
                controller.SetZoomFactor(next).inspect(|()| emit(id, "zoom", next.into()))
            }
            "print" => wv.cast::<ICoreWebView2_16>().and_then(|w| {
                w.ShowPrintUI(COREWEBVIEW2_PRINT_DIALOG_KIND_BROWSER)
            }),
            _ => return Err("acción desconocida".into()),
        }
    };
    result.map_err(|e| e.message())
}

/// Suspende una pestaña oculta salvo que tenga audio, descargas o texto sin enviar.
pub fn suspend(id: &str) {
    let Some((visible, downloads)) = with(|m| m.views.get(id).map(|v| (v.visible, v.downloads))).flatten()
    else {
        return;
    };
    let Some(wv) = webview(id) else { return };
    if visible && !with(|m| m.window_hidden).unwrap_or(false) {
        return;
    }
    if downloads > 0 {
        return emit(id, "suspendSkipped", "descarga en curso".into());
    }
    let mut audio = BOOL(0);
    if let Ok(wv8) = wv.cast::<ICoreWebView2_8>() {
        unsafe {
            let _ = wv8.IsDocumentPlayingAudio(&mut audio);
        }
    }
    if audio.as_bool() {
        return emit(id, "suspendSkipped", "reproduciendo audio".into());
    }
    // Solo devuelve un booleano; no se extrae el texto de la página.
    const DRAFT: &str = "(()=>[...document.querySelectorAll('textarea,[contenteditable=\"\"],[contenteditable=true],input[type=text]')].some(e=>((e.value??e.textContent)||'').trim().length>0))()";
    let id = id.to_string();
    let target = wv.clone();
    let handler = ExecuteScriptCompletedHandler::create(Box::new(move |result, json| {
        if result.is_err() || json != "false" {
            emit(&id, "suspendSkipped", "hay texto sin enviar".into());
        } else {
            try_suspend(&id, &target);
        }
        Ok(())
    }));
    unsafe {
        let _ = wv.ExecuteScript(&HSTRING::from(DRAFT), &handler);
    }
}

fn try_suspend(id: &str, wv: &ICoreWebView2) {
    let still_hidden = with(|m| m.views.get(id).map(|v| !v.visible || m.window_hidden)).flatten();
    if still_hidden != Some(true) {
        return;
    }
    let Ok(wv3) = wv.cast::<ICoreWebView2_3>() else { return };
    let id = id.to_string();
    let handler = TrySuspendCompletedHandler::create(Box::new(move |result, done| {
        if result.is_ok() && done {
            emit(&id, "suspended", true.into());
        }
        Ok(())
    }));
    unsafe {
        let _ = wv3.TrySuspend(&handler);
    }
}

#[derive(serde::Serialize)]
pub struct Shot {
    pub id: String,
    /// Imagen JPEG en data URL. Vive solo en memoria de la interfaz propia.
    pub image: String,
}

/// Captura las vistas visibles para pintarlas detrás de un diálogo o durante un arrastre:
/// las páginas son ventanas nativas y taparían cualquier elemento de la interfaz.
/// Usa el protocolo de DevTools con `fromSurface: false`: `CapturePreview` espera un
/// fotograma nuevo y tardaba 1,5 s en páginas reales. No ejecuta nada dentro de la página.
pub fn snapshot(sender: std::sync::mpsc::Sender<Shot>) {
    let ids: Vec<String> = with(|m| {
        m.views.iter().filter(|(_, v)| v.visible && v.controller.is_some()).map(|(id, _)| id.clone()).collect()
    })
    .unwrap_or_default();
    for id in ids {
        let Some(wv) = webview(&id) else { continue };
        let sender = sender.clone();
        let handler = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(move |result, json| {
            if result.is_ok() {
                let data = serde_json::from_str::<serde_json::Value>(&json).ok();
                if let Some(data) = data.as_ref().and_then(|v| v["data"].as_str()) {
                    let _ = sender.send(Shot { id, image: format!("data:image/jpeg;base64,{data}") });
                }
            }
            Ok(())
        }));
        unsafe {
            let _ = wv.CallDevToolsProtocolMethod(
                w!("Page.captureScreenshot"),
                w!(r#"{"format":"jpeg","quality":80,"fromSurface":false}"#),
                &handler,
            );
        }
    }
}

pub fn set_shortcuts(combos: Vec<String>) {
    with(|m| m.shortcuts = combos.into_iter().collect());
}

pub fn set_prefs(prefs: Prefs) {
    with(|m| m.prefs = prefs);
}

pub fn parent_moved() {
    let controllers: Vec<_> =
        with(|m| m.views.values().filter_map(|v| v.controller.clone()).collect()).unwrap_or_default();
    for c in controllers {
        unsafe {
            let _ = c.NotifyParentWindowPositionChanged();
        }
    }
}

pub fn set_window_hidden(hidden: bool) {
    let ids = with(|m| {
        if m.window_hidden == hidden {
            return Vec::new();
        }
        m.window_hidden = hidden;
        m.views.keys().cloned().collect()
    })
    .unwrap_or_default();
    for id in ids {
        apply(&id);
    }
}

pub fn focus_shell() {
    if let Some(shell) = with(|m| {
        m.keyboard = None;
        m.shell.clone()
    }) {
        unsafe {
            let _ = shell.MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        }
    }
}

/// Borra cookies, almacenamiento y caché del perfil "web" (cierra sesión en todos los servicios).
pub fn clear_data() -> Result<(), String> {
    let loaded = with(|m| m.views.values().any(|v| v.controller.is_some())).unwrap_or(false);
    if loaded {
        run_clear(false);
        return Ok(());
    }
    with(|m| {
        m.views.insert(
            CLEANER.into(),
            View {
                host: HWND::default(),
                controller: None,
                url: "about:blank".into(),
                zoom: 1.0,
                rect: Rect::default(),
                visible: false,
                downloads: 0,
            },
        )
    });
    create_view(CLEANER.into()).map_err(|e| e.message())
}

fn run_clear(temporary: bool) {
    let target = with(|m| {
        m.views.iter().find_map(|(id, v)| v.controller.is_some().then(|| id.clone()))
    })
    .flatten();
    let done = move |ok: bool| {
        if temporary {
            close(CLEANER);
        }
        emit("", "dataCleared", ok.into());
    };
    let profile = target.and_then(|id| webview(&id)).and_then(|wv| unsafe {
        wv.cast::<ICoreWebView2_13>()
            .and_then(|w| w.Profile())
            .and_then(|p| p.cast::<ICoreWebView2Profile2>())
            .ok()
    });
    let Some(profile) = profile else { return done(false) };
    let handler = webview2_com::ClearBrowsingDataCompletedHandler::create(Box::new(move |result| {
        done(result.is_ok());
        Ok(())
    }));
    unsafe {
        let _ = profile.ClearBrowsingDataAll(&handler);
    }
}

pub fn download_dir() -> Option<PathBuf> {
    prefs().download_dir.map(PathBuf::from).filter(|p| p.is_dir())
}
