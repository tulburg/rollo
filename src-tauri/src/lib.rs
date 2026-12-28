//! Desktop shell for Rollo. The interface and the renderer are served by Rollo's engine, which is
//! packed inside the app; the app starts it, shows it in a window, and stops it on the way out.

use std::net::TcpStream;
use std::path::PathBuf;
use std::process::{Child, Command};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{Manager, RunEvent, TitleBarStyle, WebviewUrl, WebviewWindowBuilder};

struct Server(Mutex<Option<Child>>);

fn port() -> u16 {
    std::env::var("ROLLO_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(4420)
}
fn up() -> bool {
    TcpStream::connect_timeout(&([127, 0, 0, 1], port()).into(), Duration::from_millis(200)).is_ok()
}
fn start(resources: PathBuf) -> Option<Child> {
    if up() {
        return None;
    }
    // Apps opened from Finder do not get the shell's PATH, and ffmpeg and Claude Code live outside the system's.
    let home = std::env::var("HOME").unwrap_or_default();
    let path = format!("/opt/homebrew/bin:/usr/local/bin:{home}/.local/bin:{home}/.bun/bin:{}", std::env::var("PATH").unwrap_or_default());
    let child = Command::new(resources.join("rollo-engine"))
        .arg("serve")
        .current_dir(&resources)
        .env("PATH", path)
        .env("ROLLO_WEB_DIR", resources.join("dist"))
        .env("ROLLO_SKILL_DIR", resources.join("skills/rollo"))
        .env("ROLLO_PORT", port().to_string())
        .env("ROLLO_PARENT_PID", std::process::id().to_string())
        .spawn()
        .map_err(|e| eprintln!("could not start Rollo's engine: {e}"))
        .ok()?;
    let until = Instant::now() + Duration::from_secs(20);
    while Instant::now() < until && !up() {
        std::thread::sleep(Duration::from_millis(60));
    }
    Some(child)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(Server(Mutex::new(None)))
        .setup(|app| {
            let url = if cfg!(debug_assertions) {
                WebviewUrl::App("/".into())
            } else {
                *app.state::<Server>().0.lock().unwrap() = start(app.path().resource_dir()?);
                WebviewUrl::External(format!("http://127.0.0.1:{}", port()).parse().unwrap())
            };
            WebviewWindowBuilder::new(app, "main", url)
                .title("Rollo")
                .inner_size(1440.0, 920.0)
                .min_inner_size(1080.0, 700.0)
                .title_bar_style(TitleBarStyle::Overlay)
                .hidden_title(true)
                .traffic_light_position(tauri::LogicalPosition::new(18.0, 24.0))
                .disable_drag_drop_handler()
                .build()?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Rollo");
    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(mut child) = handle.state::<Server>().0.lock().unwrap().take() {
                let _ = child.kill();
            }
        }
    });
}
