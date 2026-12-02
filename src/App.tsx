import { useCallback, useEffect, useState } from "react";
import Home from "./screens/Home";
import Library from "./screens/Library";
import EditorScreen from "./editor/EditorScreen";
import CaptureModal from "./screens/CaptureModal";
import SettingsModal from "./screens/SettingsModal";
import { makeSampleCapture } from "./lib/sample";
import type { EditorDoc } from "./lib/types";

function detectPlatform(): string {
  const forced = new URLSearchParams(window.location.search).get("platform");
  if (forced === "win32" || forced === "darwin") return forced;
  if (window.snapshot?.platform) return window.snapshot.platform;
  const p = (navigator.userAgentData?.platform ?? navigator.platform ?? "").toLowerCase();
  return p.includes("win") ? "win32" : "darwin";
}

function imageSize(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve({ w: 1600, h: 1000 });
    img.src = src;
  });
}

type Screen = "home" | "library" | "editor";

export default function App() {
  const [platform] = useState(detectPlatform);
  const [screen, setScreen] = useState<Screen>("home");
  const [doc, setDoc] = useState<EditorDoc | null>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureMode, setCaptureMode] = useState("all-in-one");
  const [toast, setToast] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Bumped on every new document so the editor remounts with the new capture
  // instead of keeping the previous image when a capture starts from the editor.
  const [docSeq, setDocSeq] = useState(0);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((t) => (t === message ? null : t)), 2600);
  }, []);

  const openDoc = useCallback(async (dataUrl: string, name: string) => {
    const { w, h } = await imageSize(dataUrl);
    setDoc({ name, width: w, height: h, image: dataUrl, objects: [] });
    setDocSeq((n) => n + 1);
    setCaptureOpen(false);
    setScreen("editor");
  }, []);

  const loadSample = useCallback(async () => {
    const url = makeSampleCapture();
    setDoc({ name: "Snapshot Sample Capture.png", width: 1600, height: 1000, image: url, objects: [] });
    setDocSeq((n) => n + 1);
    setCaptureOpen(false);
    setScreen("editor");
  }, []);

  // Captures started from the tray, app menu or global shortcut arrive here.
  useEffect(() => window.snapshot?.onCaptureResult?.((r) => { void openDoc(r.dataUrl, r.name); }), [openDoc]);

  // Deep links for manual QA: ?screen=editor opens the sample, ?screen=capture
  // opens the capture picker. Harmless in the desktop build.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("screen");
    if (q === "editor") void loadSample();
    if (q === "capture") setCaptureOpen(true);
    if (q === "library") setScreen("library");
  }, [loadSample]);

  if (doc) {
    return (
      <>
        <EditorScreen
          key={docSeq}
          doc={doc}
          platform={platform}
          onExit={() => { setDoc(null); setScreen("library"); }}
          onNewCapture={() => { setCaptureMode("all-in-one"); setCaptureOpen(true); }}
          onToast={showToast}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        <CaptureModal
          open={captureOpen}
          mode={captureMode}
          onClose={() => setCaptureOpen(false)}
          onPicked={(url, name) => { void openDoc(url, name); }}
          onSample={() => { void loadSample(); }}
          onError={showToast}
        />
        {toast && <div className="toast">{toast}</div>}
      </>
    );
  }

  return (
    <>
      {screen === "library" ? (
        <Library
          platform={platform}
          onOpenCapture={openDoc}
          onNewCapture={() => { setCaptureMode("all-in-one"); setCaptureOpen(true); }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      ) : (
        <Home
          platform={platform}
          thumbnail={null}
          onCapture={(mode) => { setCaptureMode(mode); setCaptureOpen(true); }}
          onOpenLibrary={() => setScreen("library")}
          onOpenEditor={() => { void loadSample(); }}
          onSample={() => { void loadSample(); }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <CaptureModal
        open={captureOpen}
        mode={captureMode}
        onClose={() => setCaptureOpen(false)}
        onPicked={(url, name) => { void openDoc(url, name); }}
        onSample={() => { void loadSample(); }}
        onError={showToast}
      />
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
