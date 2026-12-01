# Snapshot (recreation)

A cross-platform (macOS + Windows) recreation of **TechSmith Snapshot 2027.0.0**, built from
static evidence taken out of the shipped `/Applications/Snapshot.app` bundle and rebuilt as a
fresh React + Electron project. It is not affiliated with TechSmith and ships none of the
original binary, images, or fonts.

![Library](docs/screens/home.png)

## What it does

* **All-in-One capture** – native screen/window picker on desktop (`desktopCapturer`), one-frame
  `getDisplayMedia` grab in the browser, or a generated sample capture so the editor is always testable.
* **Editor** – the real Snapshot tool set (Arrow, Line, Shape, Callout, Text, Step, Blur, Highlight,
  Spotlight, Magnify, Cut Out, Fill, Stamp, Eraser, Crop, Resize, Move) drawn as editable objects.
* **Properties panel** – Quick Styles, theme accents, stroke/fill, thickness, opacity, drop shadow,
  shape kind, blur strength, canvas font family/size, crop and canvas resizing.
* **Export** – copy to clipboard, save PNG, export a 50% web-size PNG. Everything is local.
* **Library landing page** – scroll-driven WebGL hero, capture-mode grid, Quick Styles board,
  recent captures, and a platform section that explains the mac/win chrome split.
* **Undo/redo**, keyboard shortcuts, fit-to-window zoom, pan/zoom, platform-correct window chrome.

## Run it

```bash
npm install
npm run dev        # local-only preview at http://127.0.0.1:5178
npm run build      # typecheck + production bundle
npm run preview    # production preview at http://127.0.0.1:4178
npm run desktop    # build + launch the Electron app
```

Package for both desktops (both can be built from a Mac; Windows installers are cross-built):

```bash
npm run dist:mac   # release/Snapshot-1.3.0-{arm64,x64}.dmg + .zip
npm run dist:win   # release/Snapshot-Setup-1.3.0-x64.exe (installer) + Snapshot-Portable-1.3.0-x64.exe
npm run dist:all   # both
```

* **Mac**: open the `arm64` DMG on Apple Silicon (`x64` on Intel) and drag Snapshot to Applications. The app is
  ad-hoc signed, not notarized, so the first launch needs right-click → Open (or System Settings → Privacy &
  Security → Open Anyway). The first capture asks for Screen Recording permission; after granting it, quit
  and reopen Snapshot. Each rebuild changes the ad-hoc signature, so macOS may ask again after reinstalling.
* **Windows**: run `Snapshot-Setup-1.3.0-x64.exe`. It is unsigned, so SmartScreen shows "Windows protected your
  PC" → More info → Run anyway. To build on a Windows PC instead: install Node 20+, copy the project
  (without `node_modules`/`release`), then `npm install` and `npm run dist:win`.
* For signed, warning-free installers, add an Apple Developer ID (+ notarization) and a Windows code-signing
  certificate per https://www.electron.build/code-signing.

## Running in the background

Snapshot puts an icon in the macOS menu bar (Windows: the system tray, by the clock) with Capture Region,
Open Snapshot, Open Captures Folder and Quit. Closing the window keeps it running there; quit from that
menu or with ⌘Q. `⌘⇧A` (Ctrl+Shift+A on Windows) captures a region from anywhere.

## Where captures are saved

Every capture is auto-saved as a PNG to `~/Pictures/Snapshot` on macOS and `%USERPROFILE%\Pictures\Snapshot`
on Windows (the Library screen lists this folder and can open it). "Save" in the editor writes an extra copy
wherever you choose.

## Shortcuts

| Action | Key |
| --- | --- |
| Tools | `V` move · `A` arrow · `L` line · `R` shape · `C` callout · `T` text · `N` step · `B` blur · `H` highlight · `S` spotlight · `M` magnify · `X` cut out · `F` fill · `P` stamp · `E` eraser · `K` crop · `I` resize |
| Undo / redo | `⌘Z` / `⇧⌘Z` (Ctrl on Windows) |
| Save / copy | `⌘S` / `⌘C` |
| Delete object | `Delete` |
| Deselect / cancel | `Esc` |
| Pan | hold `Space` while dragging |

## Architecture

```
electron/main.cjs        window, desktopCapturer, save/clipboard IPC, window controls
electron/preload.cjs     narrow contextBridge (capture, save, copy, chrome)
src/screens/Home.tsx     library landing page + scroll story
src/components/Hero3D.tsx  three.js hero (canvas-textured cards, scroll + pointer parallax)
src/components/WindowChrome.tsx  macOS traffic lights / Windows caption buttons
src/editor/state.ts      reducer, history, tool metadata
src/editor/CanvasStage.tsx  SVG object canvas, hit-testing, drag/resize, inline text
src/editor/render.ts     Canvas2D compositor used for PNG export
src/editor/Inspector.tsx contextual properties panel
src/theme/tokens.ts      colours and fonts taken from the app bundle
```

`?screen=editor`, `?screen=capture`, `?platform=win32` and `?scroll=<px>` are QA-only deep links.

## Verification

Run against the production bundle served on `127.0.0.1:4178` and the packaged Electron app:

| Check | Result |
| --- | --- |
| Typecheck + build (`tsc --noEmit`, `vite build`) | clean |
| Console errors, home + editor, 1440×900 / 1280×800 / 1024×768 | none |
| Draw arrow / shape / blur / text, move, resize, undo, redo | passes (`scripts/qa.mjs`) |
| Home → capture modal → sample → editor → copy → save → crop → back | passes (`scripts/e2e.mjs`) |
| Desktop: `desktopCapturer` picker | 22 live sources, window + screen kinds |
| Desktop: pick source → editor | real window grabbed at 1690×1080, fit zoom 60% |
| Desktop: native chrome | macOS inset traffic lights reserved, no duplicate fake controls |
| Desktop: WebGL hero | renders (no fallback) |

QA scripts need a Chrome started with
`--remote-debugging-port=9222 --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`
(the software GL flags only matter on headless machines), then:

```bash
node scripts/qa.mjs /tmp/out      # interactions + screenshots
node scripts/e2e.mjs /tmp/out     # full flow, BASE=http://127.0.0.1:4178/ for the prod build
node scripts/shots.mjs /tmp/out   # platform/viewport matrix
```

## Evidence and fidelity notes

See [docs/EVIDENCE.md](docs/EVIDENCE.md) for the REA evidence behind each visual decision,
including the unknowns. Short version:

* brand blue `#087ACC` and theme accents `#E80808 · #60C447 · #199CF4 · #FBDF1B` come from the
  shipped `Assets.car` and `Starter.snagtheme`;
* the tool and menu vocabulary comes from the app binary and `EditorMainMenu.nib`;
* macOS/Windows chrome split mirrors the bundled `SUI` Mac/Win window-control artwork;
* fonts are the same *families* the app bundles (Montserrat, Barlow Condensed, Noto Sans — all OFL),
  installed from `@fontsource`, not extracted from the app.

**Known gaps:** Snapshot's OCR ("Grab Text"), scrolling capture, video recording, sharing
destinations, cloud library and effects are represented in the UI but not implemented; capture
requires the OS screen-recording permission; screen capture of the original app was unavailable in
this environment (no display access), so layout was reconstructed from Interface Builder archives,
asset-catalogue names, strings and theme data rather than pixel comparison.
