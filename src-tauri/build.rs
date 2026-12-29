// Manifiesto ACL de comandos propios: solo la capability "main" puede invocarlos.
const COMMANDS: &[&str] = &[
    "state_load",
    "state_save",
    "state_preserve",
    "views_sync",
    "view_action",
    "view_navigate",
    "view_close",
    "view_suspend",
    "set_shortcuts",
    "set_browser_prefs",
    "clear_web_data",
    "open_external",
    "open_data_dir",
    "pick_folder",
    "diagnostics",
    "shell_focus",
    "window_action",
    "views_snapshot",
    "copy_text",
    "remote_start",
    "remote_stop",
    "remote_status",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("tauri_build");
}
