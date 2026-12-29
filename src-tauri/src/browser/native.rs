//! Utilidades Win32: abrir con el programa predeterminado y diálogos de archivos.

use std::path::{Path, PathBuf};

use windows::core::{HSTRING, PCWSTR};
use windows::Win32::Foundation::{HANDLE, HWND};
use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_CAPTION_COLOR, DWMWA_TEXT_COLOR};
use windows::Win32::System::DataExchange::{CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
use windows::Win32::System::Com::{CoCreateInstance, CoTaskMemFree, CLSCTX_INPROC_SERVER};
use windows::Win32::UI::Shell::{
    FileOpenDialog, FileSaveDialog, IFileOpenDialog, IFileSaveDialog, IShellItem, ShellExecuteW,
    FOS_FORCEFILESYSTEM, FOS_PICKFOLDERS, SIGDN_FILESYSPATH,
};
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

/// Solo recibe URL ya validadas o la carpeta de datos propia.
pub fn open_path(target: &str) -> Result<(), String> {
    let target = HSTRING::from(target);
    let result = unsafe {
        ShellExecuteW(None, &HSTRING::from("open"), &target, PCWSTR::null(), PCWSTR::null(), SW_SHOWNORMAL)
    };
    if result.0 as usize > 32 {
        Ok(())
    } else {
        Err("Windows no pudo abrirlo".into())
    }
}

unsafe fn item_path(item: IShellItem) -> Option<PathBuf> {
    let raw = item.GetDisplayName(SIGDN_FILESYSPATH).ok()?;
    let text = raw.to_string().ok();
    CoTaskMemFree(Some(raw.0 as *const _));
    text.map(PathBuf::from)
}

pub fn pick_folder(owner: HWND) -> Option<String> {
    unsafe {
        let dialog: IFileOpenDialog = CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER).ok()?;
        let options = dialog.GetOptions().ok()?;
        dialog.SetOptions(options | FOS_PICKFOLDERS | FOS_FORCEFILESYSTEM).ok()?;
        dialog.Show(Some(owner)).ok()?;
        item_path(dialog.GetResult().ok()?).map(|p| p.to_string_lossy().into_owned())
    }
}

/// `None` si el usuario cancela. El diálogo ya confirma antes de sobrescribir.
pub fn save_dialog(owner: HWND, suggested: &Path) -> Option<PathBuf> {
    unsafe {
        let dialog: IFileSaveDialog = CoCreateInstance(&FileSaveDialog, None, CLSCTX_INPROC_SERVER).ok()?;
        let name = suggested.file_name()?.to_string_lossy().into_owned();
        dialog.SetFileName(&HSTRING::from(name)).ok()?;
        dialog.Show(Some(owner)).ok()?;
        item_path(dialog.GetResult().ok()?)
    }
}

/// Barra de título de Windows 11 en el mismo tono que la aplicación (conserva Snap y los botones).
pub fn tint_title_bar(window: HWND) {
    // COLORREF es 0x00BBGGRR; debe coincidir con --bg-app y --text-dim de tokens.css.
    for (attribute, color) in [(DWMWA_CAPTION_COLOR, 0x001c_1e1f_u32), (DWMWA_TEXT_COLOR, 0x009b_a5a8), (DWMWA_BORDER_COLOR, 0x0032_3436)] {
        unsafe {
            let _ = DwmSetWindowAttribute(window, attribute, (&raw const color).cast(), 4);
        }
    }
}

pub fn copy_text(owner: HWND, text: &str) -> Result<(), String> {
    const CF_UNICODETEXT: u32 = 13;
    let wide: Vec<u16> = text.encode_utf16().chain(Some(0)).collect();
    let failed = |e: windows::core::Error| format!("No se pudo copiar: {}", e.message());
    unsafe {
        OpenClipboard(Some(owner)).map_err(failed)?;
        let result = (|| {
            EmptyClipboard().map_err(failed)?;
            let memory = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2).map_err(failed)?;
            let target = GlobalLock(memory).cast::<u16>();
            if target.is_null() {
                return Err("No se pudo copiar.".into());
            }
            std::ptr::copy_nonoverlapping(wide.as_ptr(), target, wide.len());
            let _ = GlobalUnlock(memory);
            // Desde aquí la memoria pertenece a Windows.
            SetClipboardData(CF_UNICODETEXT, Some(HANDLE(memory.0))).map_err(failed)?;
            Ok(())
        })();
        let _ = CloseClipboard();
        result
    }
}
