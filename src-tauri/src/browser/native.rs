//! Utilidades Win32: abrir con el programa predeterminado y diálogos de archivos.

use std::path::{Path, PathBuf};

use windows::core::{HSTRING, PCWSTR};
use windows::Win32::Foundation::HWND;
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
