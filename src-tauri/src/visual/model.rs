use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    #[default]
    Minimal,
    Artwork,
    Lyrics,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Source {
    Black,
    #[default]
    Album,
    LocalImage,
    LocalVideo,
    TrackVideo,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Fit {
    #[default]
    Fit,
    Fill,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Geometry {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

impl Default for Geometry {
    fn default() -> Self {
        Self {
            x: 160,
            y: 220,
            width: 640,
            height: 168,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Background {
    pub source: Source,
    pub fit: Fit,
    pub blur: u8,
    pub dim: u8,
    pub saturation: u16,
    pub opacity: u8,
}

impl Default for Background {
    fn default() -> Self {
        Self {
            source: Source::Album,
            fit: Fit::Fit,
            blur: 0,
            dim: 18,
            saturation: 100,
            opacity: 100,
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EdgeGradient {
    pub edges: [bool; 4],
    pub thickness: u8,
    pub intensity: u8,
    pub glow: u8,
    pub album_colors: bool,
    pub start: String,
    pub end: String,
}

impl Default for EdgeGradient {
    fn default() -> Self {
        Self {
            edges: [true; 4],
            thickness: 4,
            intensity: 65,
            glow: 30,
            album_colors: true,
            start: "#7461d7".into(),
            end: "#da8b62".into(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Config {
    pub mode: Mode,
    #[serde(default)]
    pub mini: Option<Geometry>,
    #[serde(default)]
    pub pinned: bool,
    pub fullscreen: bool,
    pub presentation_monitor: Option<String>,
    pub background: Background,
    pub clock: bool,
    pub date: bool,
    pub track: bool,
    pub controls: bool,
    pub lyrics_monitor: Option<String>,
    pub lyrics_geometry: Geometry,
    pub lyrics_opacity: u8,
    pub lighting_monitor: Option<String>,
    pub gradient: EdgeGradient,
    pub reduced: bool,
}

impl Default for Config {
    fn default() -> Self {
        Self {
            mode: Mode::Minimal,
            mini: None,
            pinned: false,
            fullscreen: false,
            presentation_monitor: None,
            background: Background::default(),
            clock: false,
            date: false,
            track: true,
            controls: true,
            lyrics_monitor: None,
            lyrics_geometry: Geometry::default(),
            lyrics_opacity: 95,
            lighting_monitor: None,
            gradient: EdgeGradient::default(),
            reduced: false,
        }
    }
}

impl Config {
    pub fn normalize(mut self) -> Self {
        self.background.blur = self.background.blur.min(36);
        self.background.dim = self.background.dim.min(90);
        self.background.saturation = self.background.saturation.min(200);
        self.background.opacity = self.background.opacity.min(100);
        self.lyrics_opacity = self.lyrics_opacity.clamp(10, 100);
        self.gradient.thickness = self.gradient.thickness.clamp(1, 16);
        self.gradient.intensity = self.gradient.intensity.min(100);
        self.gradient.glow = self.gradient.glow.min(90);
        self.lyrics_geometry = normalize_geometry(self.lyrics_geometry);
        let defaults = EdgeGradient::default();
        if !valid_color(&self.gradient.start) {
            self.gradient.start = defaults.start;
        }
        if !valid_color(&self.gradient.end) {
            self.gradient.end = defaults.end;
        }
        for monitor in [
            &mut self.presentation_monitor,
            &mut self.lyrics_monitor,
            &mut self.lighting_monitor,
        ] {
            if monitor
                .as_ref()
                .is_some_and(|value| value.trim().is_empty() || value.len() > 256)
            {
                *monitor = None;
            }
        }
        self
    }
}

pub fn normalize_geometry(geometry: Geometry) -> Geometry {
    Geometry {
        x: geometry.x.clamp(0, 16_000),
        y: geometry.y.clamp(0, 16_000),
        width: geometry.width.clamp(240, 8_000),
        height: geometry.height.clamp(100, 8_000),
    }
}

fn valid_color(value: &str) -> bool {
    value.len() == 7
        && value.starts_with('#')
        && value.as_bytes()[1..].iter().all(u8::is_ascii_hexdigit)
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Display {
    pub id: String,
    pub name: String,
    pub primary: bool,
    pub bounds: Geometry,
    pub work_area: Geometry,
    pub scale: f64,
    pub logical_width: u32,
    pub logical_height: u32,
}

pub fn choose_display<'a>(displays: &'a [Display], id: Option<&str>) -> Option<&'a Display> {
    displays
        .iter()
        .find(|display| Some(display.id.as_str()) == id)
        .or_else(|| displays.iter().find(|display| display.primary))
        .or_else(|| displays.first())
}

pub fn place(display: &Display, relative: Geometry) -> Geometry {
    let work = display.work_area;
    let scale = display.scale;
    let pixels = |value: u32| (f64::from(value) * scale).round() as u32;
    let width = pixels(relative.width).clamp(1, work.width.max(1));
    let height = pixels(relative.height).clamp(1, work.height.max(1));
    let x = pixels(relative.x.max(0) as u32).min(work.width.saturating_sub(width));
    let y = pixels(relative.y.max(0) as u32).min(work.height.saturating_sub(height));
    Geometry {
        x: work.x.saturating_add(x as i32),
        y: work.y.saturating_add(y as i32),
        width,
        height,
    }
}

pub fn relative(display: &Display, physical: Geometry) -> Geometry {
    let logical = |pixels: u32| (f64::from(pixels) / display.scale).round() as u32;
    normalize_geometry(Geometry {
        x: logical(physical.x.saturating_sub(display.work_area.x).max(0) as u32) as i32,
        y: logical(physical.y.saturating_sub(display.work_area.y).max(0) as u32) as i32,
        width: logical(physical.width),
        height: logical(physical.height),
    })
}

pub fn center(display: &Display, width: u32, height: u32) -> Geometry {
    let work = display.work_area;
    let width = ((f64::from(width) * display.scale).round() as u32).clamp(1, work.width.max(1));
    let height = ((f64::from(height) * display.scale).round() as u32).clamp(1, work.height.max(1));
    Geometry {
        x: work.x + ((work.width - width) / 2) as i32,
        y: work.y + ((work.height - height) / 2) as i32,
        width,
        height,
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Action {
    OpenPresentation,
    ExitPresentation,
    EscapePresentation,
    ShowLyrics,
    HideLyrics,
    EditLyrics,
    SaveLyrics,
    CancelLyrics,
    ShowLighting,
    HideLighting,
    AmbientDesktop,
    HideAll,
    Resume,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Visibility {
    pub presentation: bool,
    pub lyrics: bool,
    pub lighting: bool,
    pub editing: bool,
}

impl Visibility {
    pub fn active(self) -> bool {
        self.presentation || self.lyrics || self.lighting
    }

    pub fn apply(&mut self, action: Action, fullscreen: bool, ambient: [bool; 2]) {
        match action {
            Action::OpenPresentation => self.presentation = true,
            Action::ExitPresentation => self.presentation = false,
            Action::EscapePresentation if !fullscreen => self.presentation = false,
            Action::EscapePresentation => {}
            Action::ShowLyrics => self.lyrics = true,
            Action::HideLyrics => {
                self.lyrics = false;
                self.editing = false;
            }
            Action::EditLyrics => {
                self.lyrics = true;
                self.editing = true;
            }
            Action::SaveLyrics | Action::CancelLyrics => self.editing = false,
            Action::ShowLighting => self.lighting = true,
            Action::HideLighting => self.lighting = false,
            Action::AmbientDesktop => {
                self.presentation = false;
                self.lyrics = ambient[0];
                self.lighting = ambient[1];
                self.editing = false;
            }
            Action::Resume => {}
            Action::HideAll => *self = Self::default(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn display(id: &str, x: i32, scale: f64, primary: bool) -> Display {
        let bounds = Geometry {
            x,
            y: -500,
            width: 1920,
            height: 1080,
        };
        Display {
            id: id.into(),
            name: id.into(),
            primary,
            bounds,
            work_area: bounds,
            scale,
            logical_width: (1920.0 / scale) as u32,
            logical_height: (1080.0 / scale) as u32,
        }
    }

    #[test]
    fn monitor_selection_falls_back_to_the_current_primary() {
        let fixture = [
            display("left", -1920, 1.5, false),
            display("primary", 0, 1.0, true),
        ];
        assert_eq!(choose_display(&fixture, Some("left")).unwrap().id, "left");
        assert_eq!(
            choose_display(&fixture, Some("gone")).unwrap().id,
            "primary"
        );
        assert!(choose_display(&[], None).is_none());
    }

    #[test]
    fn physical_origin_and_per_monitor_scale_are_applied_once() {
        let monitor = display("left", -1920, 1.5, false);
        let geometry = Geometry {
            x: 100,
            y: 20,
            width: 400,
            height: 120,
        };
        let physical = place(&monitor, geometry);
        assert_eq!(
            physical,
            Geometry {
                x: -1770,
                y: -470,
                width: 600,
                height: 180
            }
        );
        assert_eq!(relative(&monitor, physical), geometry);
    }

    #[test]
    fn recovers_invalid_geometry_and_keeps_the_overlay_in_the_work_area() {
        let monitor = display("left", -1920, 1.5, true);
        let raw = Geometry {
            x: -99,
            y: 44_000,
            width: 50_000,
            height: 0,
        };
        let rect = place(&monitor, normalize_geometry(raw));
        assert_eq!(
            rect,
            Geometry {
                x: -1920,
                y: 430,
                width: 1920,
                height: 150
            }
        );
    }

    #[test]
    fn visibility_is_independent_idempotent_and_emergency_hide_clears_editing() {
        let mut state = Visibility::default();
        for action in [
            Action::OpenPresentation,
            Action::OpenPresentation,
            Action::EditLyrics,
            Action::ShowLighting,
        ] {
            state.apply(action, true, [true, false]);
        }
        assert_eq!(
            state,
            Visibility {
                presentation: true,
                lyrics: true,
                lighting: true,
                editing: true
            }
        );
        state.apply(Action::EscapePresentation, true, [true, false]);
        assert!(state.presentation);
        state.apply(Action::EscapePresentation, false, [true, false]);
        assert!(!state.presentation && state.lyrics && state.lighting);
        state.apply(Action::HideAll, false, [true, true]);
        assert_eq!(state, Visibility::default());
        state.apply(Action::AmbientDesktop, false, [false, true]);
        assert!(!state.presentation && !state.lyrics && state.lighting);
    }

    #[test]
    fn native_config_clamps_background_and_gradient_inputs() {
        let mut input = Config::default();
        input.background.saturation = 400;
        input.background.blur = 200;
        input.gradient.start = "url(x)".into();
        input.gradient.thickness = 0;
        let valid = input.normalize();
        assert_eq!(valid.background.saturation, 200);
        assert_eq!(valid.background.blur, 36);
        assert_eq!(valid.gradient.thickness, 1);
        assert_eq!(valid.gradient.start, EdgeGradient::default().start);
    }
}
