#[tauri::command]
pub fn backend_status() -> &'static str {
    "Rust backend connected."
}
