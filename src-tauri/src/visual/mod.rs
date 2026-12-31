mod model;

use model::{Action, Config, Display, Geometry, Mode, Visibility};
use serde::Serialize;
use tauri::{
    window::Color, AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl,
    WebviewWindow, WebviewWindowBuilder,
};
use tokio::sync::{Mutex, Notify};

pub const PRESENTATION: &str = "presentation";
const LYRICS: &str = "lyrics-overlay";
pub const LIGHTING: &str = "lighting-overlay";
const ROLES: [&str; 3] = [PRESENTATION, LYRICS, LIGHTING];

#[derive(Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    revision: u64,
    config: Config,
    displays: Vec<Display>,
    visibility: Visibility,
    fullscreen: bool,
    inline_lighting: bool,
    save_revision: u64,
    shortcut: bool,
    suppressed: bool,
    error: Option<String>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
struct Layout {
    pinned: bool,
    bounds: Geometry,
    editing: bool,
    fullscreen: bool,
}

#[derive(Default)]
struct Runtime {
    view: View,
    layouts: [Option<Layout>; 3],
    escaped_fullscreen: bool,
}

#[derive(Default)]
pub struct Visuals {
    inner: Mutex<Runtime>,
    wake: Notify,
    task: std::sync::Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
}

impl Visuals {
    pub fn start(&self, app: AppHandle) {
        let task = tauri::async_runtime::spawn(async move {
            let state = app.state::<Self>();
            {
                let mut runtime = state.inner.lock().await;
                runtime.discover(&app);
                runtime.publish(&app);
            }
            loop {
                if state.inner.lock().await.view.visibility.active() {
                    tokio::select! {
                        _ = tokio::time::sleep(std::time::Duration::from_secs(2)) => {
                            let mut runtime = state.inner.lock().await;
                            let previous = runtime.view.clone();
                            runtime.discover(&app);
                            if runtime.view.displays != previous.displays {
                                runtime.apply_windows(&app);
                            }
                            if runtime.view != previous { runtime.publish(&app); }
                        }
                        _ = state.wake.notified() => {}
                    }
                } else {
                    state.wake.notified().await;
                }
            }
        });
        *self.task.lock().expect("visual task lock") = Some(task);
    }

    pub async fn set_shortcut(&self, app: &AppHandle, registered: bool) {
        let mut runtime = self.inner.lock().await;
        runtime.view.shortcut = registered;
        runtime.publish(app);
    }

    pub fn stop(&self) {
        if let Some(task) = self.task.lock().expect("visual task lock").take() {
            task.abort();
        }
    }
}

impl Runtime {
    fn discover(&mut self, app: &AppHandle) {
        let Some(main) = app.get_webview_window("main") else {
            return;
        };
        let Ok(monitors) = main.available_monitors() else {
            return;
        };
        let primary = main.primary_monitor().ok().flatten();
        let mut displays = Vec::with_capacity(monitors.len());
        for monitor in monitors {
            let position = monitor.position();
            let size = monitor.size();
            if size.width == 0 || size.height == 0 {
                continue;
            }
            let work = monitor.work_area();
            let scale = monitor.scale_factor().clamp(0.5, 8.0);
            let mut id = monitor
                .name()
                .cloned()
                .unwrap_or_else(|| format!("Display at {},{}", position.x, position.y));
            if displays.iter().any(|display: &Display| display.id == id) {
                id = format!("{id}@{},{}", position.x, position.y);
            }
            displays.push(Display {
                name: monitor.name().cloned().unwrap_or_else(|| "Display".into()),
                id,
                primary: primary.as_ref().is_some_and(|primary| {
                    primary.position() == position && primary.size() == size
                }),
                bounds: Geometry {
                    x: position.x,
                    y: position.y,
                    width: size.width,
                    height: size.height,
                },
                work_area: if work.size.width > 0 && work.size.height > 0 {
                    Geometry {
                        x: work.position.x,
                        y: work.position.y,
                        width: work.size.width,
                        height: work.size.height,
                    }
                } else {
                    Geometry {
                        x: position.x,
                        y: position.y,
                        width: size.width,
                        height: size.height,
                    }
                },
                scale,
                logical_width: (f64::from(size.width) / scale).round() as u32,
                logical_height: (f64::from(size.height) / scale).round() as u32,
            });
        }
        displays.sort_by(|left, right| {
            right
                .primary
                .cmp(&left.primary)
                .then(left.id.cmp(&right.id))
        });
        self.view.displays = displays;
    }

    fn configure(&mut self, config: Config) {
        if self.view.config.fullscreen != config.fullscreen {
            self.escaped_fullscreen = false;
        }
        self.view.config = config.normalize();
    }

    fn fullscreen(&self) -> bool {
        self.view.visibility.presentation && self.view.config.fullscreen && !self.escaped_fullscreen
    }

    fn desired(&self, role: usize) -> Option<Layout> {
        let visible = self.view.visibility;
        let cfg = &self.view.config;
        match role {
            0 if visible.presentation => {
                let display = model::choose_display(
                    &self.view.displays,
                    cfg.presentation_monitor.as_deref(),
                )?;
                let fullscreen = self.fullscreen();
                let bounds = if fullscreen {
                    display.bounds
                } else if cfg.mode == Mode::Minimal {
                    cfg.mini
                        .map(|g| model::place(display, g))
                        .unwrap_or_else(|| model::center(display, 440, 460))
                } else {
                    model::center(display, 1050, 680)
                };
                Some(Layout {
                    bounds,
                    pinned: cfg.mode == Mode::Minimal && cfg.pinned && !fullscreen,
                    editing: false,
                    fullscreen,
                })
            }
            1 if visible.lyrics => {
                let display =
                    model::choose_display(&self.view.displays, cfg.lyrics_monitor.as_deref())?;
                Some(Layout {
                    bounds: model::place(display, cfg.lyrics_geometry),
                    editing: visible.editing,
                    fullscreen: false,
                    pinned: false,
                })
            }
            2 if visible.lighting => {
                let display =
                    model::choose_display(&self.view.displays, cfg.lighting_monitor.as_deref())?;
                Some(Layout {
                    bounds: display.bounds,
                    editing: false,
                    fullscreen: false,
                    pinned: false,
                })
            }
            _ => None,
        }
    }

    fn inline_lighting(&self) -> bool {
        matches!((self.desired(0), self.desired(2)),
            (Some(stage), Some(edge)) if stage.fullscreen && stage.bounds == edge.bounds)
    }

    fn apply_windows(&mut self, app: &AppHandle) {
        self.view.error = None;
        for (role, name) in ROLES.iter().enumerate() {
            // Fullscreen windows can occlude even a topmost transparent overlay.
            // Paint the rim in the presentation on that monitor only.
            let desired = if role == 2 && self.inline_lighting() {
                None
            } else {
                self.desired(role)
            };
            if desired.is_none() && self.view.visibility.active() && self.view.displays.is_empty() {
                self.view.error = Some("No Windows displays are available".into());
            }
            let current = app.get_webview_window(name);
            let result = match (desired, current) {
                (None, Some(window)) => {
                    let _ = window.hide();
                    window.destroy()
                }
                (None, None) => Ok(()),
                (Some(layout), Some(window)) if self.layouts[role] == Some(layout) => {
                    let _ = window;
                    Ok(())
                }
                (Some(layout), current) => {
                    create_or_update(app, role, current, layout, self.layouts[role])
                }
            };
            if let Err(error) = result {
                self.view.error = Some(format!("{name}: {error}"));
                if let Some(window) = app.get_webview_window(name) {
                    let _ = window.hide();
                    let _ = window.destroy();
                }
                match role {
                    0 => self.view.visibility.presentation = false,
                    1 => {
                        self.view.visibility.lyrics = false;
                        self.view.visibility.editing = false;
                    }
                    _ => self.view.visibility.lighting = false,
                }
                self.layouts[role] = None;
            } else {
                self.layouts[role] = desired;
            }
        }
        self.view.fullscreen = self.fullscreen() && self.layouts[0].is_some();
        self.view.inline_lighting = self.inline_lighting();
    }

    fn save_lyrics(&mut self, app: &AppHandle) {
        let Some(window) = app.get_webview_window(LYRICS) else {
            return;
        };
        let (Ok(position), Ok(size)) = (window.outer_position(), window.inner_size()) else {
            return;
        };
        let monitor = window.current_monitor().ok().flatten();
        let display = monitor
            .as_ref()
            .and_then(|monitor| {
                self.view.displays.iter().find(|display| {
                    display.bounds.x == monitor.position().x
                        && display.bounds.y == monitor.position().y
                })
            })
            .or_else(|| {
                model::choose_display(
                    &self.view.displays,
                    self.view.config.lyrics_monitor.as_deref(),
                )
            });
        if let Some(display) = display {
            self.view.config.lyrics_geometry = model::relative(
                display,
                Geometry {
                    x: position.x,
                    y: position.y,
                    width: size.width,
                    height: size.height,
                },
            );
            self.view.config.lyrics_monitor = Some(display.id.clone());
            self.view.save_revision += 1;
        }
    }

    fn publish(&mut self, app: &AppHandle) {
        self.view.revision += 1;
        for label in ["main", PRESENTATION, LYRICS, LIGHTING] {
            if app.get_webview_window(label).is_some() {
                let _ = app.emit_to(label, "visual-state", &self.view);
            }
        }
    }
}

fn create_or_update(
    app: &AppHandle,
    role: usize,
    current: Option<WebviewWindow>,
    layout: Layout,
    previous: Option<Layout>,
) -> tauri::Result<()> {
    let fresh = current.is_none();
    let transparent = role != 0;
    let window = if let Some(window) = current {
        window
    } else {
        let label = ROLES[role];
        WebviewWindowBuilder::new(
            app,
            label,
            WebviewUrl::App(format!("index.html?surface={label}").into()),
        )
        .title(
            [
                "Lyricz Presentation",
                "Lyricz Floating Lyrics",
                "Lyricz Edge Lighting",
            ][role],
        )
        .visible(false)
        .focused(false)
        .focusable(!transparent || layout.editing)
        .decorations(false)
        .shadow(false)
        .skip_taskbar(transparent)
        .always_on_top(transparent)
        .resizable(role != 2)
        .transparent(transparent)
        .background_color(if transparent {
            Color(0, 0, 0, 0)
        } else {
            Color(0, 0, 0, 255)
        })
        .inner_size(400.0, 140.0)
        .build()?
    };
    if transparent {
        let interactive = role == 1 && layout.editing;
        window.set_ignore_cursor_events(!interactive)?;
        if !fresh && previous.is_none_or(|layout| layout.editing != interactive) {
            window.set_focusable(interactive)?;
        }
    }
    if role == 0 {
        window.set_always_on_top(layout.pinned)?;
    }
    let b = layout.bounds;
    if role == 0 && previous.is_some_and(|layout| layout.fullscreen) {
        window.set_fullscreen(false)?;
    }
    window.set_position(PhysicalPosition::new(b.x, b.y))?;
    window.set_size(PhysicalSize::new(b.width, b.height))?;
    if layout.fullscreen {
        window.set_fullscreen_on_monitor(PhysicalPosition::new(
            f64::from(b.x) + 1.0,
            f64::from(b.y) + 1.0,
        ))?;
    }
    let start_edit = layout.editing && previous.is_none_or(|layout| !layout.editing);
    if fresh || start_edit {
        if transparent && !layout.editing {
            show_passive(&window)?;
            // SetWindowPos shows the HWND without activating it. Also show
            // the WebView2 controller created under the initially hidden HWND.
            window.as_ref().show()?;
        } else {
            window.show()?;
        }
    }
    if (fresh && role == 0) || start_edit {
        window.set_focus()?;
    }
    Ok(())
}

fn show_passive(window: &WebviewWindow) -> tauri::Result<()> {
    #[cfg(windows)]
    {
        use windows::Win32::UI::WindowsAndMessaging::{
            SetWindowPos, HWND_TOPMOST, SWP_ASYNCWINDOWPOS, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
            SWP_SHOWWINDOW,
        };
        let hwnd = window.hwnd()?;
        // Tao has a separate visibility path that can activate even a non-focusable WebView.
        unsafe {
            SetWindowPos(
                hwnd,
                Some(HWND_TOPMOST),
                0,
                0,
                0,
                0,
                SWP_ASYNCWINDOWPOS | SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW,
            )
        }
        .map_err(|error| tauri::Error::Anyhow(error.into()))
    }
    #[cfg(not(windows))]
    window.show()
}

fn allowed(label: &str, action: Action) -> bool {
    label == "main"
        || match action {
            Action::ExitPresentation | Action::EscapePresentation => label == PRESENTATION,
            Action::SaveLyrics | Action::CancelLyrics => label == LYRICS,
            Action::HideAll => matches!(label, PRESENTATION | LYRICS),
            _ => false,
        }
}

pub fn hide_all_action() -> Action {
    Action::HideAll
}

pub async fn act(
    app: AppHandle,
    action: Action,
    config: Option<Config>,
    ambient: [bool; 2],
) -> View {
    apply_action(app, action, config, ambient, false).await
}
async fn apply_action(
    app: AppHandle,
    action: Action,
    config: Option<Config>,
    ambient: [bool; 2],
    automatic: bool,
) -> View {
    let state = app.state::<Visuals>();
    let mut runtime = state.inner.lock().await;
    if automatic && runtime.view.suppressed {
        return runtime.view.clone();
    }
    if !automatic {
        if action == Action::HideAll {
            runtime.view.suppressed = true
        } else if matches!(
            action,
            Action::Resume
                | Action::ShowLighting
                | Action::ShowLyrics
                | Action::OpenPresentation
                | Action::AmbientDesktop
                | Action::EditLyrics
        ) {
            runtime.view.suppressed = false
        }
    }
    runtime.discover(&app);
    if let Some(config) = config {
        runtime.configure(config);
    }
    let fullscreen = runtime.fullscreen();
    if action == Action::SaveLyrics && runtime.view.visibility.editing {
        runtime.save_lyrics(&app);
    }
    if action == Action::EscapePresentation && fullscreen {
        runtime.escaped_fullscreen = true;
    }
    if action == Action::OpenPresentation {
        runtime.escaped_fullscreen = false;
    }
    let return_focus = matches!(
        action,
        Action::HideAll | Action::ExitPresentation | Action::SaveLyrics | Action::CancelLyrics
    ) || (action == Action::EscapePresentation && !fullscreen);
    runtime.view.visibility.apply(action, fullscreen, ambient);
    runtime.apply_windows(&app);
    runtime.publish(&app);
    state.wake.notify_one();
    if return_focus && !automatic {
        if let Some(main) = app.get_webview_window("main") {
            if !main.is_visible().unwrap_or(true) {
                return runtime.view.clone();
            }
            let _ = main.unminimize();
            let _ = main.show();
            let _ = main.set_focus();
        }
    }
    runtime.view.clone()
}

#[tauri::command]
pub async fn visual_read(app: AppHandle) -> Result<View, String> {
    let state = app.state::<Visuals>();
    let mut runtime = state.inner.lock().await;
    let previous = runtime.view.displays.clone();
    runtime.discover(&app);
    if runtime.view.displays != previous {
        runtime.apply_windows(&app);
        runtime.publish(&app);
    }
    Ok(runtime.view.clone())
}

#[tauri::command]
pub async fn visual_config(
    window: WebviewWindow,
    app: AppHandle,
    config: Config,
) -> Result<View, String> {
    if window.label() != "main" {
        return Err("Only Control Centre can configure visual windows".into());
    }
    let state = app.state::<Visuals>();
    let mut runtime = state.inner.lock().await;
    if runtime.view.config != config {
        runtime.configure(config);
        runtime.apply_windows(&app);
        runtime.publish(&app);
    }
    Ok(runtime.view.clone())
}

#[tauri::command]
pub async fn visual_action(
    window: WebviewWindow,
    app: AppHandle,
    action: Action,
    config: Option<Config>,
    ambient: Option<[bool; 2]>,
    automatic: Option<bool>,
) -> Result<View, String> {
    let label = window.label();
    if !allowed(label, action) || (label != "main" && config.is_some()) {
        return Err("This visual window cannot perform the action".into());
    }
    Ok(apply_action(
        app,
        action,
        config,
        ambient.unwrap_or([false; 2]),
        automatic == Some(true) && label == "main",
    )
    .await)
}

pub fn on_window_event(window: &tauri::Window, event: &tauri::WindowEvent) {
    if window.label() == PRESENTATION
        && matches!(
            event,
            tauri::WindowEvent::Moved(_) | tauri::WindowEvent::Resized(_)
        )
    {
        static REV: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
        use std::sync::atomic::Ordering;
        let ticket = REV.fetch_add(1, Ordering::Relaxed) + 1;
        let app = window.app_handle().clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(std::time::Duration::from_millis(260)).await;
            if REV.load(Ordering::Relaxed) != ticket {
                return;
            }
            let Some(w) = app.get_webview_window(PRESENTATION) else {
                return;
            };
            if w.is_minimized().unwrap_or(true) {
                return;
            }
            let state = app.state::<Visuals>();
            let mut r = state.inner.lock().await;
            if r.view.config.mode != Mode::Minimal
                || r.fullscreen()
                || !r.view.visibility.presentation
            {
                return;
            }
            if let (Ok(p), Ok(size), Ok(Some(m))) =
                (w.outer_position(), w.inner_size(), w.current_monitor())
            {
                let geometry = Geometry {
                    x: p.x,
                    y: p.y,
                    width: size.width,
                    height: size.height,
                };
                if r.layouts[0].is_some_and(|l| l.bounds == geometry) {
                    return;
                }
                if let Some(d) = r
                    .view
                    .displays
                    .iter()
                    .find(|d| d.bounds.x == m.position().x && d.bounds.y == m.position().y)
                {
                    let mut relative = model::relative(d, geometry);
                    relative.width = relative.width.clamp(320, 1200);
                    relative.height = relative.height.clamp(180, 1200);
                    let id = d.id.clone();
                    r.view.config.mini = Some(relative);
                    r.view.config.presentation_monitor = Some(id);
                    r.view.save_revision += 1;
                    r.apply_windows(&app);
                    r.publish(&app);
                }
            }
        });
    }
    if window.label() == "main" && matches!(event, tauri::WindowEvent::Resized(_)) {
        // WebView2 visibility can lag native minimization.
        let minimized = window.is_minimized().unwrap_or(false);
        let _ = window.emit_to("main", "studio-minimized", minimized);
    }
    if let tauri::WindowEvent::CloseRequested { api, .. } = event {
        let app = window.app_handle().clone();
        let action = match window.label() {
            "main" => {
                api.prevent_close();
                if crate::desktop::CLOSE.load(std::sync::atomic::Ordering::Relaxed)
                    && window.hide().is_ok()
                {
                    let _ = window.emit_to("main", "studio-minimized", true);
                } else {
                    app.exit(0);
                }
                return;
            }
            PRESENTATION => Action::ExitPresentation,
            LYRICS => Action::HideLyrics,
            LIGHTING => Action::HideLighting,
            _ => return,
        };
        api.prevent_close();
        tauri::async_runtime::spawn(act(app, action, None, [false; 2]));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_manager_uses_one_label_per_visible_role() {
        let mut runtime = Runtime::default();
        runtime.view.displays.push(Display {
            id: "primary".into(),
            name: "Primary".into(),
            primary: true,
            bounds: Geometry {
                x: 0,
                y: 0,
                width: 1920,
                height: 1080,
            },
            work_area: Geometry {
                x: 0,
                y: 0,
                width: 1920,
                height: 1040,
            },
            scale: 1.0,
            logical_width: 1920,
            logical_height: 1080,
        });
        for _ in 0..3 {
            runtime
                .view
                .visibility
                .apply(Action::ShowLighting, false, [false; 2]);
            assert_eq!(
                (0..ROLES.len())
                    .filter(|&role| runtime.desired(role).is_some())
                    .count(),
                1
            );
        }
        assert!(runtime.desired(2).is_some());
        assert!(!runtime.inline_lighting());
        runtime.view.visibility.presentation = true;
        runtime.view.config.fullscreen = true;
        assert!(runtime.inline_lighting());
        let mut other = runtime.view.displays[0].clone();
        other.id = "secondary".into();
        other.primary = false;
        other.bounds.x = 1920;
        runtime.view.displays.push(other);
        runtime.view.config.lighting_monitor = Some("secondary".into());
        assert!(!runtime.inline_lighting());
        assert_eq!(
            ROLES.len(),
            ROLES.iter().collect::<std::collections::HashSet<_>>().len()
        );
    }

    #[test]
    fn click_through_surfaces_can_never_enable_other_windows() {
        assert!(!allowed(LIGHTING, Action::OpenPresentation));
        assert!(!allowed(LYRICS, Action::EditLyrics));
        assert!(allowed(LYRICS, Action::SaveLyrics));
        assert!(allowed(PRESENTATION, Action::HideAll));
    }
}
