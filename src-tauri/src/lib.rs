//! Núcleo: ventana, comandos expuestos a la interfaz y ciclo de vida.

mod browser;
mod chrome;
mod commands;
mod diagnostics;
mod downloads;
mod keys;
mod persistence;
mod remote;
mod security;
mod shell;

use std::path::PathBuf;
use tauri::Manager;

pub struct AppPaths {
    pub data: PathBuf,
}

pub fn run() {
    let mut builder = tauri::Builder::default();
    // Con datos aislados (MOSAICO_DATA_DIR) no se comparte instancia con la aplicación habitual.
    if std::env::var_os("MOSAICO_DATA_DIR").is_none() {
        builder = builder.plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            shell::show_main(app);
        }));
    }
    builder
        // Las decoraciones las decide la preferencia de barra de título, no el estado guardado.
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(tauri_plugin_window_state::StateFlags::all() - tauri_plugin_window_state::StateFlags::DECORATIONS)
                .build(),
        )
        .setup(|app| {
            // MOSAICO_DATA_DIR permite una instalación portátil o datos aislados para pruebas.
            let override_dir = std::env::var_os("MOSAICO_DATA_DIR").map(PathBuf::from);
            let data = match &override_dir {
                Some(dir) => dir.clone(),
                None => app.path().app_data_dir()?,
            };
            std::fs::create_dir_all(&data)?;
            app.manage(AppPaths { data });
            shell::create_main(app, override_dir.map(|d| d.join("webview")))?;
            Ok(())
        })
        .on_window_event(shell::on_window_event)
        .invoke_handler(tauri::generate_handler![
            commands::state_load,
            commands::state_save,
            commands::state_preserve,
            commands::views_sync,
            commands::view_action,
            commands::view_navigate,
            commands::view_close,
            commands::view_suspend,
            commands::set_shortcuts,
            commands::set_browser_prefs,
            commands::clear_web_data,
            commands::open_external,
            commands::open_data_dir,
            commands::pick_folder,
            commands::diagnostics,
            commands::shell_focus,
            commands::window_action,
            commands::views_snapshot,
            commands::copy_text,
            commands::remote_start,
            commands::remote_stop,
            commands::remote_status,
            commands::window_chrome,
            commands::window_maximize_area,
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar Mosaico");
}
