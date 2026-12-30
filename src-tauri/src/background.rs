use rusqlite::Connection;
use std::{
    fs::File,
    io::{BufReader, Cursor, Read, Seek, SeekFrom},
    path::{Path, PathBuf},
};
use tauri::{
    http::{Request, Response},
    AppHandle, Manager,
};

fn database(app: &AppHandle) -> Option<Connection> {
    let dir = app.path().app_local_data_dir().ok()?;
    std::fs::create_dir_all(&dir).ok()?;
    let db = Connection::open(dir.join("backgrounds.sqlite3")).ok()?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS sources(id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),path TEXT UNIQUE,mime TEXT)").ok()?;
    Some(db)
}

#[cfg(windows)]
fn pick(owner: isize, video: bool) -> Result<Option<PathBuf>, String> {
    use windows::{
        core::{PCWSTR, PWSTR},
        Win32::{Foundation::HWND, UI::Controls::Dialogs::*},
    };
    let filter: Vec<_> = if video {
        "Local video\0*.mp4;*.m4v;*.webm\0\0"
    } else {
        "Local image\0*.jpg;*.jpeg;*.png;*.webp;*.bmp\0\0"
    }
    .encode_utf16()
    .collect();
    let mut name = vec![0u16; 32768];
    let mut dialog = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as _,
        hwndOwner: HWND(owner as _),
        lpstrFilter: PCWSTR(filter.as_ptr()),
        lpstrFile: PWSTR(name.as_mut_ptr()),
        nMaxFile: name.len() as _,
        Flags: OFN_FILEMUSTEXIST
            | OFN_PATHMUSTEXIST
            | OFN_NOCHANGEDIR
            | OFN_EXPLORER
            | OFN_HIDEREADONLY,
        ..Default::default()
    };
    // The owned UTF-16 buffers live through this synchronous call.
    if !unsafe { GetOpenFileNameW(&mut dialog) }.as_bool() {
        return if unsafe { CommDlgExtendedError() }.0 == 0 {
            Ok(None)
        } else {
            Err("Could not open picker".into())
        };
    }
    let end = name.iter().position(|&v| v == 0).unwrap_or(name.len());
    Ok(Some(String::from_utf16_lossy(&name[..end]).into()))
}

fn inspect(path: &Path, video: bool) -> Option<&'static str> {
    let mut f = File::open(path).ok()?;
    let meta = f.metadata().ok()?;
    if !meta.is_file() || (!video && meta.len() > 64 * 1024 * 1024) {
        return None;
    }
    let mut head = [0; 16];
    f.read_exact(&mut head).ok()?;
    match (video, path.extension()?.to_str()?.to_lowercase().as_str()) {
        (true, "mp4" | "m4v") if &head[4..8] == b"ftyp" => Some("video/mp4"),
        (true, "webm") if head.starts_with(&[26, 69, 223, 163]) => Some("video/webm"),
        (false, "jpg" | "jpeg" | "webp" | "png" | "bmp") if image::guess_format(&head).is_ok() => {
            Some("image/png")
        }
        _ => None,
    }
}
#[tauri::command]
pub async fn choose_background(
    window: tauri::WebviewWindow,
    app: AppHandle,
    video: bool,
) -> Result<Option<String>, String> {
    if window.label() != "main" {
        return Err("Only available in Studio".into());
    }
    #[cfg(windows)]
    let owner = window.hwnd().map_err(|_| "Window unavailable")?.0 as isize;
    #[cfg(not(windows))]
    let owner = 0;
    tauri::async_runtime::spawn_blocking(move || register(&app, owner, video))
        .await
        .map_err(|_| "Picker failed")?
}

fn register(app: &AppHandle, owner: isize, video: bool) -> Result<Option<String>, String> {
    let Some(path) = pick(owner, video)? else {
        return Ok(None);
    };
    let path = path.canonicalize().map_err(|_| "File unavailable")?;
    let mime =
        inspect(&path, video).ok_or("Invalid or unsupported file. Images must be under 64 MiB.")?;
    let db = database(app).ok_or("Cannot open background library")?;
    let sql="INSERT INTO sources(path,mime) VALUES(?1,?2) ON CONFLICT(path) DO UPDATE SET mime=excluded.mime RETURNING id";
    db.query_row(
        sql,
        [path.to_str().ok_or("Unsupported filename")?, mime],
        |r| r.get(0),
    )
    .map(Some)
    .map_err(|_| "Cannot save selection".into())
}
#[cfg(not(windows))]
fn pick(_: isize, _: bool) -> Result<Option<PathBuf>, String> {
    Err("Requires Windows".into())
}

fn segment(range: &str, len: u64) -> Option<(u64, u64)> {
    let (a, b) = range.strip_prefix("bytes=")?.split_once('-')?;
    let last = len.checked_sub(1)?;
    let start = if a.is_empty() {
        len.saturating_sub(b.parse().ok()?)
    } else {
        a.parse().ok()?
    };
    if start > last {
        return None;
    }
    let end = if b.is_empty() || a.is_empty() {
        last
    } else {
        b.parse::<u64>().ok()?.min(last)
    };
    (end >= start).then_some((start, end.min(start + 2 * 1024 * 1024 - 1)))
}
fn image_bytes(file: File) -> Option<Vec<u8>> {
    let mut reader = image::ImageReader::new(BufReader::new(file))
        .with_guessed_format()
        .ok()?;
    let mut limits = image::Limits::default();
    limits.max_image_width = Some(12000);
    limits.max_image_height = Some(12000);
    limits.max_alloc = Some(192 * 1024 * 1024);
    reader.limits(limits);
    let im = reader.decode().ok()?;
    let im = if im.width().max(im.height()) > 2560 {
        im.thumbnail(2560, 2560)
    } else {
        im
    };
    let mut out = Cursor::new(Vec::new());
    im.write_to(&mut out, image::ImageFormat::Png).ok()?;
    Some(out.into_inner())
}
pub fn serve(app: &AppHandle, req: &Request<Vec<u8>>) -> Option<Response<Vec<u8>>> {
    let key = req.uri().path().strip_prefix('/')?;
    if key.len() != 32 || !key.bytes().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    let (path, mime): (String, String) = database(app)?
        .query_row("SELECT path,mime FROM sources WHERE id=?1", [key], |row| {
            Ok((row.get(0)?, row.get(1)?))
        })
        .ok()?;
    let path = PathBuf::from(path);
    if path.canonicalize().ok()? != path || inspect(&path, mime.starts_with("video"))? != mime {
        return None;
    }
    let mut file = File::open(path).ok()?;
    let response = Response::builder()
        .header("Content-Type", &mime)
        .header("Cache-Control", "no-store")
        .header("X-Content-Type-Options", "nosniff");
    if mime.starts_with("image") {
        // Bound concurrent full-size decode memory even during rapid source switches.
        static DECODE: std::sync::Mutex<()> = std::sync::Mutex::new(());
        let _slot = DECODE.lock().ok()?;
        return response.body(image_bytes(file)?).ok();
    }
    let length = file.metadata().ok()?.len();
    let range = req
        .headers()
        .get("range")
        .and_then(|x| x.to_str().ok())
        .unwrap_or("bytes=0-");
    let Some((start, end)) = segment(range, length) else {
        return response
            .status(416)
            .header("Content-Range", format!("bytes */{length}"))
            .body(vec![])
            .ok();
    };
    file.seek(SeekFrom::Start(start)).ok()?;
    let mut bytes = vec![0; (end - start + 1) as usize];
    file.read_exact(&mut bytes).ok()?;
    response
        .status(206)
        .header("Accept-Ranges", "bytes")
        .header("Content-Length", bytes.len())
        .header("Content-Range", format!("bytes {start}-{end}/{length}"))
        .body(bytes)
        .ok()
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn media_ranges_are_bounded() {
        assert_eq!(segment("bytes=12-", 100), Some((12, 99)));
        assert_eq!(segment("bytes=-10", 100), Some((90, 99)));
        assert_eq!(segment("bytes=0-", 9000000), Some((0, 2097151)));
        assert_eq!(segment("bytes=3-1", 100), None);
        assert_eq!(segment("bytes=10-", 10), None);
    }
    #[test]
    fn missing_and_wrong_types_fail() {
        assert!(image_bytes(File::open("Cargo.toml").unwrap()).is_none());
        assert!(inspect(Path::new("absent-fixture.mp4"), true).is_none());
        assert!(inspect(Path::new("Cargo.toml"), false).is_none());
    }
}
