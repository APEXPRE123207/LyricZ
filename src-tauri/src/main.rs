#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod audio;
mod background;
mod commands;
mod desktop;
mod lyrics;
mod media;
mod visual;
mod windows_session;

use tauri::Manager;
use tauri_plugin_global_shortcut::GlobalShortcutExt;
fn main() {
    let Some(session) = windows_session::acquire() else {
        return;
    };
    let worker = std::sync::Arc::new(std::sync::Mutex::new(None));
    let started = worker.clone();
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .register_asynchronous_uri_scheme_protocol("lyriczmedia", |ctx, request, responder| {
            let app = ctx.app_handle().clone();
            let allowed = ctx.webview_label() == "presentation";
            tauri::async_runtime::spawn_blocking(move || {
                let response = if allowed {
                    background::serve(&app, &request)
                } else {
                    None
                };
                responder.respond(response.unwrap_or_else(|| {
                    tauri::http::Response::builder()
                        .status(404)
                        .body(Vec::new())
                        .unwrap()
                }));
            });
        })
        .on_window_event(visual::on_window_event)
        .setup(move |app| {
            app.manage(audio::Audio::start()?);
            let (lyrics, tracks) = lyrics::Lyrics::start(app.handle().clone());
            app.manage(lyrics);
            app.manage(media::Media::start(app.handle().clone(), tracks));
            app.manage(visual::Visuals::default());
            let handle = app.handle().clone();
            app.state::<visual::Visuals>().start(handle.clone());
            desktop::init(&handle)?;
            *started.lock().unwrap() = Some(windows_session::start(handle, session));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            desktop::desktop_sync,
            desktop::export_json,
            desktop::desktop_startup,
            desktop::desktop_action,
            desktop::desktop_keys,
            commands::backend_status,
            background::choose_background,
            audio::audio_config,
            audio::audio_devices,
            audio::audio_read,
            media::media_state,
            media::media_preferences,
            media::media_control,
            media::media_artwork,
            visual::visual_read,
            visual::visual_config,
            visual::visual_action,
            lyrics::lyrics_state,
            lyrics::lyrics_document,
            lyrics::lyrics_annotations,
            lyrics::lyrics_settings,
            lyrics::lyrics_edit,
        ])
        .build(tauri::generate_context!())
        .expect("failed to build Lyricz")
        .run(move |app, event| {
            if matches!(event, tauri::RunEvent::ExitRequested { .. }) {
                let _ = app.global_shortcut().unregister_all();
                windows_session::stop();
            }
            if matches!(event, tauri::RunEvent::Exit) {
                windows_session::stop();
                if let Some(thread) = worker.lock().unwrap().take() {
                    let _ = thread.join();
                }
                app.state::<audio::Audio>().stop();
                app.state::<visual::Visuals>().stop();
                app.state::<media::Media>().stop();
                app.state::<lyrics::Lyrics>().stop();
            }
        });
}
