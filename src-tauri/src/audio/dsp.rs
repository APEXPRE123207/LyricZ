use super::Settings;
use serde::Serialize;
use std::f32::consts::TAU;

const N: usize = 2048;
const HOP: usize = N / 2;
#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Features {
    pub rms: f32,
    pub peak: f32,
    pub loudness: f32,
    pub peak_hold: f32,
    pub bands: [f32; 5],
    pub spectrum: Vec<f32>,
    pub flux: f32,
    pub beat_id: u64,
    pub strength: f32,
    pub bpm: Option<f32>,
    pub confidence: f32,
    pub silent: bool,
    pub frames: u64,
}

pub struct Analyzer {
    rate: f32,
    input: Vec<f32>,
    cursor: usize,
    window: Vec<f32>,
    roots: Vec<(f32, f32)>,
    bins: Vec<(f32, f32)>,
    last: Vec<f32>,
    mapping: Vec<(usize, usize)>,
    baseline: f32,
    bass: f32,
    last_beat: u64,
    interval: f32,
    run: u32,
    quiet: usize,
    pub output: Features,
}
impl Analyzer {
    pub fn new(rate: u32, count: usize) -> Self {
        let rate = rate as f32;
        let high = (rate / 2.).min(20000.);
        let mapping = (0..=HOP)
            .map(|i| {
                let hz = i as f32 * rate / N as f32;
                let band = [150., 500., 2000., 6000.].partition_point(|&edge| hz >= edge);
                let index = ((hz / 20.).ln() / (high / 20.).ln() * count as f32) as usize;
                (band, index.min(count - 1))
            })
            .collect();
        Self {
            rate,
            input: vec![0.; N],
            cursor: 0,
            window: (0..N)
                .map(|i| 0.5 - 0.5 * (TAU * i as f32 / N as f32).cos())
                .collect(),
            roots: (0..HOP)
                .map(|i| (-TAU * i as f32 / N as f32).sin_cos())
                .collect(),
            bins: vec![(0., 0.); N],
            last: vec![0.; HOP + 1],
            mapping,
            baseline: 0.,
            bass: 0.,
            last_beat: 0,
            interval: 0.,
            run: 0,
            quiet: 0,
            output: Features {
                silent: true,
                spectrum: vec![0.; count],
                ..Default::default()
            },
        }
    }
    pub fn push(&mut self, sample: f32, s: &Settings) {
        self.input[self.cursor] = if sample.is_finite() {
            sample.clamp(-1., 1.)
        } else {
            0.
        };
        self.cursor += 1;
        if self.cursor == N {
            self.analyze(s);
            self.input.copy_within(HOP.., 0);
            self.cursor = HOP;
        }
    }
    fn transform(&mut self) {
        // Bit-reversed Hann input, in-place radix-two butterflies.
        for (i, (&v, &w)) in self.input.iter().zip(&self.window).enumerate() {
            self.bins[i.reverse_bits() >> (usize::BITS - N.trailing_zeros())] = (v * w, 0.);
        }
        let mut width = 2;
        while width <= N {
            for block in self.bins.chunks_exact_mut(width) {
                let (left, right) = block.split_at_mut(width / 2);
                for (i, (a, b)) in left.iter_mut().zip(right).enumerate() {
                    let (sin, cos) = self.roots[i * N / width];
                    let re = b.0 * cos - b.1 * sin;
                    let im = b.0 * sin + b.1 * cos;
                    *b = (a.0 - re, a.1 - im);
                    *a = (a.0 + re, a.1 + im);
                }
            }
            width *= 2;
        }
    }
    fn analyze(&mut self, s: &Settings) {
        let rms = (self.input.iter().map(|x| x * x).sum::<f32>() / N as f32).sqrt();
        let silent = rms < 0.0001;
        if !silent {
            self.transform();
        }
        let o = &mut self.output;
        o.frames += 1;
        o.rms = rms;
        o.peak = self.input.iter().fold(0f32, |p, x| p.max(x.abs()));
        let dt = HOP as f32 / self.rate;
        let ms = if rms > o.loudness {
            s.attack
        } else {
            s.release
        };
        let alpha = if s.smoothing {
            1. - (-1000. * dt / ms as f32).exp()
        } else {
            1.
        };
        o.loudness += alpha * (rms - o.loudness);
        o.peak_hold = o.peak.max(o.peak_hold * (-3. * dt).exp());
        o.strength *= (-10. * dt).exp();
        o.spectrum.fill(0.);
        o.bands.fill(0.);
        o.flux = 0.;
        if silent {
            self.quiet += HOP;
            self.last.fill(0.);
        } else {
            self.quiet = 0;
            for i in 1..=HOP {
                let (re, im) = self.bins[i];
                let amp = (re * re + im * im).sqrt() * 4. / N as f32;
                let (band, index) = self.mapping[i];
                o.bands[band] += amp * amp;
                o.spectrum[index] = o.spectrum[index].max(amp.min(1.));
                o.flux += (amp - self.last[i]).max(0.);
                self.last[i] = amp;
            }
        }
        o.silent = silent;
        let bass = o.bands[0].sqrt();
        let novelty = o.flux + 2. * (bass - self.bass).max(0.);
        self.bass = bass;
        let threshold = self.baseline * (4. - 0.025 * s.sensitivity as f32) + 0.003;
        self.baseline += (novelty - self.baseline) * (1. - (-dt / 0.35).exp());
        let elapsed = (o.frames - self.last_beat) as f32 * dt;
        if elapsed > 2. {
            self.run = 0;
            o.bpm = None;
            o.confidence = 0.;
        }
        if !silent && novelty > threshold && elapsed >= 0.24 {
            o.beat_id += 1;
            o.strength = (1. - threshold / novelty).clamp(0., 1.);
            if self.last_beat > 0 && elapsed <= 1.5 {
                if (elapsed - self.interval).abs() < self.interval * 0.14 {
                    self.interval += 0.25 * (elapsed - self.interval);
                    self.run = self.run.saturating_add(1);
                } else {
                    self.interval = elapsed;
                    self.run = 1;
                }
                o.confidence = (self.run as f32 / 6.).min(1.);
                o.bpm = (self.run >= 2).then_some(60. / self.interval);
            } else {
                self.run = 0;
                o.bpm = None;
                o.confidence = 0.;
            }
            self.last_beat = o.frames;
        }
    }
    pub fn sustained_silence(&self) -> bool {
        self.quiet > self.rate as usize
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn signal(freq: &[f32], seconds: f32) -> Analyzer {
        let mut a = Analyzer::new(48000, 32);
        let settings = Settings::default();
        for i in 0..(48000. * seconds) as usize {
            a.push(
                freq.iter()
                    .map(|f| 0.4 * (TAU * f * i as f32 / 48000.).sin())
                    .sum(),
                &settings,
            );
        }
        a
    }
    #[test]
    fn tones_and_levels() {
        for (i, f) in [93.75, 375., 1500., 3000., 9000.].into_iter().enumerate() {
            let a = signal(&[f], 0.3);
            assert!((a.output.rms - 0.4 / 2f32.sqrt()).abs() < 0.001);
            assert!((a.output.peak - 0.4).abs() < 0.001);
            assert!(a.output.bands[i] > 0.22);
            assert_eq!(a.output.spectrum.len(), 32);
        }
        let o = signal(&[93.75, 9000.], 0.1).output;
        assert!(o.bands[0] > 0.2 && o.bands[4] > 0.2 && o.bands[2] < 0.001);
    }
    #[test]
    fn quiet_invalid_and_bounds() {
        let mut a = Analyzer::new(44100, 64);
        let s = Settings::default();
        for _ in 0..100000 {
            a.push(f32::NAN, &s);
        }
        assert!(a.sustained_silence() && a.output.silent);
        assert_eq!(a.output.beat_id, 0);
        assert_eq!(a.input.len(), N);
        assert!(a.cursor < N);
    }
    #[test]
    fn attack_and_release() {
        let mut a = signal(&[375.], 0.045);
        assert!(a.output.loudness > 0. && a.output.loudness < a.output.rms);
        let s = Settings::default();
        // Allow the partly filled hop to pass before checking a fully silent window.
        for _ in 0..N + HOP {
            a.push(0., &s);
        }
        assert!(a.output.silent && a.output.loudness > 0. && a.output.peak_hold > 0.);
    }
    #[test]
    fn rhythmic_pulses() {
        let mut a = Analyzer::new(48000, 64);
        let s = Settings::default();
        for i in 0..48000 * 6 {
            let v = if i % 24000 < 3600 {
                (TAU * 90. * i as f32 / 48000.).sin() * 0.6
            } else {
                0.
            };
            a.push(v, &s);
        }
        assert_eq!(a.output.beat_id, 11);
        assert!((a.output.bpm.unwrap() - 120.).abs() < 4. && a.output.confidence > 0.9);
    }
}
