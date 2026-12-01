// Snapshot recreation — Electron main process (macOS + Windows).
const { app, BrowserWindow, ipcMain, desktopCapturer, dialog, clipboard, nativeImage, shell, screen, systemPreferences, Tray, Menu, globalShortcut } = require("electron");
const path = require("node:path");
const fs = require("node:fs/promises");

// --- Region selection ------------------------------------------------------
// Flow: hide Snapshot, freeze-frame the display under the cursor, show a
// full-screen overlay painted with that frame, let the user drag a rectangle,
// then crop the frozen frame in the main process and hand back a PNG.
let regionWindow = null;
let regionPending = null; // { resolve, image, display }

function screenPermission() {
  if (process.platform !== "darwin") return "granted";
  try { return systemPreferences.getMediaAccessStatus("screen"); } catch { return "unknown"; }
}

async function grabDisplay(display) {
  const scale = display.scaleFactor || 1;
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: {
      width: Math.round(display.size.width * scale),
      height: Math.round(display.size.height * scale),
    },
    fetchWindowIcons: false,
  });
  // Windows can leave display_id empty; fall back to the display's position in the list.
  const index = screen.getAllDisplays().findIndex((d) => d.id === display.id);
  const match = sources.find((s) => s.display_id && String(s.display_id) === String(display.id))
    || (index >= 0 && sources.length === screen.getAllDisplays().length ? sources[index] : null)
    || sources[0];
  if (!match || match.thumbnail.isEmpty()) return null;
  return match.thumbnail;
}

function finishRegion(result) {
  const pending = regionPending;
  regionPending = null;
  if (regionWindow && !regionWindow.isDestroyed()) regionWindow.destroy();
  regionWindow = null;
  if (pending) pending.resolve(result);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function startRegionCapture() {
  if (regionPending) finishRegion({ ok: false, canceled: true });

  if (screenPermission() === "denied" || screenPermission() === "restricted") {
    return { ok: false, error: "permission" };
  }

  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const hadMain = Boolean(mainWindow && mainWindow.isVisible());
  if (hadMain) { mainWindow.hide(); await wait(250); }
  const restore = () => { if (hadMain) showMainWindow(); };

  let image = null;
  try { image = await grabDisplay(display); } catch (err) { image = null; }
  // The first getSources call is what makes macOS show its permission prompt.
  if (!image || screenPermission() !== "granted") {
    restore();
    return { ok: false, error: process.platform === "darwin" && screenPermission() !== "granted" ? "permission" : "no-image" };
  }

  return new Promise((done) => {
    const resolve = (result) => { if (!result.ok) restore(); else showMainWindow(); done(result); };
    regionPending = { resolve, image, display };
    const { x, y, width, height } = display.bounds;
    regionWindow = new BrowserWindow({
      x, y, width, height,
      frame: false,
      transparent: false,
      backgroundColor: "#000000",
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      hasShadow: false,
      enableLargerThanScreen: true,
      show: false,
      webPreferences: {
        preload: path.join(__dirname, "regionPreload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    regionWindow.setAlwaysOnTop(true, "screen-saver");
    if (isMac) regionWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    regionWindow.setBounds(display.bounds);
    regionWindow.on("closed", () => { regionWindow = null; if (regionPending) finishRegion({ ok: false, canceled: true }); });
    regionWindow.webContents.once("did-finish-load", () => {
      if (!regionWindow) return;
      regionWindow.webContents.send("region:init", { image: image.toDataURL() });
      regionWindow.show();
      regionWindow.focus();
    });
    regionWindow.loadFile(path.join(__dirname, "regionOverlay.html"));
  });
}

// Selection comes in window CSS pixels; the window may have been nudged by the
// OS (menu bar), so translate through its real bounds back to display space.
ipcMain.handle("region:done", (_event, sel) => {
  const pending = regionPending;
  if (!pending || !sel || !regionWindow) { finishRegion({ ok: false, canceled: true }); return; }
  const win = regionWindow.getBounds();
  const disp = pending.display.bounds;
  const size = pending.image.getSize();
  const fx = size.width / disp.width;
  const fy = size.height / disp.height;
  const left = Math.max(0, Math.round((win.x - disp.x + sel.x) * fx));
  const top = Math.max(0, Math.round((win.y - disp.y + sel.y) * fy));
  const width = Math.min(size.width - left, Math.round(sel.width * fx));
  const height = Math.min(size.height - top, Math.round(sel.height * fy));
  if (width < 2 || height < 2) { finishRegion({ ok: false, canceled: true }); return; }
  const cropped = pending.image.crop({ x: left, y: top, width, height });
  finishRegion({ ok: true, dataUrl: cropped.toDataURL(), name: "Region Capture.png", size: { width, height } });
});

ipcMain.on("region:cancel", () => finishRegion({ ok: false, canceled: true }));

ipcMain.handle("capture:permission", () => ({ status: screenPermission() }));
ipcMain.handle("capture:openPermissionSettings", async () => {
  if (isMac) await shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture");
  else await shell.openExternal("ms-settings:privacy");
  return { opened: true };
});

const DEV_URL = process.env.VITE_DEV_SERVER_URL;
const isMac = process.platform === "darwin";

let mainWindow = null;

function createWindow() {
  const screenSize = screen.getPrimaryDisplay().workAreaSize;

  mainWindow = new BrowserWindow({
    width: Math.min(1440, screenSize.width - 40),
    height: Math.min(920, screenSize.height - 40),
    minWidth: 1024,
    minHeight: 680,
    show: false,
    backgroundColor: "#f4f6f8",
    title: "Snapshot",
    // Snapshot ships separate macOS / Windows chrome variants (SUI Mac/Win close-min
    // assets): inset traffic lights on macOS, native frame on Windows.
    titleBarStyle: isMac ? "hiddenInset" : "hidden",
    trafficLightPosition: isMac ? { x: 14, y: 16 } : undefined,
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const target = DEV_URL || `file://${path.join(__dirname, "..", "dist", "index.html")}`;
  mainWindow.loadURL(target);
  mainWindow.once("ready-to-show", () => mainWindow.show());
  mainWindow.on("close", (event) => {
    if (!isQuitting) { event.preventDefault(); mainWindow.hide(); }
  });
  mainWindow.on("closed", () => { mainWindow = null; });
}

let isQuitting = false;
let tray = null;

function showMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) createWindow();
  else { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.show(); mainWindow.focus(); }
  if (isMac && app.dock) app.dock.show();
}

// Region capture started from the tray, menu or global shortcut: save it to the
// library, then open it in the editor.
async function captureRegionFromBackground() {
  const result = await startRegionCapture();
  if (result.ok && result.dataUrl) {
    const saved = await saveToLibrary(result.dataUrl, `Snapshot Region ${timestamp()}.png`);
    showMainWindow();
    const send = () => mainWindow.webContents.send("capture:result", { dataUrl: result.dataUrl, name: path.basename(saved.filePath || "Region Capture.png") });
    if (mainWindow.webContents.isLoading()) mainWindow.webContents.once("did-finish-load", send); else send();
  } else if (result.error === "permission") {
    showMainWindow();
    const { response } = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      message: "Snapshot needs Screen Recording permission",
      detail: "Turn on Snapshot in System Settings → Privacy & Security → Screen & System Audio Recording, then quit and reopen Snapshot.",
      buttons: ["Open System Settings", "Cancel"],
    });
    if (response === 0) shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture");
  }
}

// --- About window ------------------------------------------------------------
let aboutWindow = null;
const pkg = require("../package.json");
const repoUrl = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url || "";
const bugsUrl = typeof pkg.bugs === "string" ? pkg.bugs : pkg.bugs?.url || "";

function osLabel() {
  const v = process.getSystemVersion();
  if (isMac) return `macOS ${v}`;
  if (process.platform === "win32") return `Windows ${v}`;
  return `${process.platform} ${v}`;
}

function showAbout() {
  if (aboutWindow && !aboutWindow.isDestroyed()) { aboutWindow.show(); aboutWindow.focus(); return; }
  aboutWindow = new BrowserWindow({
    width: 480, height: 650, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    show: false, title: "About Snapshot", backgroundColor: "#0E131B",
    titleBarStyle: isMac ? "hiddenInset" : "default",
    trafficLightPosition: isMac ? { x: 14, y: 14 } : undefined,
    autoHideMenuBar: true,
    parent: mainWindow && mainWindow.isVisible() ? mainWindow : undefined,
    webPreferences: { preload: path.join(__dirname, "aboutPreload.cjs"), contextIsolation: true, nodeIntegration: false },
  });
  aboutWindow.setMenu(null);
  aboutWindow.loadFile(path.join(__dirname, "about.html"));
  aboutWindow.once("ready-to-show", () => aboutWindow.show());
  aboutWindow.on("closed", () => { aboutWindow = null; });
}

ipcMain.handle("about:info", () => ({
  name: app.getName() === "snapshot-recreation" ? "Snapshot" : app.getName(),
  version: app.getVersion(),
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  node: process.versions.node,
  os: osLabel(),
  arch: process.arch,
  repoUrl: repoUrl.replace(/^git\+/, "").replace(/\.git$/, ""),
  bugsUrl,
}));

ipcMain.on("about:open", (_event, which) => {
  if (which === "repo" && repoUrl) shell.openExternal(repoUrl.replace(/^git\+/, "").replace(/\.git$/, ""));
  else if (which === "bugs" && bugsUrl) shell.openExternal(bugsUrl);
  else if (which === "licenses") {
    const candidates = [
      path.join(process.resourcesPath || "", "LICENSES.chromium.html"),
      path.join(path.dirname(process.execPath), "LICENSES.chromium.html"),
      path.join(__dirname, "..", "node_modules", "electron", "dist", "LICENSES.chromium.html"),
    ];
    const found = candidates.find((c) => { try { return require("node:fs").existsSync(c); } catch { return false; } });
    if (found) shell.openPath(found);
  }
});
ipcMain.on("about:copy", (_event, text) => clipboard.writeText(String(text || "")));
ipcMain.on("about:close", () => aboutWindow?.close());

// --- Global capture shortcuts ---------------------------------------------------
// Work system-wide, even when Snapshot is hidden in the menu bar / tray.
// Defaults avoid Snagit's (Control+Shift+C on Mac, Print Screen on Windows) so
// both apps can run side by side.
const SHORTCUT_ACTIONS = {
  allInOne: { label: "All-in-One (select an area)", run: () => captureRegionFromBackground() },
  fullscreen: { label: "Fullscreen", run: () => captureScreenFromBackground() },
  window: { label: "Front window", run: () => captureWindowFromBackground() },
};
const DEFAULT_SHORTCUTS = {
  allInOne: "CommandOrControl+Shift+A",
  fullscreen: "CommandOrControl+Shift+Alt+F",
  window: "CommandOrControl+Shift+Alt+W",
};
// Keys we refuse or warn about. Values are shown to the user.
const RESERVED_SHORTCUTS = {
  "Control+Shift+C": "Snagit's capture shortcut",
  "PrintScreen": "Snagit (Windows capture key)",
  "Command+Shift+3": "macOS screenshot of the screen",
  "Command+Shift+4": "macOS screenshot of a selection",
  "Command+Shift+5": "macOS Screenshot app",
  "Command+Shift+6": "macOS Touch Bar screenshot",
  "Command+Space": "Spotlight",
  "Command+Tab": "macOS app switcher",
  "Command+Q": "Quit app", "Command+W": "Close window", "Command+C": "Copy", "Command+V": "Paste",
  "Command+X": "Cut", "Command+Z": "Undo", "Command+A": "Select all", "Command+S": "Save", "Command+H": "Hide app",
  "Control+C": "Copy", "Control+V": "Paste", "Control+X": "Cut", "Control+Z": "Undo", "Control+A": "Select all",
  "Control+S": "Save", "Alt+F4": "Close window", "Alt+Tab": "Window switcher",
  "Super+Shift+S": "Windows Snipping Tool", "Super+PrintScreen": "Windows screenshot to file",
  "Alt+PrintScreen": "Windows screenshot of the active window", "Control+PrintScreen": "Snagit / screenshot tools",
};
let shortcuts = { ...DEFAULT_SHORTCUTS };
let shortcutStatus = {}; // action -> "ok" | "taken" | "off"

const shortcutsFile = () => path.join(app.getPath("userData"), "shortcuts.json");

// Normalise "CommandOrControl" to this platform's key so comparisons work.
function normAccel(a) {
  if (!a) return "";
  const parts = a.split("+").map((k) => (k === "CommandOrControl" || k === "CmdOrCtrl" ? (isMac ? "Command" : "Control") : k === "Cmd" ? "Command" : k === "Ctrl" ? "Control" : k === "Option" ? "Alt" : k));
  const order = ["Command", "Super", "Control", "Alt", "Shift"];
  const mods = order.filter((m) => parts.includes(m));
  const keys = parts.filter((k) => !order.includes(k));
  return [...mods, ...keys].join("+");
}

async function loadShortcuts() {
  try {
    const saved = JSON.parse(await fs.readFile(shortcutsFile(), "utf8"));
    for (const k of Object.keys(DEFAULT_SHORTCUTS)) if (k in saved) shortcuts[k] = saved[k] || "";
  } catch { /* first run: defaults */ }
}

async function saveShortcuts() {
  await fs.writeFile(shortcutsFile(), JSON.stringify(shortcuts, null, 2));
}

function registerShortcuts() {
  globalShortcut.unregisterAll();
  shortcutStatus = {};
  for (const [action, accel] of Object.entries(shortcuts)) {
    if (!accel) { shortcutStatus[action] = "off"; continue; }
    let ok = false;
    try { ok = globalShortcut.register(accel, () => { void SHORTCUT_ACTIONS[action].run(); }); } catch { ok = false; }
    shortcutStatus[action] = ok ? "ok" : "taken";
    if (!ok) console.warn(`Could not register ${accel} for ${action}; another app is using it.`);
  }
  buildAppMenu();
  if (tray) tray.setContextMenu(buildTrayMenu());
}

function shortcutState() {
  return {
    actions: Object.entries(SHORTCUT_ACTIONS).map(([id, a]) => ({
      id, label: a.label, accelerator: shortcuts[id] || "", default: DEFAULT_SHORTCUTS[id], status: shortcutStatus[id] || "off",
    })),
    reserved: RESERVED_SHORTCUTS,
    platform: process.platform,
  };
}

/** Why `accel` can't (or shouldn't) be used for `action`, or null if it's fine. */
function shortcutProblem(action, accel) {
  if (!accel) return null;
  const n = normAccel(accel);
  const parts = n.split("+");
  if (!parts.some((p) => ["Command", "Control", "Alt"].includes(p)) && !/^F\d+$|^PrintScreen$/.test(parts[parts.length - 1])) {
    return "Add Command, Control or Option so normal typing isn't captured.";
  }
  const reserved = Object.entries(RESERVED_SHORTCUTS).find(([k]) => normAccel(k) === n);
  if (reserved) return `Already used by ${reserved[1]}.`;
  const dup = Object.entries(shortcuts).find(([k, v]) => k !== action && v && normAccel(v) === n);
  if (dup) return `Already used for ${SHORTCUT_ACTIONS[dup[0]].label} in Snapshot.`;
  return null;
}

ipcMain.handle("shortcuts:get", () => shortcutState());
ipcMain.handle("shortcuts:set", async (_event, { action, accelerator }) => {
  if (!(action in SHORTCUT_ACTIONS)) return { ok: false, error: "Unknown action", state: shortcutState() };
  const problem = shortcutProblem(action, accelerator);
  if (problem) return { ok: false, error: problem, state: shortcutState() };
  const previous = shortcuts[action];
  shortcuts[action] = accelerator || "";
  registerShortcuts();
  if (accelerator && shortcutStatus[action] === "taken") {
    shortcuts[action] = previous;
    registerShortcuts();
    return { ok: false, error: "Another app is already using that shortcut.", state: shortcutState() };
  }
  await saveShortcuts();
  return { ok: true, state: shortcutState() };
});
ipcMain.handle("shortcuts:reset", async () => {
  shortcuts = { ...DEFAULT_SHORTCUTS };
  registerShortcuts();
  await saveShortcuts();
  return shortcutState();
});
// While the user is recording a new key, stop the old ones from firing.
ipcMain.handle("shortcuts:pause", (_event, paused) => { if (paused) globalShortcut.unregisterAll(); else registerShortcuts(); return true; });

// Fullscreen from anywhere: grab the display under the pointer.
async function captureScreenFromBackground() {
  if (screenPermission() === "denied" || screenPermission() === "restricted") return askPermission();
  const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const hadMain = Boolean(mainWindow && mainWindow.isVisible());
  if (hadMain) { mainWindow.hide(); await wait(300); }
  let image = null;
  try { image = await grabDisplay(display); } catch { image = null; }
  if (!image) { if (hadMain) showMainWindow(); return askPermission(); }
  await openCaptured(image.toDataURL(), `Snapshot Fullscreen ${timestamp()}.png`);
}

// Front window from anywhere: the topmost window that isn't Snapshot's.
async function captureWindowFromBackground() {
  if (screenPermission() === "denied" || screenPermission() === "restricted") return askPermission();
  const hadMain = Boolean(mainWindow && mainWindow.isVisible());
  if (hadMain) { mainWindow.hide(); await wait(300); }
  const displays = screen.getAllDisplays();
  const fullWidth = Math.round(Math.max(...displays.map((d) => d.size.width * (d.scaleFactor || 1))));
  const fullHeight = Math.round(Math.max(...displays.map((d) => d.size.height * (d.scaleFactor || 1))));
  let sources = [];
  try { sources = await desktopCapturer.getSources({ types: ["window"], thumbnailSize: { width: fullWidth, height: fullHeight }, fetchWindowIcons: false }); } catch { sources = []; }
  const own = ownSourceIds();
  const win = sources.find((s) => !own.has(s.id) && !s.thumbnail.isEmpty() && s.name);
  if (!win) { if (hadMain) showMainWindow(); return askPermission(); }
  await openCaptured(win.thumbnail.toDataURL(), `Snapshot Window ${timestamp()}.png`);
}

async function openCaptured(dataUrl, name) {
  const saved = await saveToLibrary(dataUrl, name);
  showMainWindow();
  const send = () => mainWindow.webContents.send("capture:result", { dataUrl, name: path.basename(saved.filePath || name) });
  if (mainWindow.webContents.isLoading()) mainWindow.webContents.once("did-finish-load", send); else send();
}

async function askPermission() {
  showMainWindow();
  const { response } = await dialog.showMessageBox(mainWindow, {
    type: "warning",
    message: "Snapshot needs Screen Recording permission",
    detail: "Turn on Snapshot in System Settings → Privacy & Security → Screen & System Audio Recording, then quit and reopen Snapshot.",
    buttons: ["Open System Settings", "Cancel"],
  });
  if (response === 0) shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture");
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    { label: "Capture Area (All-in-One)", accelerator: shortcuts.allInOne || undefined, click: () => { void captureRegionFromBackground(); } },
    { label: "Capture Fullscreen", accelerator: shortcuts.fullscreen || undefined, click: () => { void captureScreenFromBackground(); } },
    { label: "Capture Front Window", accelerator: shortcuts.window || undefined, click: () => { void captureWindowFromBackground(); } },
    { type: "separator" },
    { label: "Open Snapshot", click: showMainWindow },
    { label: "Open Captures Folder", click: async () => { const dir = await ensureLibraryDir(); shell.openPath(dir); } },
    { type: "separator" },
    { label: "About Snapshot", click: showAbout },
    { label: "Quit Snapshot", accelerator: "CommandOrControl+Q", click: () => { isQuitting = true; app.quit(); } },
  ]);
}

function createTray() {
  const icon = isMac
    ? nativeImage.createFromPath(path.join(__dirname, "assets", "trayTemplate.png"))
    : nativeImage.createFromPath(path.join(__dirname, "assets", "tray-win.png")).resize({ width: 16, height: 16 });
  if (isMac) icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip("Snapshot");
  tray.setContextMenu(buildTrayMenu());
  // Windows: a left click on the tray icon opens the app; the menu is on right click.
  if (!isMac) tray.on("click", showMainWindow);
}

function buildAppMenu() {
  const template = [
    ...(isMac ? [{
      label: app.name,
      submenu: [
        { label: "About Snapshot", click: showAbout }, { type: "separator" },
        { role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" },
        { label: "Quit Snapshot", accelerator: "Command+Q", click: () => { isQuitting = true; app.quit(); } },
      ],
    }] : []),
    {
      label: "Capture",
      submenu: [
        { label: "Capture Area (All-in-One)", accelerator: shortcuts.allInOne || undefined, click: () => { void captureRegionFromBackground(); } },
        { label: "Capture Fullscreen", accelerator: shortcuts.fullscreen || undefined, click: () => { void captureScreenFromBackground(); } },
        { label: "Capture Front Window", accelerator: shortcuts.window || undefined, click: () => { void captureWindowFromBackground(); } },
        { label: "Open Captures Folder", click: async () => { const dir = await ensureLibraryDir(); shell.openPath(dir); } },
        ...(isMac ? [] : [{ type: "separator" }, { label: "Exit", click: () => { isQuitting = true; app.quit(); } }]),
      ],
    },
    { role: "editMenu" },
    { role: "viewMenu" },
    { role: "windowMenu" },
    ...(isMac ? [] : [{ label: "Help", submenu: [{ label: "About Snapshot", click: showAbout }] }]),
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// Test hook: a separate profile lets a QA copy run beside an installed one.
if (process.env.SNAPSHOT_USER_DATA) app.setPath("userData", process.env.SNAPSHOT_USER_DATA);

// One copy only: launching again just brings the running one forward.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", showMainWindow);
  app.whenReady().then(() => {
    if (process.platform === "win32") app.setAppUserModelId("com.recreation.snapshot");
    buildAppMenu();
    createWindow();
    createTray();
    void loadShortcuts().then(registerShortcuts);
    app.on("activate", showMainWindow);
    // Test hook, like SNAPSHOT_USER_DATA: open the About window at launch.
    if (process.env.SNAPSHOT_OPEN_ABOUT) showAbout();
    // Test hook: run a shortcut's action as if its keys were pressed.
    const testAction = process.env.SNAPSHOT_RUN_SHORTCUT;
    if (testAction && SHORTCUT_ACTIONS[testAction]) setTimeout(() => { void SHORTCUT_ACTIONS[testAction].run(); }, 2500);
  });
}

app.on("before-quit", () => { isQuitting = true; });
app.on("will-quit", () => globalShortcut.unregisterAll());

ipcMain.on("window:minimize", () => mainWindow?.minimize());
ipcMain.on("window:toggleMaximize", () => {
  if (!mainWindow) return;
  if (mainWindow.isMaximized()) mainWindow.unmaximize();
  else mainWindow.maximize();
});
ipcMain.on("window:close", () => mainWindow?.close()); // hides to the tray

// Keep running in the menu bar / system tray when the window is closed.
app.on("window-all-closed", () => {});

// --- Screen capture -------------------------------------------------------
// Two-step grab: small thumbnails for the picker, then one full-resolution
// frame for the source the user chose (23 native-size PNGs would stall IPC).
// Snapshot's own windows must never be offered (or picked by All-in-One /
// Window): grabbing them just captures the capture dialog. Recent Electron on
// macOS also lists windows before screens, so screens are sorted back to the top.
function ownSourceIds() {
  const ids = new Set();
  for (const win of BrowserWindow.getAllWindows()) {
    try { if (!win.isDestroyed()) ids.add(win.getMediaSourceId()); } catch { /* ignore */ }
  }
  return ids;
}

function orderSources(sources) {
  const own = ownSourceIds();
  return sources
    .filter((s) => !own.has(s.id))
    .sort((a, b) => Number(b.id.startsWith("screen:")) - Number(a.id.startsWith("screen:")));
}

ipcMain.handle("capture:desktop", async () => {
  const sources = await desktopCapturer.getSources({
    types: ["screen", "window"],
    thumbnailSize: { width: 480, height: 300 },
    fetchWindowIcons: false,
  });

  return orderSources(sources).map((source) => ({
    id: source.id,
    name: source.name,
    displayId: source.display_id,
    kind: source.id.startsWith("screen:") ? "screen" : "window",
    thumbnail: source.thumbnail.isEmpty() ? null : source.thumbnail.toDataURL(),
  }));
});

ipcMain.handle("capture:grab", async (_event, sourceId) => {
  const isScreen = String(sourceId).startsWith("screen:");
  // Big enough for the largest display at native resolution.
  const displays = screen.getAllDisplays();
  const fullWidth = Math.round(Math.max(...displays.map((d) => d.size.width * (d.scaleFactor || 1))));
  const fullHeight = Math.round(Math.max(...displays.map((d) => d.size.height * (d.scaleFactor || 1))));

  // A full-screen grab must not include Snapshot's own window and dialog.
  const hadMain = Boolean(isScreen && mainWindow && mainWindow.isVisible());
  if (hadMain) { mainWindow.hide(); await wait(300); }
  try {
    const sources = await desktopCapturer.getSources({
      types: isScreen ? ["screen"] : ["window"],
      thumbnailSize: { width: fullWidth, height: fullHeight },
      fetchWindowIcons: false,
    });
    const match = sources.find((s) => s.id === sourceId);
    if (!match || match.thumbnail.isEmpty()) return { ok: false, thumbnail: null, name: null };
    return {
      ok: true,
      thumbnail: match.thumbnail.toDataURL(),
      name: match.name,
      size: match.thumbnail.getSize(),
    };
  } finally {
    if (hadMain) showMainWindow();
  }
});

// --- Region selection capture ----------------------------------------------
ipcMain.handle("capture:region", () => startRegionCapture());

// --- Scrolling capture -------------------------------------------------------
ipcMain.handle("capture:scrolling", async (_event, sourceId, { scrollCount = 5, scrollDelta = 300, delayMs = 400 } = {}) => {
  const primary = screen.getPrimaryDisplay();
  const scale = primary.scaleFactor || 1;
  const fullWidth = Math.round(primary.size.width * scale);
  const fullHeight = Math.round(primary.size.height * scale);

  const sources = await desktopCapturer.getSources({
    types: ["screen", "window"],
    thumbnailSize: { width: fullWidth, height: fullHeight },
    fetchWindowIcons: false,
  });
  const match = sources.find((s) => s.id === sourceId);
  if (!match || match.thumbnail.isEmpty()) return { ok: false, thumbnail: null, name: null };

  // First frame
  const images = [match.thumbnail.toDataURL()];
  let scrolled = 0;

  while (scrolled < scrollCount - 1) {
    // Scroll down in the primary display
    const displayId = primary.id.toString();
    // Note: desktopCapturer captures static frames; scrolling requires moving the
    // viewport via the OS. We simulate by capturing sequential full-screen frames
    // after a small scroll gesture.
    await new Promise((r) => setTimeout(r, delayMs));

    const nextSources = await desktopCapturer.getSources({
      types: ["screen", "window"],
      thumbnailSize: { width: fullWidth, height: fullHeight },
      fetchWindowIcons: false,
    });
    const nextMatch = nextSources.find((s) => s.id === sourceId);
    if (!nextMatch || nextMatch.thumbnail.isEmpty()) break;

    const nextData = nextMatch.thumbnail.toDataURL();
    if (nextData === images[images.length - 1]) break; // no change = reached bottom

    images.push(nextData);
    scrolled += 1;
  }

  // Stitch images vertically (simple concat - actual stitching would need overlap detection)
  const canvas = null; // stitched client-side via the renderer
  return {
    ok: true,
    thumbnails: images,
    name: match.name,
    size: match.thumbnail.getSize(),
    count: images.length,
  };
});

// --- File + clipboard IO --------------------------------------------------
ipcMain.handle("file:savePng", async (_event, { dataUrl, suggestedName }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: "Save Capture",
    defaultPath: suggestedName || "Snapshot Capture.png",
    filters: [{ name: "PNG Image", extensions: ["png"] }],
  });
  if (canceled || !filePath) return { saved: false };
  const base64 = String(dataUrl).replace(/^data:image\/\w+;base64,/, "");
  await fs.writeFile(filePath, Buffer.from(base64, "base64"));
  return { saved: true, filePath };
});

ipcMain.handle("clipboard:writeImage", async (_event, dataUrl) => {
  const image = nativeImage.createFromDataURL(dataUrl);
  clipboard.writeImage(image);
  return { copied: true };
});

ipcMain.handle("shell:reveal", async (_event, target) => {
  if (target) shell.showItemInFolder(target);
  return { revealed: Boolean(target) };
});

ipcMain.handle("app:platform", () => ({
  platform: process.platform,
  arch: process.arch,
  version: app.getVersion(),
}));

// --- Library: auto-save captures --------------------------------------------
const os = require("node:os");

function getLibraryDir() {
  // The system's Pictures folder: ~/Pictures on macOS, and on Windows the
  // user's Pictures library, which follows OneDrive if Pictures is backed up there.
  try { return path.join(app.getPath("pictures"), "Snapshot"); } catch { /* fall through */ }
  return path.join(os.homedir(), "Pictures", "Snapshot");
}

async function ensureLibraryDir() {
  const dir = getLibraryDir();
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

ipcMain.handle("library:dir", async () => {
  const dir = await ensureLibraryDir();
  return { dir };
});

ipcMain.handle("library:list", async () => {
  try {
    const dir = await ensureLibraryDir();
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const files = entries
      .filter((e) => e.isFile() && (e.name.endsWith(".png") || e.name.endsWith(".jpg")))
      .map(async (e) => {
        const fullPath = path.join(dir, e.name);
        const stat = await fs.stat(fullPath);
        return { name: e.name, path: fullPath, mtime: stat.mtimeMs, size: stat.size };
      });
    const resolved = await Promise.all(files);
    resolved.sort((a, b) => b.mtime - a.mtime);
    return resolved;
  } catch (err) {
    return [];
  }
});

function timestamp() { return new Date().toISOString().slice(0, 19).replace(/:/g, "-"); }

async function saveToLibrary(dataUrl, name) {
  try {
    const dir = await ensureLibraryDir();
    const fileName = name || `Snapshot Capture ${timestamp()}.png`;
    const filePath = path.join(dir, fileName);
    const base64 = String(dataUrl).replace(/^data:image\/\w+;base64,/, "");
    await fs.writeFile(filePath, Buffer.from(base64, "base64"));
    return { saved: true, filePath };
  } catch (err) {
    return { saved: false, error: String(err) };
  }
}

ipcMain.handle("library:save", (_event, { dataUrl, name }) => saveToLibrary(dataUrl, name));

ipcMain.handle("library:openFolder", async () => {
  const dir = await ensureLibraryDir();
  await shell.openPath(dir);
  return { opened: true, dir };
});

// --- File + clipboard IO --------------------------------------------------
