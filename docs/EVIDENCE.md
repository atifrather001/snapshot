# Evidence ledger

Everything below was read from the installed **`/Applications/Snapshot.app`** (bundle id
`com.TechSmith.Snapshot`, `CFBundleShortVersionString` **2027.0.0**) with REA, plus plain file
inspection. Each row states what was *observed*, what was *inferred*, and what stayed *unknown*.
Nothing here is a pixel comparison: the real app could not be rendered in this environment.

| # | Claim | Evidence | Confidence |
| --- | --- | --- | --- |
| 1 | Target is a native AppKit app, not Electron | `open_binary` → Mach-O universal, arm64; `Contents/Frameworks/*.framework`, `.nib`, `.storyboardc`, `Assets.car`; no `app.asar` | observed |
| 2 | Target identity | `Contents/MacOS/Snapshot` SHA-256 `b2ef0c311b4ad041c073e681aa151e5e379d8af764fa2637ffdfd66e37c284f1`; `Info.plist` version 2027.0.0 | observed |
| 3 | Brand colour `#087ACC` | asset catalog record `snapshot_product_color`, components `[0.0314, 0.4784, 0.7961, 1]`, sRGB — Evidence `ev_745a044ccfdc622cd48ff265d363d0f9a43a001c8d99ec11e9e0fa4bba3015a1` | observed |
| 4 | Theme accents `#E80808 · #60C447 · #199CF4 · #FBDF1B` | `Resources/Starter.snagtheme` `ThemeColors` array (JSON) | observed |
| 5 | Quick Styles ramp used on the board | `BasicTheme2021.snagtheme` / `Starter.snagtheme` `QuickStyles[].ForegroundColor`, 247 style entries in Starter | observed |
| 6 | Tool vocabulary | `strings` on `Contents/MacOS/Snapshot`: Arrow, Blur, Callout, Crop, Cut Out, Eraser, Fill, Grab Text, Highlight, Line, Magnify, Resize, Shadow, Shape, Simplify, Spotlight, Stamp, Step, Text | observed |
| 7 | Menu vocabulary (`Library`, `Copy All`, `Save As`, `Share`, `Capture Info`, `Canvas Snapping`, …) | `Resources/Base.lproj/EditorMainMenu.nib` decoded strings | observed |
| 8 | Editor window composition | Interface Builder graph, 845 objects over 8 archives (`EditorWindow.nib`, `EditorWindowViewController.nib`, …); 191 further archives omitted by the decode budget — Evidence `ev_5716e11ab05ac5515e28063d11506748945c47a39aafc180393106a8a15da4eb` (summary `ev_79fec41104b7809b8f624949d33a46885e10e2c3f814a9ce56c256c164e2b19b`) | observed / partial |
| 9 | macOS vs Windows chrome split | `Resources/SUI/` ships parallel `Mac`/`Win` art: `13-SUI_MacCursor`, `14-SUI_WinCursor`, `15-SUI_MacCloseMin`, `16-SUI_WinCloseMin` | observed |
| 10 | Font families | `Resources/Fonts/`: Montserrat, Barlow Condensed, Noto Sans, Noto Serif, Caveat, Cormorant Infant (OFL families) | observed |
| 11 | Capture modes / profiles in the helper | `SnapshotHelper.app` nibs: `CaptureModeAllInOneViewController`, `CaptureModeImageViewController`, `CaptureModeVideoViewController`, `CaptureOtherMenu` (region/window/fullscreen/menu/webcam), `CaptureProfilesViewController` | observed |
| 12 | The app has no 3D or earbuds content | no matching assets in either `Assets.car` (2819 records) or the resource tree; `makeSampleCapture`-style art is ours | observed absence (bounded) |
| 13 | Exact widget frames, colours per control, and font-to-control mapping | not established — IB frames/constraints are not a rendered layout, and no runtime capture was possible | unknown |

## Why there is no screenshot comparison

Attempts to observe the running app in this session failed for environment reasons, not because
the app lacks UI:

* `screencapture` → `could not create image from display` (no screen-recording/display access);
* `CGWindowListCopyWindowInfo` returned only a helper window; the main app never got a window on
  the on-screen list;
* `snapshot` accessibility/UI tools therefore had no window to attach to.

So layout is reconstructed from Interface Builder metadata, asset names, strings and theme data,
then checked visually in a browser at 1440×900, 1280×800 and 1024×768 **for our own build**. Any
claim of pixel equality with Snapshot would be unsupported.

## Deliberate departures

* **3D hero.** Snapshot contains no 3D scene and no earbuds. Per the product owner's decision, the
  WebGL hero renders a 3D Snapshot-style capture window with annotation cards instead of earbuds.
* **Landing page.** Snapshot's Library is a utility window, not a marketing page. The scroll story
  was requested explicitly; it uses Snapshot's own colour and type language.
* **Assets.** No image, icon or font file from the bundle is copied. Icons are hand-drawn SVG;
  fonts come from `@fontsource` distributions of the same OFL families.
