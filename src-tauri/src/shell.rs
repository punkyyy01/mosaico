//! Ventana principal (interfaz propia), bandeja y eventos de ventana.

use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Instant;

use windows::Win32::Foundation::HWND;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, Window, WindowEvent};

use crate::browser;

/// Peticiones de cierre sin respuesta de la interfaz.
static PENDING_CLOSE: AtomicU32 = AtomicU32::new(0);
static LAST_CLOSE: std::sync::Mutex<Option<Instant>> = std::sync::Mutex::new(None);

pub fn create_main(app: &mut tauri::App, data_dir: Option<PathBuf>) -> tauri::Result<()> {
    let mut builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("Mosaico")
        .inner_size(1280.0, 800.0)
        .min_inner_size(720.0, 480.0)
        .background_color(tauri::window::Color(21, 21, 23, 255))
        .theme(Some(tauri::Theme::Dark))
        // Barra de título integrada; la interfaz puede volver a la de Windows según la preferencia.
        .decorations(false)
        // El arrastre de archivos debe llegar a las páginas, no a Tauri.
        .disable_drag_drop_handler();
    if let Some(dir) = data_dir {
        builder = builder.data_directory(dir);
    }
    let window = builder.build()?;
    let handle = app.handle().clone();
    // HWND no es Send; viaja como entero hasta el hilo principal.
    let raw = window.hwnd()?.0 as isize;
    browser::native::tint_title_bar(HWND(raw as *mut _), [21, 21, 23], true);
    window.with_webview(move |platform| {
        browser::init(handle, HWND(raw as *mut _), platform.environment(), platform.controller());
    })?;
    Ok(())
}

pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        browser::set_window_hidden(false);
    }
}

fn ensure_tray(app: &AppHandle) -> tauri::Result<()> {
    if app.tray_by_id("main").is_some() {
        return Ok(());
    }
    let show = MenuItem::with_id(app, "show", "Mostrar Mosaico", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;
    let mut tray = TrayIconBuilder::with_id("main")
        .tooltip("Mosaico")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::DoubleClick { button: MouseButton::Left, .. } = event {
                show_main(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.build(app)?;
    Ok(())
}

/// Respuesta de la interfaz a una petición de cierre (tras guardar el estado).
pub fn apply_close(app: &AppHandle, action: &str) -> Result<(), String> {
    PENDING_CLOSE.store(0, Ordering::SeqCst);
    let window = app.get_webview_window("main").ok_or("sin ventana")?;
    let err = |e: tauri::Error| e.to_string();
    match action {
        "exit" => app.exit(0),
        "tray" => {
            ensure_tray(app).map_err(err)?;
            window.hide().map_err(err)?;
            browser::set_window_hidden(true);
        }
        "minimize" => window.minimize().map_err(err)?,
        _ => return Err("acción desconocida".into()),
    }
    Ok(())
}

pub fn on_window_event(window: &Window, event: &WindowEvent) {
    if window.label() != "main" {
        return;
    }
    match event {
        WindowEvent::CloseRequested { api, .. } => {
            // Si la interfaz no responde a dos intentos seguidos, se cierra igualmente.
            let mut last = LAST_CLOSE.lock().unwrap_or_else(|e| e.into_inner());
            if last.is_none_or(|t| t.elapsed().as_secs() > 10) {
                PENDING_CLOSE.store(0, Ordering::SeqCst);
            }
            *last = Some(Instant::now());
            if PENDING_CLOSE.fetch_add(1, Ordering::SeqCst) == 0 {
                api.prevent_close();
                let _ = window.emit_to("main", "close-requested", ());
            }
        }
        WindowEvent::Moved(_) => browser::parent_moved(),
        WindowEvent::Resized(size) => browser::set_window_hidden(size.width == 0 || size.height == 0),
        _ => {}
    }
}
