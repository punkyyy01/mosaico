// Manifiesto de Windows: el de Tauri más la compatibilidad declarada, necesaria para las
// ventanas hijas por capas (zona del botón maximizar).
const WINDOWS_MANIFEST: &str = r#"<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <dependency>
    <dependentAssembly>
      <assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0"
        processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*" />
    </dependentAssembly>
  </dependency>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}" />
    </application>
  </compatibility>
</assembly>"#;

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
    "window_chrome",
    "window_maximize_area",
];

fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .windows_attributes(tauri_build::WindowsAttributes::new().app_manifest(WINDOWS_MANIFEST))
            .app_manifest(tauri_build::AppManifest::new().commands(COMMANDS)),
    )
    .expect("tauri_build");
}
