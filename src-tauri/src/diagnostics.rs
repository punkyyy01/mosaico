//! Memoria real del árbol de procesos: núcleo propio y procesos de WebView2.

use serde::Serialize;
use tauri::Emitter;
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::{take_pwstr, GetProcessExtendedInfosCompletedHandler};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::System::ProcessStatus::{
    K32GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS, PROCESS_MEMORY_COUNTERS_EX,
};
use windows::Win32::System::Threading::{OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION};
use windows_core::{Interface, BOOL, PWSTR};

use crate::browser;

#[derive(Serialize, Clone)]
struct Process {
    pid: u32,
    kind: &'static str,
    private_bytes: u64,
    working_set: u64,
    /// Pestañas cuya página vive en este proceso.
    views: Vec<String>,
    /// El proceso aloja la interfaz propia.
    ui: bool,
}

fn memory(pid: u32) -> (u64, u64) {
    unsafe {
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return (0, 0);
        };
        let mut c = PROCESS_MEMORY_COUNTERS_EX::default();
        let size = std::mem::size_of::<PROCESS_MEMORY_COUNTERS_EX>() as u32;
        c.cb = size;
        let ok = K32GetProcessMemoryInfo(
            handle,
            (&mut c as *mut PROCESS_MEMORY_COUNTERS_EX).cast::<PROCESS_MEMORY_COUNTERS>(),
            size,
        );
        let _ = CloseHandle(handle);
        if ok.as_bool() {
            (c.PrivateUsage as u64, c.WorkingSetSize as u64)
        } else {
            (0, 0)
        }
    }
}

fn kind_name(kind: COREWEBVIEW2_PROCESS_KIND) -> &'static str {
    match kind {
        COREWEBVIEW2_PROCESS_KIND_BROWSER => "browser",
        COREWEBVIEW2_PROCESS_KIND_RENDERER => "renderer",
        COREWEBVIEW2_PROCESS_KIND_GPU => "gpu",
        COREWEBVIEW2_PROCESS_KIND_UTILITY => "utility",
        _ => "other",
    }
}

fn entry(pid: u32, kind: &'static str) -> Process {
    let (private_bytes, working_set) = memory(pid);
    Process { pid, kind, private_bytes, working_set, views: Vec::new(), ui: false }
}

/// Qué pestañas (o la interfaz) tienen marcos en este proceso de render.
unsafe fn frames(info: &ICoreWebView2ProcessExtendedInfo, urls: &[(String, String)], p: &mut Process) -> windows_core::Result<()> {
    let iterator = info.AssociatedFrameInfos()?.GetIterator()?;
    let mut has = BOOL(0);
    iterator.HasCurrent(&mut has)?;
    while has.as_bool() {
        let mut raw = PWSTR::null();
        iterator.GetCurrent()?.Source(&mut raw)?;
        let source = take_pwstr(raw);
        if crate::security::is_internal_host(&source) {
            p.ui = true;
        }
        for (id, url) in urls {
            if *url == source && !p.views.contains(id) {
                p.views.push(id.clone());
            }
        }
        iterator.MoveNext(&mut has)?;
    }
    Ok(())
}

pub fn request() -> Result<(), String> {
    let env = browser::environment().ok_or("motor no disponible")?;
    let app = browser::app().ok_or("motor no disponible")?;
    let env13: ICoreWebView2Environment13 = env.cast().map_err(|e| e.message())?;
    let urls = browser::loaded_urls();
    let handler = GetProcessExtendedInfosCompletedHandler::create(Box::new(move |result, list| {
        let mut processes = vec![entry(std::process::id(), "core")];
        if let (Ok(()), Some(list)) = (result, list) {
            unsafe {
                let mut count = 0u32;
                list.Count(&mut count)?;
                for i in 0..count {
                    let info = list.GetValueAtIndex(i)?;
                    let base = info.ProcessInfo()?;
                    let mut pid = 0i32;
                    base.ProcessId(&mut pid)?;
                    let mut kind = COREWEBVIEW2_PROCESS_KIND_BROWSER;
                    base.Kind(&mut kind)?;
                    let mut process = entry(pid as u32, kind_name(kind));
                    let _ = frames(&info, &urls, &mut process);
                    processes.push(process);
                }
            }
        }
        let _ = app.emit_to("main", "diagnostics", processes);
        Ok(())
    }));
    unsafe { env13.GetProcessExtendedInfos(&handler).map_err(|e| e.message()) }
}
