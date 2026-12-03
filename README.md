<p align="center">
  <img src="src-tauri/icons/icon.png" width="112" alt="">
</p>

<h1 align="center">Marka</h1>

<p align="center">
  <b>A clean, fast Markdown viewer and editor.</b><br>
  On macOS, Linux and Windows. Free and open source.
</p>

<p align="center">
  <a href="https://marka.webcms.lu">Website</a> ·
  <a href="https://github.com/webcmslu/marka/releases/latest">Download</a> ·
  <a href="CHANGELOG.md">What's new</a> ·
  <a href="https://github.com/webcmslu/marka/issues">Report a bug</a>
</p>

Marka opens a Markdown file and shows it the way GitHub would: clean
typography, highlighted code, a table of contents that follows you as you
scroll. When you want to change something, the editor opens next to the
preview and updates it as you type. Your files stay plain `.md` files on your
disk: no library, no account, no lock-in.

It is free software (GPL-3.0), made in Luxembourg by
[WebCMS](https://webcms.lu).

## What it does

- **Read** Markdown the way GitHub renders it, with syntax-highlighted code
  blocks and a copy button on each one.
- **Edit** in a split pane, source on the left and live preview on the right,
  and save with `⌘S`.
- **Navigate**: a file browser with recent files, a table of contents built
  from your headings, and links between Markdown files that open in Marka.
- **Search** inside the document (`⌘F`), with every match highlighted.
- **Print or save as PDF** (`⌘P`), always in a light, paper-friendly layout,
  named after your file.
- **Themes**: GitHub Light, GitHub Dark, Monokai, Dracula, Nord and
  Solarized, plus an adjustable reading size.
- **Open files your way**: double-click in Finder or your file manager, drop
  a file on the window, or type `marka README.md` in a terminal.
- **Prose-friendly**: ` ```text ` and ` ```email ` blocks wrap their lines
  instead of scrolling, for drafts and letters.

## Get it

| Platform | Download | |
|---|---|---|
| **macOS** 11+ | `.dmg` for Apple Silicon and Intel | [Download](https://github.com/webcmslu/marka/releases/latest) |
| **Windows** 10+ | `.exe` installer or `.msi` | [Download](https://github.com/webcmslu/marka/releases/latest) |
| **Linux** | `.deb`, `.rpm` or `.AppImage` (Ubuntu 22.04+, Fedora…) | [Download](https://github.com/webcmslu/marka/releases/latest) |

Marka tells you when a new version is out (in the ⓘ About window).

### Open files from a terminal

- **Linux**: the `.deb` and `.rpm` packages install the `marka` command:
  `marka README.md`.
- **macOS**: choose **Marka → Install 'marka' Command…** once, or add
  `alias marka='open -a Marka'` to your `~/.zshrc`.

If Marka is already open, the file opens in the existing window.

## Privacy

Marka has no account, no cloud and no analytics. It reads and writes only
the files you open. The one outside request is a check for new versions
on GitHub.

## Keyboard shortcuts

| macOS | Windows, Linux | Action |
|---|---|---|
| `⌘N` | `Ctrl+N` | New file |
| `⌘S` | `Ctrl+S` | Save (in the editor) |
| `⌘F` | `Ctrl+F` | Search in the document; `Enter` / `Shift+Enter` for next / previous |
| `⌘P` | `Ctrl+P` | Print or save as PDF |

## Build it

```sh
npm install
npm run tauri dev               # run the app
npm run tauri build             # installers in src-tauri/target/release/bundle/
cd src-tauri && cargo test
```

You need Node 20+, Rust (stable) and the
[Tauri prerequisites](https://tauri.app/start/prerequisites/).

Marka is built with [Tauri 2](https://tauri.app), React and TypeScript.
Markdown is rendered by [marked](https://marked.js.org), code by
[highlight.js](https://highlightjs.org) and styled with
[github-markdown-css](https://github.com/sindresorhus/github-markdown-css).

More:
- [docs/development.md](docs/development.md): where things are in the code,
  and how a release is made
- [docs/apple-certificate.md](docs/apple-certificate.md): signing the macOS app

Bug reports and pull requests are welcome. Please mention your OS and
Marka's version (in the ⓘ About window).

## Licence

GPL-3.0 (see [LICENSE](LICENSE)). © WebCMS Sàrl.
