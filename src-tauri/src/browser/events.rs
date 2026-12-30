//! Eventos de WebView2 convertidos en `view-event` para la interfaz.

use base64::Engine;
use serde_json::json;
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::*;
use windows::Win32::System::Com::IStream;
use windows::Win32::UI::Input::KeyboardAndMouse::{GetKeyState, VK_CONTROL, VK_MENU, VK_SHIFT};
use windows_core::{Interface, BOOL, HSTRING, PWSTR};

use super::{emit, native};
use crate::{downloads, keys, security};

/// Lee una propiedad de cadena devuelta por COM.
fn text(read: impl FnOnce(*mut PWSTR) -> windows_core::Result<()>) -> String {
    let mut raw = PWSTR::null();
    match read(&mut raw) {
        Ok(()) => take_pwstr(raw),
        Err(_) => String::new(),
    }
}

fn source(wv: &ICoreWebView2) -> String {
    text(|p| unsafe { wv.Source(p) })
}

fn history(id: &str, wv: &ICoreWebView2) {
    let (mut back, mut forward) = (BOOL(0), BOOL(0));
    unsafe {
        let _ = wv.CanGoBack(&mut back);
        let _ = wv.CanGoForward(&mut forward);
    }
    emit(id, "history", json!({ "back": back.as_bool(), "forward": forward.as_bool() }));
}

pub fn attach(id: &str, controller: &ICoreWebView2Controller) -> windows_core::Result<()> {
    let mut token = 0i64;
    let wv = unsafe { controller.CoreWebView2()? };

    unsafe {
        // Mínimo privilegio: sin objetos host, sin mensajería web, sin guardar contraseñas.
        let settings = wv.Settings()?;
        settings.SetAreHostObjectsAllowed(false)?;
        settings.SetIsWebMessageEnabled(false)?;
        if let Ok(s4) = settings.cast::<ICoreWebView2Settings4>() {
            s4.SetIsPasswordAutosaveEnabled(false)?;
            s4.SetIsGeneralAutofillEnabled(false)?;
        }
    }

    let vid = id.to_string();
    unsafe {
        wv.add_DocumentTitleChanged(
            &DocumentTitleChangedEventHandler::create(Box::new(move |wv, _| {
                if let Some(wv) = wv {
                    emit(&vid, "title", text(|p| wv.DocumentTitle(p)).into());
                }
                Ok(())
            })),
            &mut token,
        )?;
    }

    let vid = id.to_string();
    unsafe {
        wv.add_SourceChanged(
            &SourceChangedEventHandler::create(Box::new(move |wv, _| {
                if let Some(wv) = wv {
                    let url = source(&wv);
                    if security::web_url(&url).is_some() {
                        super::update_url(&vid, &url);
                        emit(&vid, "url", url.into());
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
    }

    let vid = id.to_string();
    unsafe {
        wv.add_HistoryChanged(
            &HistoryChangedEventHandler::create(Box::new(move |wv, _| {
                if let Some(wv) = wv {
                    history(&vid, &wv);
                }
                Ok(())
            })),
            &mut token,
        )?;
    }

    let vid = id.to_string();
    unsafe {
        wv.add_NavigationStarting(
            &NavigationStartingEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let uri = text(|p| args.Uri(p));
                    if security::is_internal_host(&uri) {
                        args.SetCancel(true)?;
                    } else {
                        emit(&vid, "loading", true.into());
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
    }

    let vid = id.to_string();
    unsafe {
        wv.add_NavigationCompleted(
            &NavigationCompletedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    let mut ok = BOOL(0);
                    args.IsSuccess(&mut ok)?;
                    let mut status = COREWEBVIEW2_WEB_ERROR_STATUS_UNKNOWN;
                    args.WebErrorStatus(&mut status)?;
                    // Una navegación cancelada (otra la sustituye) no es un error.
                    let failed = !ok.as_bool()
                        && status != COREWEBVIEW2_WEB_ERROR_STATUS_OPERATION_CANCELED
                        && status != COREWEBVIEW2_WEB_ERROR_STATUS_CONNECTION_ABORTED;
                    emit(&vid, "loading", false.into());
                    let error = failed.then(|| format!("Error de navegación (código {})", status.0));
                    emit(&vid, "error", json!(error));
                }
                Ok(())
            })),
            &mut token,
        )?;
    }

    let vid = id.to_string();
    unsafe {
        wv.add_ProcessFailed(
            &ProcessFailedEventHandler::create(Box::new(move |_, _| {
                emit(&vid, "loading", false.into());
                emit(&vid, "error", "El proceso de la página falló. Recarga la pestaña.".into());
                Ok(())
            })),
            &mut token,
        )?;
    }

    let vid = id.to_string();
    unsafe {
        controller.add_GotFocus(
            &FocusChangedEventHandler::create(Box::new(move |_, _| {
                super::keyboard_taken(&vid);
                emit(&vid, "focus", true.into());
                Ok(())
            })),
            &mut token,
        )?;
    }

    let vid = id.to_string();
    unsafe {
        controller.add_ZoomFactorChanged(
            &ZoomFactorChangedEventHandler::create(Box::new(move |controller, _| {
                if let Some(controller) = controller {
                    let mut zoom = 1.0;
                    controller.ZoomFactor(&mut zoom)?;
                    emit(&vid, "zoom", json!(zoom));
                }
                Ok(())
            })),
            &mut token,
        )?;
    }

    // Atajos de la aplicación mientras la página tiene el foco (sin ganchos globales).
    let vid = id.to_string();
    unsafe {
        controller.add_AcceleratorKeyPressed(
            &AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let mut kind = COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN;
                args.KeyEventKind(&mut kind)?;
                if kind != COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN
                    && kind != COREWEBVIEW2_KEY_EVENT_KIND_SYSTEM_KEY_DOWN
                {
                    return Ok(());
                }
                let mut vk = 0u32;
                args.VirtualKey(&mut vk)?;
                let down = |k: u16| GetKeyState(k as i32) < 0;
                let combo = keys::combo(vk, down(VK_CONTROL.0), down(VK_SHIFT.0), down(VK_MENU.0));
                if let Some(combo) = combo.filter(|c| super::is_shortcut(c)) {
                    args.SetHandled(true)?;
                    let mut status = COREWEBVIEW2_PHYSICAL_KEY_STATUS::default();
                    args.PhysicalKeyStatus(&mut status)?;
                    if !status.WasKeyDown.as_bool() {
                        emit(&vid, "shortcut", combo.into());
                    }
                }
                Ok(())
            })),
            &mut token,
        )?;
    }

    popups(id, &wv)?;
    audio(id, &wv)?;
    favicon(id, &wv)?;
    download(id, &wv)?;
    Ok(())
}

/// Ventanas nuevas: los popups de autenticación se dejan a WebView2 (conservan `opener`);
/// los enlaces normales se abren como pestaña o en el navegador predeterminado.
fn popups(id: &str, wv: &ICoreWebView2) -> windows_core::Result<()> {
    let vid = id.to_string();
    let mut token = 0i64;
    unsafe {
        wv.add_NewWindowRequested(
            &NewWindowRequestedEventHandler::create(Box::new(move |wv, args| {
                let Some(args) = args else { return Ok(()) };
                let uri = text(|p| args.Uri(p));
                let features = args.WindowFeatures()?;
                let (mut size, mut position, mut user) = (BOOL(0), BOOL(0), BOOL(0));
                features.HasSize(&mut size)?;
                features.HasPosition(&mut position)?;
                args.IsUserInitiated(&mut user)?;
                if size.as_bool()
                    || position.as_bool()
                    || !user.as_bool()
                    || security::web_url(&uri).is_none()
                    || security::is_auth_host(&uri)
                {
                    return Ok(());
                }
                args.SetHandled(true)?;
                let current = wv.map(|wv| source(&wv)).unwrap_or_default();
                if super::prefs().external_links_in_browser && !security::same_site(&uri, &current) {
                    let _ = native::open_path(&uri);
                } else {
                    emit(&vid, "newTab", uri.into());
                }
                Ok(())
            })),
            &mut token,
        )
    }
}

fn audio(id: &str, wv: &ICoreWebView2) -> windows_core::Result<()> {
    let Ok(wv8) = wv.cast::<ICoreWebView2_8>() else { return Ok(()) };
    let vid = id.to_string();
    let mut token = 0i64;
    unsafe {
        wv8.add_IsDocumentPlayingAudioChanged(
            &IsDocumentPlayingAudioChangedEventHandler::create(Box::new(move |wv, _| {
                if let Some(wv8) = wv.and_then(|w| w.cast::<ICoreWebView2_8>().ok()) {
                    let mut playing = BOOL(0);
                    wv8.IsDocumentPlayingAudio(&mut playing)?;
                    emit(&vid, "audio", playing.as_bool().into());
                }
                Ok(())
            })),
            &mut token,
        )
    }
}

fn read_stream(stream: &IStream) -> Vec<u8> {
    let mut out = Vec::new();
    let mut buf = [0u8; 4096];
    while out.len() < 256 * 1024 {
        let mut read = 0u32;
        let hr = unsafe { stream.Read(buf.as_mut_ptr().cast(), buf.len() as u32, Some(&mut read)) };
        if hr.is_err() || read == 0 {
            break;
        }
        out.extend_from_slice(&buf[..read as usize]);
    }
    out
}

/// El icono viaja como data URL: la interfaz no carga recursos remotos.
fn favicon(id: &str, wv: &ICoreWebView2) -> windows_core::Result<()> {
    let Ok(wv15) = wv.cast::<ICoreWebView2_15>() else { return Ok(()) };
    let vid = id.to_string();
    let mut token = 0i64;
    unsafe {
        wv15.add_FaviconChanged(
            &FaviconChangedEventHandler::create(Box::new(move |wv, _| {
                let Some(wv15) = wv.and_then(|w| w.cast::<ICoreWebView2_15>().ok()) else {
                    return Ok(());
                };
                let vid = vid.clone();
                wv15.GetFavicon(
                    COREWEBVIEW2_FAVICON_IMAGE_FORMAT_PNG,
                    &GetFaviconCompletedHandler::create(Box::new(move |result, stream| {
                        if let (Ok(()), Some(stream)) = (result, stream) {
                            let bytes = read_stream(&stream);
                            if !bytes.is_empty() && bytes.len() < 64 * 1024 {
                                let data = base64::engine::general_purpose::STANDARD.encode(bytes);
                                emit(&vid, "favicon", format!("data:image/png;base64,{data}").into());
                            }
                        }
                        Ok(())
                    })),
                )
            })),
            &mut token,
        )
    }
}

/// Carpeta elegida (sin sobrescribir) o diálogo "Guardar como". La barra de progreso es la de Edge.
fn download(id: &str, wv: &ICoreWebView2) -> windows_core::Result<()> {
    let Ok(wv4) = wv.cast::<ICoreWebView2_4>() else { return Ok(()) };
    let vid = id.to_string();
    let mut token = 0i64;
    unsafe {
        wv4.add_DownloadStarting(
            &DownloadStartingEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let suggested = std::path::PathBuf::from(text(|p| args.ResultFilePath(p)));
                let prefs = super::prefs();
                let operation = args.DownloadOperation()?;
                track(&vid, &operation)?;
                if prefs.ask_download {
                    // El diálogo es modal: se muestra fuera del manejador mediante un aplazamiento.
                    ask_destination(&args, suggested)?;
                } else if let Some(dir) = super::download_dir() {
                    let name = suggested.file_name().map(|n| n.to_string_lossy().into_owned());
                    let path = downloads::unique_path(&dir, name.as_deref().unwrap_or("descarga"));
                    args.SetResultFilePath(&HSTRING::from(path.as_os_str()))?;
                }
                Ok(())
            })),
            &mut token,
        )
    }
}

fn track(id: &str, operation: &ICoreWebView2DownloadOperation) -> windows_core::Result<()> {
    super::count_download(id, 1);
    let vid = id.to_string();
    let mut finished = false;
    let mut token = 0i64;
    unsafe {
        operation.add_StateChanged(
            &StateChangedEventHandler::create(Box::new(move |operation, _| {
                if let Some(operation) = operation {
                    let mut state = COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS;
                    operation.State(&mut state)?;
                    if state != COREWEBVIEW2_DOWNLOAD_STATE_IN_PROGRESS && !finished {
                        finished = true;
                        super::count_download(&vid, -1);
                    }
                }
                Ok(())
            })),
            &mut token,
        )
    }
}

thread_local! {
    static PENDING: std::cell::RefCell<Vec<(ICoreWebView2DownloadStartingEventArgs, ICoreWebView2Deferral, std::path::PathBuf)>> =
        const { std::cell::RefCell::new(Vec::new()) };
}

fn ask_destination(
    args: &ICoreWebView2DownloadStartingEventArgs,
    suggested: std::path::PathBuf,
) -> windows_core::Result<()> {
    let deferral = unsafe { args.GetDeferral()? };
    PENDING.with(|p| p.borrow_mut().push((args.clone(), deferral, suggested)));
    let Some(app) = super::app() else { return Ok(()) };
    // `run_on_main_thread` desde otro hilo garantiza que se ejecute en un turno posterior.
    std::thread::spawn(move || {
        let _ = app.run_on_main_thread(|| {
            let Some((args, deferral, suggested)) = PENDING.with(|p| p.borrow_mut().pop()) else {
                return;
            };
            let chosen = super::parent().and_then(|hwnd| native::save_dialog(hwnd, &suggested));
            unsafe {
                match chosen {
                    Some(path) => {
                        let _ = args.SetResultFilePath(&HSTRING::from(path.as_os_str()));
                    }
                    None => {
                        let _ = args.SetCancel(true);
                    }
                }
                let _ = deferral.Complete();
            }
        });
    });
    Ok(())
}
