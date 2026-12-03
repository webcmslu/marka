# Development

## Where things are

```
src/                      React frontend
├── App.tsx               Main window: rendering, editor, toolbar, print, shortcuts
├── EditorToolbar.tsx     Formatting buttons of the editor
├── FileBrowser.tsx       Files sidebar and recent files
├── Search.tsx            In-document search
├── Toc.tsx               Table of contents
└── themes.ts             Themes and their highlight.js styles
src-tauri/                Rust / Tauri backend
├── src/lib.rs            Tauri commands, file opening, printing
├── src/open_file.rs      Files passed on the command line
├── src/cli_command.rs    macOS: Marka → Install 'marka' Command…
├── tauri.conf.json       App configuration, bundles, file associations
└── capabilities/         Permissions
```

## Releasing

Releases are built by GitHub Actions (`.github/workflows/release.yml`) when a
`v*` tag is pushed. The workflow creates a draft release, builds the four
targets in parallel and attaches their installers, then **publishes the
release automatically** once every build has passed. Users then see the
update notice in the app. If a build fails, the release stays a draft until
the run is re-run.

| Runner | Target | Output |
|---|---|---|
| `macos-latest` | Apple Silicon | `.dmg` |
| `macos-latest` | Intel | `.dmg` |
| `ubuntu-22.04` | x86_64 | `.deb`, `.rpm`, `.AppImage` |
| `windows-latest` | x86_64 | `.exe`, `.msi` |

### Steps

1. **Bump the version** in the app (this repo):
   - `package.json` (then `npm install --package-lock-only`)
   - `src-tauri/Cargo.toml` (then `cargo check` to update `Cargo.lock`)
   - `src-tauri/tauri.conf.json`
2. **Add a section to `CHANGELOG.md`**: `## [x.y.z] — YYYY-MM-DD`.
3. **Commit, tag and push** on `main`:
   ```sh
   git commit -am "Release x.y.z"
   git tag vx.y.z
   git push origin main vx.y.z
   ```
4. **Once the release is published**, bump the landing page
   ([webcmslu/lu.webcms.marka](https://github.com/webcmslu/lu.webcms.marka)):
   `package.json` and `const VERSION` in `src/main.js`, which builds the
   download links. Doing it earlier makes those links fail until the release
   is out.

The project follows [Semantic Versioning](https://semver.org).
