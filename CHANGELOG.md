# Changelog

All notable changes to Marka are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [1.1.19] — 2026-12-04

### Added
- **In-app updates.** When a new version is out, the About dialog offers **Install & restart**: Marka downloads the signed update, replaces itself and relaunches, with no DMG or installer to run by hand. This works on macOS, Windows and Linux (AppImage, and deb/rpm, which ask for the admin password). Versions up to 1.1.18 have to be updated by hand one last time.

---

## [1.1.18] — 2026-12-03

### Added
- Windows: **Export to PDF** button next to Print. It writes the PDF directly through WebView2, without the print dialog or a printer driver, and suggests the Markdown file's name. For machines where "Microsoft Print to PDF" fails, e.g. with Edge removed ([#1](https://github.com/webcmslu/marka/issues/1)).

---

## [1.1.17] — 2026-12-03

### Fixed
- Windows and Linux: keyboard shortcuts use `Ctrl` (`Ctrl+S`, `Ctrl+F`, `Ctrl+P`, `Ctrl+N`). They only reacted to the Windows/Super key.

### Changed
- README rewritten; development and release notes moved to `docs/development.md`.

---

## [1.1.16] — 2026-12-03

### Added
- Code blocks: a copy button in the top-right corner, shown on hover, copies the block's text.
- macOS: Marka → Install 'marka' Command… adds a `marka` command to `/usr/local/bin`, so `marka README.md` opens a file from a terminal (as it already does on Linux). The same menu item uninstalls it.

---

## [1.1.15] — 2026-11-02

### Fixed
- Print: "Save as PDF" now suggests the Markdown file's name (`notes.md` → `notes.pdf`) instead of `Marka.pdf` (#1).
- Windows: the window title shows only the file name instead of the full path.

---

## [1.1.14] — 2026-10-30

### Changed
- Print: printed pages carry Marka's own header and footer (file name and "Marka" at the top, marka.webcms.lu and page numbers at the bottom) instead of the browser's default "Tauri + React + Typescript" title and `tauri.localhost` address. The page title is now "Marka".
- Release workflow: GitHub Actions updated to `actions/checkout@v7`, `actions/setup-node@v7` and `actions/github-script@v9` (Node.js 20 is deprecated on GitHub runners), and the app is built with Node.js 24.

---

## [1.1.13] — 2026-10-30

### Changed
- Update link: when a newer version is available, "Download ↗" in the About box now downloads the installer for this build directly (Apple Silicon or Intel `.dmg`, Windows setup `.exe`, and on Linux the AppImage, `.deb` or `.rpm` depending on how Marka is installed) instead of opening the GitHub release page. If no installer matches, it opens the download section of [marka.webcms.lu](https://marka.webcms.lu/#download).

### Fixed
- Print (Windows, Linux): in 1.1.12 the print preview showed inside a separate "Print" window, and clicking Print sent nothing to the printer, likely because that window was closed before the job had gone out ([#1](https://github.com/webcmslu/marka/issues/1)). The separate Print window is gone: Marka now prints its own window, using print-only styles that show just the document, always in light colours whatever the app theme.

---

## [1.1.12] — 2026-10-27

### Fixed
- Print (Windows, Linux): after the print dialog was closed (printed or cancelled), an empty "Print" window stayed open ([#1](https://github.com/webcmslu/marka/issues/1)). The print page closed itself with JavaScript's `window.close()`, which does not close a Tauri window; it now signals the app, which closes the window.

---

## [1.1.11] — 2026-10-27

### Fixed
- Blank window (Linux, NVIDIA): on machines using NVIDIA's proprietary driver, the window stayed empty grey, so opened files looked like they hadn't opened. WebKitGTK's DMA-BUF renderer fails to create its buffers there; Marka now disables it (`WEBKIT_DISABLE_DMABUF_RENDERER=1`) when an NVIDIA driver is loaded, unless the variable is already set.

---

## [1.1.10] — 2026-10-26

### Fixed
- Print (Windows): since 1.1.8 the Print button opened a blank "Print" window that never showed the print dialog and then stopped responding, so the process had to be killed ([#1](https://github.com/webcmslu/marka/issues/1)). The print window was created from a synchronous Tauri command, which deadlocks with WebView2 on Windows; the command is now `async`.
- Opening files (Linux): Markdown files opened from the file manager were ignored, and Marka restored the last document instead. Launch arguments are now read on startup, the `.desktop` entry passes the file (`%F`) and declares `text/markdown`, and opening a file while Marka is already running sends it to the existing window and brings it to the front ([#2](https://github.com/webcmslu/marka/pull/2), thanks @fkdarven).

---

## [1.1.9] — 2026-07-02

### Fixed
- Print (macOS): 1.1.8 opened a window with the document but showed no print dialog, because macOS's WebView (WKWebView) does not implement JavaScript `window.print()`. On macOS, printing now opens the document in the default handler (a browser) again, which prints correctly. Windows and Linux keep the in-app WebView-window print introduced in 1.1.8.

---

## [1.1.8] — 2026-07-02

### Fixed
- Print: the button did nothing (and briefly flashed a console window) on Windows when `.html` was not associated with a script-capable browser. Printing no longer shells out to the OS default handler; the print document now renders in an app-owned WebView window that reliably runs `window.print()` and auto-closes afterwards. This also removes the transient `cmd` console flash.

---

## [1.1.7] — 2026-04-30

### Added
- Text-mode fenced code blocks: using ` ```text `, ` ```email `, ` ```plain `, ` ```txt `, or ` ```letter ` wraps the content across lines instead of scrolling horizontally. Standard code fences (` ```js `, ` ```php `, etc.) keep their default non-wrapping behaviour. This applies both on screen and when printing.
- Markdown formatting toolbar in edit mode: 14 buttons grouped into Headings (H1–H3), Inline (Bold, Italic, Strikethrough, Inline code), Block (Blockquote, Bullet list, Numbered list), and Insert (Link, Image, Code block, Horizontal rule). Wraps selected text or inserts a placeholder when nothing is selected.

### Fixed
- Print: left and right margins were excessive; page margins are now controlled via `@page` and the body max-width is removed when printing.
- Print: content inside text-mode code blocks (` ```text `, ` ```email `, etc.) was being cut off; the print template now applies `pre-wrap` and `overflow: visible` for those blocks.
- Print: code block backgrounds were invisible by default; added `print-color-adjust: exact` so the light grey background renders correctly.

---

## [1.1.6] — 2026-04-01

### Added
- Replaced emoji toolbar icons (☰ 🔍 🖨 ⓘ) with crisp SVG icons from Lucide React.

### Fixed
- Contents sidebar now scrolls correctly when a document has many headings.
- Toolbar icon buttons are now vertically centred.
- Theme dropdown now matches the height of the adjacent toolbar buttons.

---

## [1.1.5] — 2026-03-23

### Added
- Update checker: on startup Marka fetches the latest GitHub release and shows a green badge on the About button plus a download banner inside the modal when a newer version is available.

---

## [1.1.4] — 2026-03-23

### Added
- Scroll sync is now bidirectional: the pane the mouse is over drives the other. Moving the cursor into the preview syncs the editor to it, and vice versa.

### Fixed
- Scroll position no longer jumps to the top after the debounced preview re-render.

---

## [1.1.3] — 2026-03-23

### Added
- Resizable sidebar: drag the right edge to adjust width (160–480 px, persisted across sessions).
- Collapsible Recent files section in the Files tab (state persisted across sessions).

---

## [1.1.2] — 2026-03-23

### Added
- Synchronized scrolling between the editor and preview panes in edition mode.

---

## [1.1.1]

### Fixed
- Minor bug fixes and stability improvements.

---

## [1.1.0]

### Added
- Edition mode: live split-pane editor with debounced preview.
- Keyboard shortcut support (⌘S save, ⌘N new, ⌘F search, ⌘P print).
- Tab key inserts two spaces in the editor textarea.

---

## [1.0.0]

### Added
- Initial release.
- Markdown viewer with GitHub-flavoured rendering and syntax highlighting.
- File browser with directory navigation and recent files.
- Table of contents with scroll tracking.
- Full in-document text search with highlighted matches.
- Six themes: GitHub Light, GitHub Dark, Dracula, Nord, Solarized, Monokai.
- Font size controls.
- Print support.
- About modal.
- Drag-and-drop to open files.
- macOS, Linux and Windows builds via Tauri.
