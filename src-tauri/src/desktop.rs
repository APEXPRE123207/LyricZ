use crate::{visual, windows_session as win};
use std::{
    collections::HashSet,
    sync::atomic::{AtomicBool, AtomicUsize, Ordering},
};
use tauri::{
    menu::{MenuBuilder, MenuItem, SubmenuBuilder},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, WebviewWindow,
};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

pub static CLOSE: AtomicBool = AtomicBool::new(false);
static CLICK: AtomicUsize = AtomicUsize::new(0);
static DOUBLE: AtomicBool = AtomicBool::new(false);
static ACTIONS: std::sync::Mutex<(String, String)> =
    std::sync::Mutex::new((String::new(), String::new()));
static LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());
const ID: &str = "lyricz-tray";
pub fn open(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        let _ = w.emit("studio-minimized", false);
    }
}

#[tauri::command]
pub async fn export_json(
    window: WebviewWindow,
    data: String,
    preset: bool,
) -> Result<bool, String> {
    primary(&window)?;
    if data.len() > 2_000_000 || serde_json::from_str::<serde_json::Value>(&data).is_err() {
        return Err("Invalid export".into());
    }
    let owner = window.hwnd().map_err(|_| "Window unavailable")?.0 as isize;
    tauri::async_runtime::spawn_blocking(move || save(owner, data, preset))
        .await
        .map_err(|_| "Save dialog failed")?
}

fn save(owner: isize, data: String, preset: bool) -> Result<bool, String> {
    use windows::{
        core::{PCWSTR, PWSTR},
        Win32::{Foundation::HWND, UI::Controls::Dialogs::*},
    };
    let filter: Vec<_> = "JSON\0*.json\0\0".encode_utf16().collect();
    let ext: Vec<_> = "json\0".encode_utf16().collect();
    let mut name = vec![0u16; 32768];
    let file = if preset {
        "Lyricz preset.json"
    } else {
        "Lyricz settings.json"
    };
    for (slot, ch) in name.iter_mut().zip(file.encode_utf16()) {
        *slot = ch
    }
    let mut dialog = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as _,
        hwndOwner: HWND(owner as _),
        lpstrFilter: PCWSTR(filter.as_ptr()),
        lpstrDefExt: PCWSTR(ext.as_ptr()),
        lpstrFile: PWSTR(name.as_mut_ptr()),
        nMaxFile: name.len() as _,
        Flags: OFN_OVERWRITEPROMPT | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR | OFN_EXPLORER,
        ..Default::default()
    };
    // The picker is the only source of the destination. Its buffers outlive the call.
    if !unsafe { GetSaveFileNameW(&mut dialog) }.as_bool() {
        return if unsafe { CommDlgExtendedError() }.0 == 0 {
            Ok(false)
        } else {
            Err("Windows could not open the Save dialog".into())
        };
    }
    let path =
        String::from_utf16_lossy(&name[..name.iter().position(|&c| c == 0).unwrap_or(name.len())]);
    if !path.to_ascii_lowercase().ends_with(".json") {
        return Err("Choose a .json file".into());
    }
    std::fs::write(path, data).map_err(|e| e.to_string())?;
    Ok(true)
}
fn dispatch(app: &AppHandle, id: &str) {
    match id {
        "open" => open(app),
        "quit" => app.exit(0),
        "hide" => {
            tauri::async_runtime::spawn(visual::act(
                app.clone(),
                visual::hide_all_action(),
                None,
                [false; 2],
            ));
        }
        "" | "none" => {}
        _ => {
            let _ = app.emit_to("main", "desktop-action", id);
        }
    }
}
struct MenuState(std::sync::Mutex<tauri::menu::Menu<tauri::Wry>>);
pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let menu = MenuBuilder::new(app)
        .text("open", "Open Lyricz")
        .text("hide", "Emergency Hide All")
        .text("quit", "Quit Lyricz")
        .build()?;
    app.manage(MenuState(std::sync::Mutex::new(menu.clone())));
    TrayIconBuilder::with_id(ID)
        .icon(app.default_window_icon().expect("bundled icon").clone())
        .tooltip("Lyricz")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| dispatch(app, event.id().as_ref()))
        .on_tray_icon_event(|tray, event| {
            let app = tray.app_handle().clone();
            match event {
                TrayIconEvent::DoubleClick {
                    button: MouseButton::Left,
                    ..
                } => {
                    CLICK.fetch_add(1, Ordering::SeqCst);
                    DOUBLE.store(true, Ordering::SeqCst);
                    let id = ACTIONS.lock().unwrap().1.clone();
                    dispatch(&app, &id);
                }
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } => {
                    if DOUBLE.swap(false, Ordering::SeqCst) {
                        return;
                    }
                    let token = CLICK.fetch_add(1, Ordering::SeqCst) + 1;
                    tauri::async_runtime::spawn(async move {
                        tokio::time::sleep(win::delay()).await;
                        if CLICK.load(Ordering::SeqCst) == token {
                            let id = ACTIONS.lock().unwrap().0.clone();
                            dispatch(&app, &id)
                        }
                    });
                }
                _ => {}
            }
        })
        .build(app)?;
    Ok(())
}
#[derive(serde::Deserialize)]
pub struct Tray {
    title: String,
    playing: bool,
    controls: [bool; 3],
    lyrics: bool,
    lighting: bool,
    background: bool,
    immersive: bool,
    blocked: bool,
    groups: [Vec<String>; 4],
    selected: [String; 3],
    close: bool,
    click: [String; 2],
    awake: bool,
}
fn primary(window: &WebviewWindow) -> Result<(), String> {
    if window.label() == "main" {
        Ok(())
    } else {
        Err("Control Centre only".into())
    }
}
fn clean(s: &str) -> String {
    s.chars()
        .filter(|c| !c.is_control())
        .take(70)
        .collect::<String>()
        .replace('&', "&&")
}
fn menu(app: &AppHandle, t: Tray) -> tauri::Result<()> {
    let mark = |yes: bool, s: &str| format!("{}{}", if yes { "✓  " } else { "" }, s);
    let mut menu = MenuBuilder::new(app)
        .text("open", "Open Lyricz")
        .item(&MenuItem::with_id(
            app,
            "track",
            clean(&t.title),
            false,
            None::<&str>,
        )?);
    let mut transport = SubmenuBuilder::new(app, "Playback");
    for (i, (id, name)) in [
        ("previous", "Previous"),
        ("play", if t.playing { "Pause" } else { "Play" }),
        ("next", "Next"),
    ]
    .iter()
    .enumerate()
    {
        transport = transport.item(&MenuItem::with_id(
            app,
            *id,
            *name,
            t.controls[i],
            None::<&str>,
        )?);
    }
    menu = menu
        .item(&transport.build()?)
        .separator()
        .text("lyrics", mark(t.lyrics, "Floating lyrics"))
        .text("lighting", mark(t.lighting, "Lighting"))
        .text("background", mark(t.background, "Background"))
        .text("mini", "Minimal Player")
        .text(
            "immersive",
            if t.immersive {
                "Close immersive"
            } else {
                "Open immersive"
            },
        );
    for (i, label) in [
        "Favourite lyrics",
        "Favourite lighting",
        "Favourite artwork",
        "Presets",
    ]
    .iter()
    .enumerate()
    {
        let mut sub = SubmenuBuilder::new(app, *label);
        if t.groups[i].is_empty() {
            sub = sub.item(&MenuItem::with_id(
                app,
                format!("empty{i}"),
                "None saved",
                false,
                None::<&str>,
            )?)
        }
        for (j, item) in t.groups[i].iter().take(64).enumerate() {
            sub = sub.text(
                format!("pick:{i}:{j}"),
                mark(t.selected.get(i) == Some(item), &clean(item)),
            );
        }
        menu = menu.item(&sub.build()?);
    }
    if t.blocked {
        menu = menu.text("restore", "Resume automation")
    }
    if let Some(tray) = app.tray_by_id(ID) {
        let current = menu
            .separator()
            .text("hide", "Emergency Hide All")
            .text("quit", "Quit Lyricz")
            .build()?;
        tray.set_menu(Some(current.clone()))?;
        *app.state::<MenuState>().0.lock().unwrap() = current;
    }
    Ok(())
}
#[tauri::command]
pub async fn desktop_sync(window: WebviewWindow, app: AppHandle, tray: Tray) -> Result<(), String> {
    primary(&window)?;
    let _guard = LOCK.lock().await;
    CLOSE.store(tray.close, Ordering::Relaxed);
    win::AWAKE.store(tray.awake && tray.playing, Ordering::Relaxed);
    *ACTIONS.lock().unwrap() = (tray.click[0].clone(), tray.click[1].clone());
    menu(&app, tray).map_err(|e| e.to_string())
}
#[tauri::command]
pub fn desktop_action(window: WebviewWindow, app: AppHandle, id: String) -> Result<(), String> {
    if window.label() != "presentation" {
        primary(&window)?
    } else if !matches!(id.as_str(), "open" | "lyrics" | "lighting") {
        return Err("Unsupported action".into());
    }
    match id.as_str() {
        "menu" => {
            let menu = app.state::<MenuState>().0.lock().unwrap().clone();
            window.popup_menu(&menu).map_err(|e| e.to_string())?;
        }
        "tray" => {
            window.hide().map_err(|e| e.to_string())?;
            let _ = window.emit("studio-minimized", true);
        }
        "open" | "quit" | "lyrics" | "lighting" | "hide" => dispatch(&app, &id),
        _ => return Err("Unknown action".into()),
    }
    Ok(())
}
#[tauri::command]
pub fn desktop_startup(
    window: WebviewWindow,
    change: Option<bool>,
) -> Result<(bool, bool, bool), String> {
    primary(&window)?;
    Ok((
        win::startup(change)?,
        std::env::args().any(|a| a == "--login"),
        win::BATTERY.load(Ordering::Relaxed),
    ))
}
const COMMANDS: [&str; 11] = [
    "hide",
    "open",
    "lyrics",
    "lighting",
    "background",
    "immersive",
    "mini",
    "cycleLyrics",
    "cycleLighting",
    "cycleArtwork",
    "play",
];
fn parse(id: &str, key: &str, seen: &mut HashSet<u32>) -> Result<Shortcut, String> {
    if !COMMANDS.contains(&id) || key.len() > 50 || key.matches('+').count() < 2 {
        return Err("Use at least two modifiers".into());
    }
    let shortcut = key.parse::<Shortcut>().map_err(|_| "Invalid shortcut")?;
    if !seen.insert(shortcut.id()) {
        return Err("Duplicate shortcut".into());
    }
    Ok(shortcut)
}
#[tauri::command]
pub async fn desktop_keys(
    window: WebviewWindow,
    app: AppHandle,
    keys: Vec<(String, String)>,
) -> Result<Vec<String>, String> {
    primary(&window)?;
    let _guard = LOCK.lock().await;
    let manager = app.global_shortcut();
    manager.unregister_all().map_err(|e| e.to_string())?;
    let mut errors = vec![];
    let mut seen = HashSet::new();
    let mut emergency = false;
    for (id, key) in keys.into_iter().take(11) {
        if key.is_empty() {
            continue;
        }
        let action = id.clone();
        let result = parse(&id, &key, &mut seen).and_then(|shortcut| {
            manager
                .on_shortcut(shortcut, move |app, _, event| {
                    if event.state() == ShortcutState::Pressed {
                        dispatch(app, &action)
                    }
                })
                .map_err(|_| "Already in use or unavailable".to_string())
        });
        match result {
            Ok(()) => emergency |= id == "hide",
            Err(e) => errors.push(format!("{id} · {key} · {e}")),
        }
    }
    app.state::<visual::Visuals>()
        .set_shortcut(&app, emergency)
        .await;
    Ok(errors)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn shortcuts_reject_collisions() {
        let mut used = HashSet::new();
        assert!(parse("hide", "Ctrl+Alt+Shift+H", &mut used).is_ok());
        assert!(parse("open", "Ctrl+Alt+Shift+H", &mut used).is_err());
        assert!(parse("play", "Space", &mut used).is_err())
    }
}
