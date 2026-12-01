# Snapshot

Screen capture and markup for macOS and Windows, by **NexaSecure Cloud and AI**.

![Snapshot](docs/screens/home.png)

## What it does

* **Capture**: select an area (All-in-One), the whole screen or a single window, from the app,
  the menu bar / tray icon, or a global shortcut that works from any app.
* **Mark up**: arrows, lines, shapes, callouts with text and an aimable pointer, text boxes,
  numbered steps, blur, highlight, spotlight, magnify, cut out, fill, a 54-stamp library,
  eraser, crop and resize. Every mark stays editable.
* **Selection tool**: select part of the capture to fill, delete, move, duplicate or copy it.
* **Export**: copy to the clipboard or save a PNG. Everything stays on your computer.
* **Library**: every capture is saved automatically and listed in the app.

## Download

Get the installers from [Releases](../../releases):

| File | For |
|---|---|
| `Snapshot-Setup-<version>-x64.exe` | Windows 10/11 installer |
| `Snapshot-Portable-<version>-x64.exe` | Windows, no install needed |
| `Snapshot-<version>-arm64.dmg` | Mac with Apple silicon |
| `Snapshot-<version>-x64.dmg` | Mac with an Intel chip |

* **Windows**: the installer isn't code-signed yet, so SmartScreen shows "Windows protected your PC".
  Click **More info**, then **Run anyway**.
* **Mac**: the app isn't notarized, so the first launch needs right-click → **Open**. The first capture
  asks for Screen Recording permission; turn it on, then quit and reopen Snapshot.

## Shortcuts

Capture shortcuts work from any app and can be changed in **Settings** (bottom of the sidebar).

| Capture | macOS | Windows |
|---|---|---|
| Select an area (All-in-One) | ⌘ ⇧ A | Ctrl+Shift+A |
| Fullscreen | ⌘ ⇧ ⌥ F | Ctrl+Shift+Alt+F |
| Front window | ⌘ ⇧ ⌥ W | Ctrl+Shift+Alt+W |

Snapshot won't let you pick keys that Snagit or the OS already use for screenshots (Print Screen,
Ctrl+Shift+C, Win+Shift+S, ⌘ ⇧ 3/4/5), so it can run alongside other capture tools.

In the editor: `V` move · `G` selection · `A` arrow · `L` line · `R` shape · `C` callout · `T` text ·
`N` step · `B` blur · `H` highlight · `S` spotlight · `M` magnify · `X` cut out · `F` fill · `P` stamp ·
`E` eraser · `K` crop · `I` resize · `⌘Z`/`⇧⌘Z` undo/redo (Ctrl on Windows) · `Esc` deselect.

## Where captures are saved

`Pictures/Snapshot`: `~/Pictures/Snapshot` on macOS, your Pictures folder on Windows (inside OneDrive
if Pictures is backed up there). **Save** in the editor writes an extra copy wherever you choose.

## Build from source

```bash
npm install
npm run desktop    # build and launch the app
npm run dist:mac   # release/Snapshot-<version>-{arm64,x64}.dmg + .zip
npm run dist:win   # release/Snapshot-Setup-<version>-x64.exe + Portable .exe
npm run dist:all   # both (Windows installers cross-build on a Mac)
```

Mac builds are signed with a local "Snapshot Local Signing" certificate when one is in the keychain
(`scripts/sign-local.cjs`), so macOS keeps the Screen Recording permission across updates. Without it
the build is ad-hoc signed.

## Project layout

```
electron/main.cjs          windows, capture, global shortcuts, tray, library, About
electron/preload.cjs       the narrow bridge between the app and the system
electron/about.html        About window
src/screens/               Home, Library, capture picker, Settings
src/editor/                editor state, canvas, export renderer, inspector, stamps
src/theme/tokens.ts        colours and fonts
scripts/sign-local.cjs     local code signing for macOS builds
```

## Credits

Fonts: Montserrat, Barlow Condensed and Noto Sans (SIL Open Font License, via `@fontsource`).
Built with Electron, React and three.js.

© 2026 NexaSecure Cloud and AI.
