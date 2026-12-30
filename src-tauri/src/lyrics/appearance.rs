use super::emoji::Frequency;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Alignment {
    Start,
    #[default]
    Center,
    End,
}

#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ColorMode {
    #[default]
    Album,
    Custom,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase", default)]
pub struct Appearance {
    pub style: String,
    pub amount: u8,
    pub frequency: Frequency,
    pub font: String,
    pub size: u8,
    pub weight: u16,
    pub letter_spacing: i16,
    pub line_spacing: u16,
    pub alignment: Alignment,
    pub opacity: u8,
    pub color: String,
    pub inactive_color: String,
    pub color_mode: ColorMode,
    pub speed: u16,
    pub reduced: bool,
}

impl Default for Appearance {
    fn default() -> Self {
        Self {
            style: "Ship".into(),
            amount: 60,
            frequency: Frequency::Off,
            font: "System sans".into(),
            size: 32,
            weight: 680,
            letter_spacing: -25,
            line_spacing: 116,
            alignment: Alignment::Center,
            opacity: 100,
            color: "#ffffff".into(),
            inactive_color: "#dedee6".into(),
            color_mode: ColorMode::Album,
            speed: 100,
            reduced: false,
        }
    }
}

impl Appearance {
    pub fn normalize(&mut self) {
        let defaults = Self::default();
        if !matches!(self.font.as_str(), "System sans" | "Georgia" | "Consolas") {
            self.font = defaults.font;
        }
        self.amount = self.amount.clamp(10, 100);
        self.style = self.style.chars().take(40).collect();
        self.size = self.size.clamp(16, 72);
        self.weight = self.weight.clamp(300, 900);
        self.letter_spacing = self.letter_spacing.clamp(-80, 180);
        self.line_spacing = self.line_spacing.clamp(105, 190);
        self.opacity = self.opacity.clamp(10, 100);
        self.speed = self.speed.clamp(50, 200);
        let valid = |value: &str| {
            value.len() == 7
                && value.starts_with('#')
                && value.as_bytes()[1..].iter().all(u8::is_ascii_hexdigit)
        };
        if !valid(&self.color) {
            self.color = defaults.color;
        }
        if !valid(&self.inactive_color) {
            self.inactive_color = defaults.inactive_color;
        }
    }
}
