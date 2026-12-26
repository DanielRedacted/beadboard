// The JS side does everything else; Rust only adds native printing (window.print() is not wired up in WKWebView)
// and the ChromeOS file picker.
#[tauri::command]
fn print_page(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| e.to_string())
}

// On a Chromebook, Linux apps can ask ChromeOS for its own Files picker through garcon, its Linux helper. ChromeOS
// shares the chosen file with Linux and prints its file: URL; nothing printed means cancelled. Err means this isn't
// ChromeOS (or garcon failed), so the caller falls back to the GTK picker.
#[tauri::command(async)]
fn cros_pick_file(window: tauri::WebviewWindow, title: String, extensions: String) -> Result<Option<String>, String> {
    use tauri_plugin_fs::FsExt;
    let out = std::process::Command::new("/opt/google/cros-containers/bin/garcon")
        .args(["--client", "--selectfile", "--type=open-file"])
        .arg(format!("--title={title}"))
        .arg(format!("--extensions={extensions}"))
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        return Err(format!("garcon failed: {}", out.status));
    }
    let stdout = String::from_utf8_lossy(&out.stdout);
    let Some(line) = stdout.lines().map(str::trim).find(|l| !l.is_empty()) else { return Ok(None) };
    let path = match url::Url::parse(line) {
        Ok(u) => u.to_file_path().map_err(|_| format!("not a file URL: {line}"))?,
        Err(_) => std::path::PathBuf::from(line),
    };
    if let Some(scope) = window.try_fs_scope() {
        scope.allow_file(&path).map_err(|e| e.to_string())?; // as the dialog plugin does for a picked file
    }
    Ok(Some(path.to_string_lossy().into_owned()))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![print_page, cros_pick_file])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
