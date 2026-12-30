use std::{
    ptr::{null, null_mut},
    sync::atomic::{AtomicBool, Ordering},
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager};
use windows_sys::Win32::{
    Foundation::*,
    System::{Power::*, Registry::*, Threading::*},
};

fn wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}
pub struct Session(pub usize);
impl Drop for Session {
    fn drop(&mut self) {
        unsafe {
            CloseHandle(self.0 as HANDLE);
        }
    }
}
pub fn acquire() -> Option<Session> {
    let name = wide(if cfg!(test) {
        "Local\\Lyricz.Test.Instance"
    } else {
        "Local\\Lyricz.ControlCentre.1"
    });
    // An auto-reset event doubles as the per-session instance guard and activation signal.
    unsafe {
        let h = CreateEventW(null(), 0, 0, name.as_ptr());
        let existing = GetLastError() == ERROR_ALREADY_EXISTS;
        if h.is_null() {
            return None;
        }
        if existing {
            SetEvent(h);
            CloseHandle(h);
            None
        } else {
            Some(Session(h as usize))
        }
    }
}
pub static AWAKE: AtomicBool = AtomicBool::new(false);
pub static BATTERY: AtomicBool = AtomicBool::new(false);
static STOP: AtomicBool = AtomicBool::new(false);
pub fn start(app: AppHandle, session: Session) -> std::thread::JoinHandle<()> {
    std::thread::spawn(move || {
        let mut awake = false;
        while !STOP.load(Ordering::Acquire) {
            let mut power = SYSTEM_POWER_STATUS::default();
            if unsafe { GetSystemPowerStatus(&mut power) } != 0 {
                let battery = power.ACLineStatus == 0;
                if BATTERY.swap(battery, Ordering::Relaxed) != battery {
                    let _ = app.emit_to("main", "desktop-battery", battery);
                }
            }
            let next =
                AWAKE.load(Ordering::Relaxed) && app.state::<crate::media::Media>().playing();
            if next != awake {
                unsafe {
                    SetThreadExecutionState(if next {
                        ES_CONTINUOUS | ES_DISPLAY_REQUIRED
                    } else {
                        ES_CONTINUOUS
                    });
                }
                awake = next
            }
            if unsafe { WaitForSingleObject(session.0 as HANDLE, 1000) } == WAIT_OBJECT_0 {
                crate::desktop::open(&app)
            }
        }
        unsafe {
            SetThreadExecutionState(ES_CONTINUOUS);
        }
        drop(session);
    })
}
pub fn stop() {
    STOP.store(true, Ordering::Release);
    AWAKE.store(false, Ordering::Relaxed)
}
pub fn delay() -> Duration {
    Duration::from_millis(unsafe {
        windows_sys::Win32::UI::Input::KeyboardAndMouse::GetDoubleClickTime()
    } as u64)
}

pub fn startup(change: Option<bool>) -> Result<bool, String> {
    let path = wide("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    let name = wide("Lyricz");
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let value = wide(&format!("\"{}\" --login", exe.display()));
    if value.len() > 260 {
        return Err("Startup path is too long".into());
    }
    let mut buf = [0u16; 512];
    let mut size = 1024;
    // Touch only the named value and refuse to overwrite another installation.
    unsafe {
        let status = RegGetValueW(
            HKEY_CURRENT_USER,
            path.as_ptr(),
            name.as_ptr(),
            RRF_RT_REG_SZ,
            null_mut(),
            buf.as_mut_ptr().cast(),
            &mut size,
        );
        let exists = status == ERROR_SUCCESS;
        if !exists && status != ERROR_FILE_NOT_FOUND {
            return Err(format!("Cannot inspect startup ({status})"));
        }
        if exists && buf.get(..size as usize / 2) != Some(value.as_slice()) {
            return Err("Another Lyricz startup entry exists. It was left intact.".into());
        }
        if let Some(on) = change {
            if on != exists {
                let result = if on {
                    RegSetKeyValueW(
                        HKEY_CURRENT_USER,
                        path.as_ptr(),
                        name.as_ptr(),
                        REG_SZ,
                        value.as_ptr().cast(),
                        (value.len() * 2) as u32,
                    )
                } else {
                    RegDeleteKeyValueW(HKEY_CURRENT_USER, path.as_ptr(), name.as_ptr())
                };
                if result != ERROR_SUCCESS {
                    return Err(format!("Windows rejected startup change ({result})"));
                }
                return startup(None);
            }
        }
        Ok(exists)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn guard_signals_first_instance() {
        let first = acquire().expect("isolated test session");
        assert!(acquire().is_none());
        assert_eq!(
            unsafe { WaitForSingleObject(first.0 as HANDLE, 50) },
            WAIT_OBJECT_0
        );
    }
}
