//! macOS: the "Install 'marka' Command…" item of the app menu.
//!
//! Linux packages already put the `marka` binary on the PATH; on macOS the app lives in
//! /Applications/Marka.app, so we install a small script, /usr/local/bin/marka, that hands the
//! files to the app through `open`. Opening by bundle id keeps working if the app is moved, and
//! `open` resolves relative paths against the terminal's folder and reuses the running window.

use std::io::ErrorKind;
use std::path::Path;
use std::process::Command;

use tauri::menu::{Menu, MenuItem, MenuItemKind};
use tauri::{AppHandle, Wry};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

pub const MENU_ID: &str = "cli-command";

const TARGET: &str = "/usr/local/bin/marka";
const MARKER: &str = "Installed by Marka";
const INSTALL_LABEL: &str = "Install 'marka' Command…";
const UNINSTALL_LABEL: &str = "Uninstall 'marka' Command…";

fn script(bundle_id: &str) -> String {
    format!(
        "#!/bin/sh\n# {MARKER} (Marka → Install 'marka' Command). Opens files in Marka.\nexec open -b {bundle_id} \"$@\"\n"
    )
}

enum State {
    Missing,
    Ours,
    /// Something else already lives at /usr/local/bin/marka: never touch it.
    Foreign,
}

fn state() -> State {
    let path = Path::new(TARGET);
    if !path.exists() && path.symlink_metadata().is_err() {
        return State::Missing;
    }
    match std::fs::read_to_string(path) {
        Ok(content) if content.contains(MARKER) => State::Ours,
        _ => State::Foreign,
    }
}

fn label() -> &'static str {
    match state() {
        State::Ours => UNINSTALL_LABEL,
        _ => INSTALL_LABEL,
    }
}

/// The default macOS menu, with our item added after "About Marka" in the app menu.
pub fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let menu = Menu::default(app)?;
    let item = MenuItem::with_id(app, MENU_ID, label(), true, None::<&str>)?;
    if let Some(MenuItemKind::Submenu(app_menu)) = menu.items()?.into_iter().next() {
        app_menu.insert(&item, 1)?;
    }
    Ok(menu)
}

/// Runs a shell command as administrator, with the standard macOS password prompt.
/// `Ok(false)` means the user cancelled the prompt.
fn run_as_admin(shell: &str, prompt: &str) -> Result<bool, String> {
    let escape = |s: &str| s.replace('\\', "\\\\").replace('"', "\\\"");
    let apple_script = format!(
        "do shell script \"{}\" with prompt \"{}\" with administrator privileges",
        escape(shell),
        escape(prompt)
    );
    let output = Command::new("osascript")
        .arg("-e")
        .arg(apple_script)
        .output()
        .map_err(|e| e.to_string())?;
    if output.status.success() {
        return Ok(true);
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    if stderr.contains("-128") {
        return Ok(false); // "User canceled."
    }
    Err(stderr.trim().to_string())
}

fn install(bundle_id: &str) -> Result<bool, String> {
    let content = script(bundle_id);

    // Without a password where /usr/local/bin is writable (e.g. Homebrew on Intel Macs).
    let direct = std::fs::create_dir_all("/usr/local/bin")
        .and_then(|_| std::fs::write(TARGET, &content))
        .and_then(|_| {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(TARGET, std::fs::Permissions::from_mode(0o755))
        });
    match direct {
        Ok(()) => return Ok(true),
        Err(e) if e.kind() == ErrorKind::PermissionDenied => {}
        Err(e) => return Err(e.to_string()),
    }

    let temp = std::env::temp_dir().join("marka-cli-command");
    std::fs::write(&temp, &content).map_err(|e| e.to_string())?;
    let result = run_as_admin(
        &format!(
            "mkdir -p /usr/local/bin && cp '{}' {TARGET} && chmod 755 {TARGET}",
            temp.to_string_lossy().replace('\'', "'\\''")
        ),
        "Marka wants to install the 'marka' command in /usr/local/bin.",
    );
    let _ = std::fs::remove_file(&temp);
    result
}

fn uninstall() -> Result<bool, String> {
    match std::fs::remove_file(TARGET) {
        Ok(()) => Ok(true),
        Err(e) if e.kind() == ErrorKind::PermissionDenied => run_as_admin(
            &format!("rm -f {TARGET}"),
            "Marka wants to remove the 'marka' command from /usr/local/bin.",
        ),
        Err(e) => Err(e.to_string()),
    }
}

fn message(app: &AppHandle, kind: MessageDialogKind, title: &str, text: String) {
    app.dialog().message(text).title(title).kind(kind).show(|_| {});
}

/// Handles a click on the menu item. Runs off the main thread: the password prompt blocks.
pub fn on_click(app: &AppHandle) {
    let app = app.clone();
    std::thread::spawn(move || {
        let bundle_id = app.config().identifier.clone();
        let (result, done_title, done_text) = match state() {
            State::Foreign => {
                message(
                    &app,
                    MessageDialogKind::Warning,
                    "Install 'marka' Command",
                    format!("{TARGET} already exists and wasn't installed by Marka, so it was left untouched."),
                );
                return;
            }
            State::Missing => (
                install(&bundle_id),
                "'marka' Command Installed",
                "You can now open Markdown files from a terminal:\n\nmarka README.md".to_string(),
            ),
            State::Ours => (
                uninstall(),
                "'marka' Command Removed",
                format!("{TARGET} has been removed."),
            ),
        };

        match result {
            Ok(true) => message(&app, MessageDialogKind::Info, done_title, done_text),
            Ok(false) => {} // password prompt cancelled
            Err(e) => message(&app, MessageDialogKind::Error, "'marka' Command", e),
        }

        // Keep the menu label in step with what's installed.
        if let Some(menu) = app.menu() {
            if let Some(MenuItemKind::MenuItem(item)) = menu.get(MENU_ID) {
                let _ = item.set_text(label());
            }
        }
    });
}
