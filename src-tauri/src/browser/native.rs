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

/// Marco de Windows 11 en el tono del tema: barra de título (si es la del sistema) y borde.
pub fn tint_title_bar(window: HWND, background: [u8; 3], dark: bool) {
    // COLORREF es 0x00BBGGRR.
    let colorref = |[r, g, b]: [u8; 3]| u32::from(r) | u32::from(g) << 8 | u32::from(b) << 16;
    let toward = |amount: u16| {
        let target: u16 = if dark { 255 } else { 0 };
        background.map(|c| ((u16::from(c) * (100 - amount) + target * amount) / 100) as u8)
    };
    for (attribute, color) in [(DWMWA_CAPTION_COLOR, background), (DWMWA_TEXT_COLOR, toward(65)), (DWMWA_BORDER_COLOR, toward(14))] {
        let color = colorref(color);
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
