use serde::{Deserialize, Serialize};
use std::time::{Duration, Instant};

#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Preferences {
    pub preferred: Option<String>,
    pub whitelist: Vec<String>,
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: u64,
    pub player_id: String,
    pub player: String,
    pub state: Playback,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Playback {
    Playing,
    Paused,
    Stopped,
    Changing,
    #[default]
    Unknown,
}

pub fn player_name(id: &str) -> String {
    let lower = id.to_ascii_lowercase();
    if lower.contains("spotify") {
        "Spotify".into()
    } else if lower.contains("applemusic") || lower.contains("itunes") {
        "Apple Music".into()
    } else if lower.contains("zunemusic") || lower.contains("mediaplayer") {
        "Media Player".into()
    } else {
        id.split_once('_').map_or(id, |(name, _)| name).to_owned()
    }
}

pub fn choose(
    sessions: &[Session],
    windows_current: Option<u64>,
    previous_active: Option<u64>,
    preferences: &Preferences,
) -> Option<u64> {
    sessions
        .iter()
        .filter(|session| {
            preferences.whitelist.is_empty() || preferences.whitelist.contains(&session.player_id)
        })
        .max_by_key(|session| {
            (
                preferences.preferred.as_ref() == Some(&session.player_id),
                session.state == Playback::Playing,
                windows_current == Some(session.id),
                previous_active == Some(session.id),
                session.player == "Spotify" || session.player == "Apple Music",
                std::cmp::Reverse(session.id),
            )
        })
        .map(|session| session.id)
}

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Controls {
    pub play: bool,
    pub pause: bool,
    pub toggle: bool,
    pub next: bool,
    pub previous: bool,
    pub seek: bool,
}

#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Action {
    Play,
    Pause,
    Toggle,
    Next,
    Previous,
    Seek,
}

impl Controls {
    pub fn permits(&self, action: Action) -> bool {
        match action {
            Action::Play => self.play,
            Action::Pause => self.pause,
            Action::Toggle => self.toggle,
            Action::Next => self.next,
            Action::Previous => self.previous,
            Action::Seek => self.seek,
        }
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Track {
    pub title: String,
    pub artist: String,
    pub album: String,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Clock {
    pub position_ms: f64,
    pub duration_ms: Option<f64>,
    pub seek_min_ms: f64,
    pub seek_max_ms: f64,
    pub rate: f64,
    pub valid: bool,
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Sample {
    pub position_ms: f64,
    pub duration_ms: Option<f64>,
    pub seek_min_ms: f64,
    pub seek_max_ms: f64,
    pub updated_ticks: i64,
    pub age_ms: f64,
}

pub struct Timeline {
    anchor: Instant,
    source: Option<(i64, f64)>,
    state: Playback,
    clock: Clock,
}

impl Timeline {
    pub fn new(now: Instant) -> Self {
        Self {
            anchor: now,
            source: None,
            state: Playback::Unknown,
            clock: Clock::default(),
        }
    }

    pub fn at(&self, now: Instant) -> Clock {
        let mut clock = self.clock;
        if self.state == Playback::Playing && clock.valid {
            clock.position_ms +=
                now.saturating_duration_since(self.anchor).as_secs_f64() * 1000.0 * clock.rate;
        }
        clock.position_ms = clock
            .position_ms
            .clamp(0.0, clock.duration_ms.unwrap_or(f64::MAX));
        clock
    }

    pub fn reconcile(&mut self, sample: Option<Sample>, state: Playback, rate: f64, now: Instant) {
        let previous = self.at(now);
        let mut clock = previous;
        if let Some(sample) = sample.filter(|sample| {
            self.source.is_none_or(|(stamp, position)| {
                sample.updated_ticks > stamp
                    || (sample.updated_ticks == stamp
                        && (self.clock.valid || (stamp == 0 && sample.position_ms != position)))
            })
        }) {
            let fresh = self.source != Some((sample.updated_ticks, sample.position_ms));
            if fresh {
                // A stale playing sample can predate a pause or rate change.
                let advance = if state == Playback::Playing
                    && (self.clock.valid && self.state == state || self.source.is_none())
                {
                    sample.age_ms.max(0.0) * rate
                } else {
                    0.0
                };
                clock.position_ms = sample.position_ms + advance;
                self.source = Some((sample.updated_ticks, sample.position_ms));
            }
            clock.duration_ms = sample.duration_ms;
            clock.seek_min_ms = sample.seek_min_ms;
            clock.seek_max_ms = sample.seek_max_ms;
            clock.valid = true;
        }
        clock.rate = rate;
        self.anchor = now;
        self.state = state;
        self.clock = clock;
    }

    // Some players acknowledge a seek before publishing a new GSMTC sample.
    // Keep the last sample identity so a repeated old reading cannot undo it.
    pub fn accepted_seek(&mut self, position_ms: f64, now: Instant) {
        self.anchor = now;
        self.clock.position_ms = position_ms;
    }

    pub fn reset_track(&mut self, now: Instant) {
        let source = self.source;
        *self = Self::new(now);
        // Keep the last native sample as a lower bound for the new track.
        self.source = source;
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Generation(pub u64);
impl Generation {
    pub fn advance(&mut self) {
        self.0 += 1;
    }
    pub fn accepts(self, result: Self) -> bool {
        self == result
    }
}

pub fn validate_target(
    active: Option<u64>,
    generation: u64,
    requested_session: u64,
    requested_generation: u64,
) -> Result<(), String> {
    if active == Some(requested_session) && generation == requested_generation {
        Ok(())
    } else {
        Err("The player or track changed before the command ran".into())
    }
}

pub const RECONCILE: Duration = Duration::from_secs(4);

#[cfg(test)]
mod tests {
    use super::*;

    fn session(id: u64, player: &str, state: Playback) -> Session {
        Session {
            id,
            player_id: player.into(),
            player: player.into(),
            state,
        }
    }

    #[test]
    fn selection_respects_preferences_whitelist_and_fallback() {
        let spotify = session(1, "Spotify", Playback::Playing);
        let apple = session(2, "Apple Music", Playback::Paused);
        let mut prefs = Preferences {
            preferred: Some("Apple Music".into()),
            ..Default::default()
        };
        assert_eq!(
            choose(&[spotify.clone(), apple.clone()], Some(1), None, &prefs),
            Some(2)
        );
        assert_eq!(
            choose(std::slice::from_ref(&spotify), None, None, &prefs),
            Some(1)
        );
        prefs.whitelist = vec!["Apple Music".into()];
        assert_eq!(choose(&[spotify, apple], Some(1), None, &prefs), Some(2));
        assert_eq!(choose(&[], None, None, &prefs), None);
    }

    #[test]
    fn pausing_without_a_windows_current_session_keeps_the_previous_player() {
        let spotify = session(1, "Spotify", Playback::Paused);
        let local = session(2, "Media Player", Playback::Paused);
        assert_eq!(
            choose(
                &[spotify.clone(), local.clone()],
                None,
                Some(2),
                &Preferences::default()
            ),
            Some(2)
        );
        assert_eq!(
            choose(&[spotify, local], Some(1), Some(2), &Preferences::default()),
            Some(1)
        );
    }

    #[test]
    fn timeline_advances_at_rate_and_freezes_while_paused() {
        let start = Instant::now();
        let at = |seconds| start + Duration::from_secs(seconds);
        let mut timeline = Timeline::new(start);
        let sample = Sample {
            position_ms: 3000.0,
            age_ms: 500.0,
            updated_ticks: 1,
            duration_ms: Some(8000.0),
            ..Default::default()
        };
        timeline.reconcile(Some(sample), Playback::Playing, 1.5, start);
        assert_eq!(timeline.at(at(1)).position_ms, 5250.0);
        timeline.reconcile(Some(sample), Playback::Paused, 1.5, at(1));
        assert_eq!(timeline.at(at(5)).position_ms, 5250.0);
        timeline.reconcile(Some(sample), Playback::Playing, 1.5, at(5));
        assert_eq!(timeline.at(at(6)).position_ms, 6750.0);
        assert_eq!(timeline.at(at(20)).position_ms, 8000.0);
    }

    #[test]
    fn accepted_seek_survives_stale_sample_until_player_reports_position() {
        let start = Instant::now();
        let stale = Sample {
            position_ms: 3000.,
            updated_ticks: 10,
            ..Default::default()
        };
        for playback in [Playback::Playing, Playback::Paused] {
            let mut clock = Timeline::new(start);
            clock.reconcile(Some(stale), playback, 1., start);
            clock.accepted_seek(12000., start);
            let later = start + Duration::from_secs(1);
            clock.reconcile(Some(stale), playback, 1., later);
            assert_eq!(
                clock.at(later).position_ms,
                if playback == Playback::Playing {
                    13000.
                } else {
                    12000.
                }
            );
            clock.reconcile(
                Some(Sample {
                    position_ms: 12100.,
                    updated_ticks: 11,
                    ..stale
                }),
                playback,
                1.,
                later,
            );
            assert_eq!(clock.at(later).position_ms, 12100.);
        }
    }

    #[test]
    fn seeks_reanchor_and_new_tracks_reject_old_timeline() {
        let now = Instant::now();
        let mut timeline = Timeline::new(now);
        let first = Sample {
            position_ms: 5000.0,
            updated_ticks: 10,
            ..Default::default()
        };
        let seek = Sample {
            position_ms: 2000.0,
            updated_ticks: 11,
            ..first
        };
        timeline.reconcile(Some(first), Playback::Playing, 1.0, now);
        timeline.reconcile(Some(seek), Playback::Playing, 1.0, now);
        timeline.reconcile(Some(first), Playback::Playing, 1.0, now);
        assert_eq!(timeline.at(now).position_ms, 2000.0);
        timeline.reset_track(now);
        timeline.reconcile(Some(seek), Playback::Playing, 1.0, now);
        assert!(!timeline.at(now).valid);
        timeline.reconcile(
            Some(Sample {
                updated_ticks: 12,
                position_ms: 100.0,
                ..seek
            }),
            Playback::Playing,
            1.0,
            now,
        );
        assert_eq!(timeline.at(now).position_ms, 100.0);
    }

    #[test]
    fn media_commands_must_match_the_original_session_and_track() {
        assert!(validate_target(Some(1), 5, 1, 5).is_ok());
        assert!(validate_target(Some(2), 6, 1, 5).is_err());
        assert!(validate_target(Some(1), 6, 1, 5).is_err());
        assert!(validate_target(None, 5, 1, 5).is_err());
    }

    #[test]
    fn generations_reject_results_from_outgoing_tracks() {
        let mut active = Generation::default();
        let request = active;
        active.advance();
        assert!(!active.accepts(request));
        assert!(active.accepts(active));
    }
}
