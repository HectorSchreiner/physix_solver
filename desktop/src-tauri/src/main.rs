// Physix desktop: a native window around the app. It starts the bundled Python server (the sidecar
// `physix-server`) on a free local port, shows a short "Starter …" screen until it answers, then loads
// the app with ?app=desktop so it opens on the File menu, as Word does. The server stops with the window.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::{TcpListener, TcpStream};
use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{Manager, RunEvent};
use tauri_plugin_shell::process::CommandChild;
use tauri_plugin_shell::ShellExt;

struct Server(Mutex<Option<CommandChild>>);

fn free_port() -> std::io::Result<u16> {
    Ok(TcpListener::bind("127.0.0.1:0")?.local_addr()?.port())
}

/// On NixOS, GTK finds its GSettings schemas only through XDG_DATA_DIRS; without them the file chooser
/// ("Åbn PDF …") aborts the program. The nix dev shell passes their paths in at build time.
fn add_gtk_schemas() {
    #[cfg(target_os = "linux")]
    if let Some(extra) = option_env!("PHYSIX_XDG_DATA_DIRS") {
        let current = std::env::var("XDG_DATA_DIRS").unwrap_or_else(|_| "/usr/local/share:/usr/share".into());
        std::env::set_var("XDG_DATA_DIRS", format!("{extra}:{current}"));
    }
}

fn main() {
    add_gtk_schemas();
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .manage(Server(Mutex::new(None)))
        .setup(|app| {
            let port = free_port()?;
            let (mut events, child) = app
                .shell()
                .sidecar("physix-server")?
                // the server stops by itself if this window goes away, even after a crash
                .args(["--port", &port.to_string(), "--parent-pid", &std::process::id().to_string()])
                .spawn()?;
            app.state::<Server>().0.lock().unwrap().replace(child);
            // keep reading the server's output so its pipes never fill up
            tauri::async_runtime::spawn(async move { while events.recv().await.is_some() {} });

            let window = app.get_webview_window("main").expect("the main window");
            std::thread::spawn(move || {
                let started = Instant::now();
                while started.elapsed() < Duration::from_secs(90) {
                    if TcpStream::connect(("127.0.0.1", port)).is_ok() {
                        let url = format!("http://127.0.0.1:{port}/?app=desktop");
                        let _ = window.navigate(url.parse().expect("a valid url"));
                        return;
                    }
                    std::thread::sleep(Duration::from_millis(150));
                }
                let _ = window.eval(
                    "document.getElementById('msg').textContent = 'Physix kunne ikke starte. Luk vinduet og prøv igen.'",
                );
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Physix could not start")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                if let Some(child) = app.state::<Server>().0.lock().unwrap().take() {
                    let _ = child.kill();
                }
            }
        });
}
