use image::{codecs::jpeg::JpegEncoder, ImageFormat, ImageReader, Limits, RgbImage};
use serde::Serialize;
use std::{collections::VecDeque, io::Cursor, sync::Arc};

pub const MAX_INPUT: u64 = 8 * 1024 * 1024;
const CACHE_ENTRIES: usize = 8;

#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Palette {
    pub dominant: String,
    pub secondary: String,
    pub accent: String,
    pub background: String,
    pub foreground: String,
    pub stops: [String; 3],
}

impl Default for Palette {
    fn default() -> Self {
        make_palette([77, 88, 129], [120, 88, 139], [225, 156, 112])
    }
}

pub struct Artwork {
    pub id: u64,
    pub bytes: Vec<u8>,
    pub palette: Palette,
}

#[derive(Default)]
pub struct Cache {
    entries: VecDeque<(String, Arc<Artwork>)>,
    next_id: u64,
}

impl Cache {
    pub fn find(&mut self, key: &str) -> Option<Arc<Artwork>> {
        let index = self.entries.iter().position(|(name, _)| name == key)?;
        let entry = self.entries.remove(index)?;
        let artwork = entry.1.clone();
        self.entries.push_back(entry);
        Some(artwork)
    }

    pub fn insert(&mut self, key: String, bytes: Vec<u8>, palette: Palette) -> Arc<Artwork> {
        self.entries.retain(|(name, _)| name != &key);
        self.next_id += 1;
        let artwork = Arc::new(Artwork {
            id: self.next_id,
            bytes,
            palette,
        });
        self.entries.push_back((key, artwork.clone()));
        if self.entries.len() > CACHE_ENTRIES {
            self.entries.pop_front();
        }
        artwork
    }

    pub fn by_id(&self, id: u64) -> Option<Arc<Artwork>> {
        self.entries
            .iter()
            .find(|(_, art)| art.id == id)
            .map(|(_, art)| art.clone())
    }
}

pub fn decode(bytes: &[u8]) -> Result<(Vec<u8>, Palette), String> {
    if bytes.is_empty() || bytes.len() as u64 > MAX_INPUT {
        return Err("Artwork exceeds the 8 MiB limit or is empty".into());
    }
    let format = image::guess_format(bytes).map_err(|_| "Unrecognized artwork format")?;
    if !matches!(
        format,
        ImageFormat::Jpeg | ImageFormat::Png | ImageFormat::WebP | ImageFormat::Bmp
    ) {
        return Err("Unsupported artwork format".into());
    }
    let mut limits = Limits::default();
    limits.max_image_width = Some(4096);
    limits.max_image_height = Some(4096);
    limits.max_alloc = Some(64 * 1024 * 1024);
    let mut reader = ImageReader::with_format(Cursor::new(bytes), format);
    reader.limits(limits);
    let decoder = reader.into_decoder().map_err(|error| error.to_string())?;
    use image::ImageDecoder;
    if decoder.total_bytes() > 64 * 1024 * 1024 {
        return Err("Decoded artwork exceeds the memory limit".into());
    }
    let image = image::DynamicImage::from_decoder(decoder).map_err(|error| error.to_string())?;
    let thumbnail = image.thumbnail(384, 384).to_rgb8();
    let sampled = image.thumbnail(40, 40).to_rgb8();
    let palette = extract(&sampled);
    let mut result = Vec::new();
    JpegEncoder::new_with_quality(&mut result, 82)
        .encode_image(&thumbnail)
        .map_err(|error| error.to_string())?;
    Ok((result, palette))
}

fn distance(a: [u8; 3], b: [u8; 3]) -> u32 {
    a.into_iter()
        .zip(b)
        .map(|(a, b)| u32::from(a.abs_diff(b)).pow(2))
        .sum()
}

fn saturation(color: [u8; 3]) -> u32 {
    u32::from(color.into_iter().max().unwrap_or(0) - color.into_iter().min().unwrap_or(0))
}

fn mix(color: [u8; 3], target: u8, percent: u16) -> [u8; 3] {
    color.map(|channel| {
        ((u16::from(channel) * (100 - percent) + u16::from(target) * percent) / 100) as u8
    })
}

fn make_palette(dominant: [u8; 3], secondary: [u8; 3], accent: [u8; 3]) -> Palette {
    let hex = |[r, g, b]: [u8; 3]| format!("#{r:02x}{g:02x}{b:02x}");
    let background = mix(dominant, 0, 50);
    let linear = |value: u8| {
        let unit = f64::from(value) / 255.0;
        if unit <= 0.04045 {
            unit / 12.92
        } else {
            ((unit + 0.055) / 1.055).powf(2.4)
        }
    };
    let luminance = 0.2126 * linear(background[0])
        + 0.7152 * linear(background[1])
        + 0.0722 * linear(background[2]);
    let foreground = if luminance > 0.179 {
        "#000000"
    } else {
        "#ffffff"
    };
    Palette {
        dominant: hex(dominant),
        secondary: hex(secondary),
        accent: hex(accent),
        background: hex(background),
        foreground: foreground.into(),
        stops: [hex(dominant), hex(secondary), hex(accent)],
    }
}

fn extract(image: &RgbImage) -> Palette {
    let mut buckets = [[0_u32; 4]; 512];
    for pixel in image.pixels() {
        let [r, g, b] = pixel.0;
        let index = (usize::from(r >> 5) << 6) | (usize::from(g >> 5) << 3) | usize::from(b >> 5);
        let bin = &mut buckets[index];
        bin[0] += 1;
        bin[1] += u32::from(r);
        bin[2] += u32::from(g);
        bin[3] += u32::from(b);
    }
    let mut colors = buckets
        .into_iter()
        .filter(|bin| bin[0] != 0)
        .map(|[count, r, g, b]| (count, [r, g, b].map(|channel| (channel / count) as u8)))
        .collect::<Vec<_>>();
    colors.sort_by_key(|(count, _)| std::cmp::Reverse(*count));
    let Some(&(_, dominant)) = colors.first() else {
        return Palette::default();
    };
    let secondary = colors
        .iter()
        .find(|(_, color)| distance(*color, dominant) >= 2200)
        .map_or_else(
            || {
                if dominant.iter().copied().max().unwrap_or(0) > 170 {
                    mix(dominant, 0, 32)
                } else {
                    mix(dominant, 255, 30)
                }
            },
            |(_, color)| *color,
        );
    let accent = colors
        .iter()
        .filter(|(count, _)| *count >= (image.width() * image.height() / 40).max(1))
        .max_by_key(|(count, color)| saturation(*color) * 4 + *count / 8)
        .filter(|(_, color)| saturation(*color) >= 24)
        .map_or_else(
            || {
                if dominant.iter().copied().max().unwrap_or(0) > 190 {
                    mix(dominant, 0, 55)
                } else {
                    mix(dominant, 255, 55)
                }
            },
            |(_, color)| *color,
        );
    make_palette(dominant, secondary, accent)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cache_keeps_recent_tracks_and_evicts_the_oldest() {
        let mut cache = Cache::default();
        let first = cache.insert("track 0".into(), vec![42], Palette::default());
        for i in 1..CACHE_ENTRIES {
            cache.insert(format!("track {i}"), vec![], Palette::default());
        }
        assert_eq!(cache.find("track 0").unwrap().id, first.id);
        cache.insert("new".into(), vec![], Palette::default());
        assert!(cache.find("track 1").is_none());
        assert_eq!(cache.by_id(first.id).unwrap().bytes, [42]);
    }

    #[test]
    fn palette_extracts_colors_and_provides_monochrome_contrast() {
        let image = RgbImage::from_fn(8, 8, |x, _| {
            if x < 5 {
                image::Rgb([220, 25, 20])
            } else {
                image::Rgb([20, 55, 210])
            }
        });
        let palette = extract(&image);
        assert_eq!(palette.dominant, "#dc1914");
        assert_eq!(palette.secondary, "#1437d2");
        let white = extract(&RgbImage::from_pixel(2, 2, image::Rgb([255; 3])));
        assert_eq!(white.foreground, "#000000");
        let black = extract(&RgbImage::from_pixel(2, 2, image::Rgb([0; 3])));
        assert_eq!(black.foreground, "#ffffff");
        assert_ne!(white.dominant, white.secondary);
    }

    #[test]
    fn missing_and_invalid_artwork_never_enters_cache() {
        assert!(decode(&[]).is_err());
        assert!(decode(b"not an image").is_err());
        assert_eq!(extract(&RgbImage::new(0, 0)), Palette::default());
    }

    #[test]
    fn decodes_a_valid_fixture_to_bounded_jpeg() {
        let original = RgbImage::from_pixel(420, 400, image::Rgb([45, 90, 135]));
        let mut bytes = Vec::new();
        JpegEncoder::new(&mut bytes)
            .encode_image(&original)
            .unwrap();
        let (thumbnail, palette) = decode(&bytes).unwrap();
        assert_eq!(image::load_from_memory(&thumbnail).unwrap().width(), 384);
        assert_ne!(palette, Palette::default());
    }
}
