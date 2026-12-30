use super::{dsp::Analyzer, Settings};
use std::{ptr, slice};
use windows::{
    core::{Error, Result, PWSTR},
    Win32::{
        Devices::FunctionDiscovery::PKEY_Device_FriendlyName,
        Media::Audio::*,
        System::Com::{
            StructuredStorage::{PropVariantClear, PropVariantToStringAlloc},
            *,
        },
    },
};

pub struct Apartment;
impl Apartment {
    pub fn enter() -> Result<Self> {
        unsafe {
            CoInitializeEx(None, COINIT_MULTITHREADED).ok()?;
        }
        Ok(Self)
    }
}
impl Drop for Apartment {
    fn drop(&mut self) {
        unsafe { CoUninitialize() }
    }
}

#[derive(Clone, serde::Serialize)]
pub struct Device {
    pub id: String,
    pub name: String,
}
fn consume(value: PWSTR) -> String {
    unsafe {
        let string = value.to_string().unwrap_or_default();
        CoTaskMemFree(Some(value.0.cast()));
        string
    }
}
fn describe(d: &IMMDevice) -> Result<Device> {
    unsafe {
        let id = consume(d.GetId()?);
        let name = (|| -> Result<String> {
            let mut prop = d
                .OpenPropertyStore(STGM_READ)?
                .GetValue(&PKEY_Device_FriendlyName)?;
            let value = PropVariantToStringAlloc(&prop);
            let _ = PropVariantClear(&mut prop);
            Ok(consume(value?))
        })()
        .unwrap_or_else(|_| id.clone());
        Ok(Device { id, name })
    }
}
fn enumerator() -> Result<IMMDeviceEnumerator> {
    unsafe { CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL) }
}
fn render_devices() -> Result<Vec<IMMDevice>> {
    unsafe {
        let list = enumerator()?.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)?;
        (0..list.GetCount()?).map(|i| list.Item(i)).collect()
    }
}
pub fn devices() -> Result<Vec<Device>> {
    let _com = Apartment::enter()?;
    render_devices()?.iter().map(describe).collect()
}
pub fn resolve(id: &str) -> Result<(IMMDevice, Device)> {
    if id.is_empty() {
        let d = unsafe { enumerator()?.GetDefaultAudioEndpoint(eRender, eConsole)? };
        let info = describe(&d)?;
        return Ok((d, info));
    }
    // Resolve only IDs from the active render collection, even for untrusted IPC.
    for d in render_devices()? {
        let info = describe(&d)?;
        if info.id == id {
            return Ok((d, info));
        }
    }
    Err(Error::new(
        windows::Win32::Foundation::E_FAIL,
        "Selected playback device disconnected",
    ))
}

#[derive(Clone, Copy)]
struct Format {
    float: bool,
    bytes: usize,
    channels: usize,
}
impl Format {
    fn decode(self, frame: &[u8]) -> f32 {
        let mut sum = 0.;
        for c in frame.chunks_exact(self.bytes) {
            let x = match (self.float, c) {
                (true, [a, b, c, d]) => f32::from_le_bytes([*a, *b, *c, *d]),
                (true, [a, b, c, d, e, f, g, h]) => {
                    f64::from_le_bytes([*a, *b, *c, *d, *e, *f, *g, *h]) as f32
                }
                (false, [x]) => (*x as f32 - 128.) / 128.,
                (false, [a, b]) => i16::from_le_bytes([*a, *b]) as f32 / 32768.,
                (false, [a, b, c]) => i32::from_le_bytes([0, *a, *b, *c]) as f32 / 2147483648.,
                (false, [a, b, c, d]) => i32::from_le_bytes([*a, *b, *c, *d]) as f32 / 2147483648.,
                _ => 0.,
            };
            if x.is_finite() {
                sum += x.clamp(-1., 1.);
            }
        }
        sum / self.channels as f32
    }
}
pub struct Stream {
    capture: IAudioCaptureClient,
    client: IAudioClient,
    format: Format,
    pub rate: u32,
    pub device: Device,
    pub analyzer: Analyzer,
    pub gaps: u64,
    pub packet_ms: f32,
    received: bool,
}
impl Stream {
    pub fn open(
        endpoint: IMMDevice,
        device: Device,
        s: &Settings,
    ) -> std::result::Result<Self, String> {
        unsafe {
            let client: IAudioClient = endpoint.Activate(CLSCTX_ALL, None).map_err(message)?;
            let ptr = client.GetMixFormat().map_err(message)?;
            let wave = *ptr;
            let mut tag = wave.wFormatTag as u32;
            if tag == 0xfffe && wave.cbSize >= 22 {
                let sub = (*ptr.cast::<WAVEFORMATEXTENSIBLE>()).SubFormat;
                tag = match sub.to_u128() {
                    0x00000001_0000_0010_8000_00aa00389b71 => 1,
                    0x00000003_0000_0010_8000_00aa00389b71 => 3,
                    _ => 0,
                };
            }
            let rate = wave.nSamplesPerSec;
            let bits = wave.wBitsPerSample;
            let format = Format {
                float: tag == 3,
                bytes: bits as usize / 8,
                channels: wave.nChannels as usize,
            };
            let valid = matches!((tag, bits), (1, 8 | 16 | 24 | 32) | (3, 32 | 64))
                && (8000..=384000).contains(&rate)
                && (1..=64).contains(&format.channels)
                && wave.nBlockAlign as usize == format.channels * format.bytes;
            let init = if valid {
                client.Initialize(
                    AUDCLNT_SHAREMODE_SHARED,
                    AUDCLNT_STREAMFLAGS_LOOPBACK,
                    1_000_000,
                    0,
                    ptr,
                    None,
                )
            } else {
                Ok(())
            };
            CoTaskMemFree(Some(ptr.cast()));
            if !valid {
                return Err(format!(
                    "Unsupported output format ({bits} bits, {rate} Hz)"
                ));
            }
            init.map_err(message)?;
            let capture = client.GetService().map_err(message)?;
            client.Start().map_err(message)?;
            Ok(Self {
                capture,
                client,
                format,
                rate,
                device,
                analyzer: Analyzer::new(rate, s.resolution),
                gaps: 0,
                packet_ms: 0.,
                received: false,
            })
        }
    }
    pub fn drain(&mut self, s: &Settings) -> Result<bool> {
        let mut any = false;
        unsafe {
            for _ in 0..32 {
                if self.capture.GetNextPacketSize()? == 0 {
                    break;
                }
                let (mut bytes, mut frames, mut flags) = (ptr::null_mut(), 0, 0);
                self.capture
                    .GetBuffer(&mut bytes, &mut frames, &mut flags, None, None)?;
                if frames == 0 {
                    break;
                }
                if self.received && flags & AUDCLNT_BUFFERFLAGS_DATA_DISCONTINUITY.0 as u32 != 0 {
                    self.gaps += 1;
                    self.analyzer = Analyzer::new(self.rate, s.resolution);
                }
                self.received = true;
                any = true;
                self.packet_ms = 1000. * frames as f32 / self.rate as f32;
                let stride = self.format.channels * self.format.bytes;
                // WASAPI owns the interleaved packet until ReleaseBuffer on this thread.
                if flags & AUDCLNT_BUFFERFLAGS_SILENT.0 as u32 != 0 || bytes.is_null() {
                    for _ in 0..frames {
                        self.analyzer.push(0., s);
                    }
                } else {
                    let data = slice::from_raw_parts(bytes, frames as usize * stride);
                    for frame in data.chunks_exact(stride) {
                        self.analyzer.push(self.format.decode(frame), s);
                    }
                }
                self.capture.ReleaseBuffer(frames)?;
            }
        }
        Ok(any)
    }
}
pub fn message(error: Error) -> String {
    error.to_string()
}
impl Drop for Stream {
    fn drop(&mut self) {
        unsafe {
            let _ = self.client.Stop();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn pcm() {
        for bytes in 1..=4 {
            let format = Format {
                float: false,
                bytes,
                channels: 1,
            };
            let mut frame = vec![0; bytes];
            if bytes > 1 {
                frame[bytes - 1] = 128;
            }
            assert_eq!(format.decode(&frame), -1.);
        }
        let stereo = Format {
            float: false,
            bytes: 2,
            channels: 2,
        };
        assert_eq!(stereo.decode(&[0, 64, 0, 192]), 0.);
        let surround = Format {
            float: true,
            bytes: 4,
            channels: 6,
        };
        assert_eq!(surround.decode(&0.25f32.to_le_bytes().repeat(6)), 0.25);
    }
}
