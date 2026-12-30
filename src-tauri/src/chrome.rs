//! Marco de la ventana: tema, barra de título integrada y la zona del botón maximizar.
//!
//! Windows 11 ofrece sus distribuciones de ajuste a la ventana bajo el cursor que responda
//! `HTMAXBUTTON`. Como la interfaz es una vista web, se coloca encima de su botón una ventana
//! hija invisible que solo hace eso (el mismo recurso que usa Windows Terminal).

use std::cell::Cell;
use std::sync::OnceLock;

use serde::Deserialize;
use tauri::{AppHandle, Emitter, Manager};
use windows::core::w;
use windows::Win32::Foundation::{COLORREF, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{TrackMouseEvent, TME_LEAVE, TME_NONCLIENT, TRACKMOUSEEVENT};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetParent, IsZoomed, RegisterClassExW, SetLayeredWindowAttributes,
    SetWindowPos, ShowWindow, HTMAXBUTTON, HWND_TOP, LWA_ALPHA, SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_MAXIMIZE, SW_RESTORE,
    WM_NCHITTEST, WM_NCLBUTTONDBLCLK, WM_NCLBUTTONDOWN, WM_NCLBUTTONUP, WM_NCMOUSEMOVE, WNDCLASSEXW, WS_CHILD,
    WS_CLIPSIBLINGS, WS_EX_LAYERED, WS_EX_NOREDIRECTIONBITMAP,
};

use crate::browser;

const WM_NCMOUSELEAVE: u32 = 0x02A2;

static APP: OnceLock<AppHandle> = OnceLock::new();

thread_local! {
    static OVERLAY: Cell<isize> = const { Cell::new(0) };
    static HOVER: Cell<bool> = const { Cell::new(false) };
}

#[derive(Deserialize)]
pub struct Chrome {
    dark: bool,
    background: [u8; 3],
    integrated: bool,
}

#[derive(Deserialize)]
pub struct Area {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

pub fn apply(app: &AppHandle, chrome: Chrome) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("sin ventana")?;
    let err = |e: tauri::Error| e.to_string();
    let [r, g, b] = chrome.background;
    let theme = if chrome.dark { tauri::Theme::Dark } else { tauri::Theme::Light };
    window.set_theme(Some(theme)).map_err(err)?;
    window.set_background_color(Some(tauri::window::Color(r, g, b, 255))).map_err(err)?;
    if window.is_decorated().map_err(err)? == chrome.integrated {
        window.set_decorations(!chrome.integrated).map_err(err)?;
    }
    let owner = window.hwnd().map_err(err)?;
    browser::native::tint_title_bar(HWND(owner.0 as *mut _), chrome.background, chrome.dark);
    Ok(())
}

/// Coloca la ventana invisible sobre el botón maximizar (píxeles físicos), o la retira.
pub fn maximize_area(app: &AppHandle, area: Option<Area>) -> Result<(), String> {
    let Some(area) = area else {
        let previous = OVERLAY.replace(0);
        if previous != 0 {
            unsafe {
                let _ = DestroyWindow(HWND(previous as *mut _));
            }
        }
        return Ok(());
    };
    let _ = APP.set(app.clone());
    let window = app.get_webview_window("main").ok_or("sin ventana")?;
    let parent = HWND(window.hwnd().map_err(|e| e.to_string())?.0 as *mut _);
    unsafe {
        let mut overlay = OVERLAY.get();
        if overlay == 0 {
            overlay = create(parent).map_err(|e| e.message())?.0 as isize;
            OVERLAY.set(overlay);
        }
        SetWindowPos(
            HWND(overlay as *mut _),
            Some(HWND_TOP),
            area.x.round() as i32,
            area.y.round() as i32,
            area.width.round() as i32,
            area.height.round() as i32,
            SWP_NOACTIVATE | SWP_SHOWWINDOW,
        )
        .map_err(|e| e.message())
    }
}

unsafe fn create(parent: HWND) -> windows::core::Result<HWND> {
    let instance = HINSTANCE(GetModuleHandleW(None)?.0);
    let class = WNDCLASSEXW {
        cbSize: size_of::<WNDCLASSEXW>() as u32,
        lpfnWndProc: Some(procedure),
        hInstance: instance,
        lpszClassName: w!("MosaicoSnap"),
        ..Default::default()
    };
    // Si la clase ya existe, el registro falla y se usa la anterior.
    RegisterClassExW(&class);
    // Sin superficie de redirección no dibuja nada, pero sigue recibiendo el ratón.
    let window = CreateWindowExW(
        WS_EX_LAYERED | WS_EX_NOREDIRECTIONBITMAP,
        w!("MosaicoSnap"),
        None,
        WS_CHILD | WS_CLIPSIBLINGS,
        0,
        0,
        0,
        0,
        Some(parent),
        None,
        Some(instance),
        None,
    )?;
    SetLayeredWindowAttributes(window, COLORREF(0), 255, LWA_ALPHA)?;
    Ok(window)
}

fn hover(on: bool) {
    if HOVER.replace(on) != on {
        if let Some(app) = APP.get() {
            let _ = app.emit_to("main", "maximize-hover", on);
        }
    }
}

unsafe extern "system" fn procedure(window: HWND, message: u32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    match message {
        WM_NCHITTEST => LRESULT(HTMAXBUTTON as isize),
        WM_NCMOUSEMOVE => {
            if !HOVER.get() {
                let mut track = TRACKMOUSEEVENT {
                    cbSize: size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE | TME_NONCLIENT,
                    hwndTrack: window,
                    dwHoverTime: 0,
                };
                let _ = TrackMouseEvent(&mut track);
                hover(true);
            }
            DefWindowProcW(window, message, wparam, lparam)
        }
        WM_NCMOUSELEAVE => {
            hover(false);
            LRESULT(0)
        }
        // Sin el tratamiento por defecto, que dibujaría el botón clásico.
        WM_NCLBUTTONDOWN | WM_NCLBUTTONDBLCLK => LRESULT(0),
        WM_NCLBUTTONUP => {
            if let Ok(parent) = GetParent(window) {
                let _ = ShowWindow(parent, if IsZoomed(parent).as_bool() { SW_RESTORE } else { SW_MAXIMIZE });
            }
            LRESULT(0)
        }
        _ => DefWindowProcW(window, message, wparam, lparam),
    }
}
