import { useCallback, useEffect, useState } from "react";
import { Icon } from "../components/Icons";
import CaptureBar from "../components/CaptureBar";
import WindowChrome from "../components/WindowChrome";

interface CaptureFile {
  name: string;
  path: string;
  mtime: number;
  size: number;
}

interface Props {
  platform: string;
  onOpenCapture(dataUrl: string, name: string): void;
  onNewCapture(): void;
  onCapture(mode: string): void;
  onOpenSettings(): void;
}

export default function Library({ platform, onOpenCapture, onNewCapture, onCapture, onOpenSettings }: Props) {
  const [captures, setCaptures] = useState<CaptureFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [dir, setDir] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const refresh = useCallback(async () => {
    if (!window.snapshot) return;
    setLoading(true);
    try {
      const dirInfo = await window.snapshot.libraryDir();
      setDir(dirInfo.dir);
      const list = await window.snapshot.libraryList();
      if (Array.isArray(list)) { setCaptures(list); setListError(null); }
      else setListError(list.error);
    } catch (err) {
      console.error("Snapshot: failed to list library", err);
      setListError(String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onChange = () => { void refresh(); };
    window.addEventListener("snapshot:library-changed", onChange);
    // Pick up captures synced from another device, or a cloud folder that
    // wasn't ready yet, when Snapshot comes back to the front.
    window.addEventListener("focus", onChange);
    return () => {
      window.removeEventListener("snapshot:library-changed", onChange);
      window.removeEventListener("focus", onChange);
    };
  }, [refresh]);

  const openCapture = async (file: CaptureFile) => {
    try {
      const response = await fetch(`file://${file.path}`);
      const blob = await response.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
      onOpenCapture(dataUrl, file.name);
    } catch (err) {
      // Fallback: try opening via electron shell
      if (window.snapshot) {
        await window.snapshot.reveal(file.path);
      }
    }
  };

  return (
    <div className="app-window library-screen">
      <WindowChrome platform={platform} title="Snapshot — Library" />

      <header className="library-header">
        <div className="library-actions">
          <button className="primary-btn lg" onClick={onNewCapture}>
            <Icon.allInOne size={18} /> New Capture
          </button>
          <CaptureBar onCapture={onCapture} className="in-library" />
          <button
            className={`view-btn first ${viewMode === "grid" ? "active" : ""}`}
            onClick={() => setViewMode("grid")}
            title="Grid view"
          >
            <Icon.grid size={17} />
          </button>
          <button
            className={`view-btn ${viewMode === "list" ? "active" : ""}`}
            onClick={() => setViewMode("list")}
            title="List view"
          >
            <Icon.list size={17} />
          </button>
          <button className="ghost-btn" onClick={refresh} title="Refresh">
            <Icon.refresh size={17} />
          </button>
        </div>
      </header>

      <div className="library-body">
        <nav className="library-rail" aria-label="Library navigation">
          <div className="rail-brand">
            <img className="brand-mark" src="./app-icon.png" alt="Snapshot" draggable={false} />
          </div>
          <button className="nav-btn active"><Icon.grid size={19} /><span>Library</span></button>
          <button className="nav-btn"><Icon.image size={19} /><span>Captures</span></button>
          <button className="nav-btn"><Icon.star size={19} /><span>Favorites</span></button>
          <button className="nav-btn"><Icon.folder size={19} /><span>Collections</span></button>
          <div className="rail-grow" />
          <button className="nav-btn" onClick={onOpenSettings}><Icon.sliders size={19} /><span>Settings</span></button>
          {window.snapshot?.showAbout && <button className="nav-btn" onClick={() => window.snapshot?.showAbout?.()}><Icon.sparkle size={19} /><span>About</span></button>}
          <div className="rail-avatar" title="Local account">AR</div>
        </nav>

        <main className="library-main">
          {listError && captures.length === 0 ? (
            <div className="empty-state">
              <Icon.layers size={48} />
              <h3>Snapshot can't open your Library folder</h3>
              <p>{dir ?? "The folder"} isn't available right now. If it's in iCloud, OneDrive or Google Drive, check that the app is signed in and syncing.</p>
              <div className="empty-actions">
                <button className="primary-btn lg" onClick={() => void refresh()}><Icon.refresh size={18} /> Try again</button>
                <button className="ghost-btn" onClick={onOpenSettings}><Icon.sliders size={17} /> Library location</button>
              </div>
            </div>
          ) : loading && captures.length === 0 ? (
            <div className="empty-state">
              <Icon.layers size={40} />
              <h3>Loading library…</h3>
            </div>
          ) : captures.length === 0 ? (
            <div className="empty-state">
              <Icon.layers size={48} />
              <h3>No captures yet</h3>
              <p>Take your first screenshot and it will appear here automatically.</p>
              <CaptureBar onCapture={onCapture} className="in-empty" />
            </div>
          ) : viewMode === "grid" ? (
            <div className="capture-grid">
              {captures.map((c) => (
                <button
                  key={c.path}
                  className="capture-card"
                  onClick={() => void openCapture(c)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    void window.snapshot?.reveal(c.path);
                  }}
                >
                  <div className="capture-thumb">
                    <img src={`file://${c.path}`} alt={c.name} />
                    <div className="capture-overlay">
                      <Icon.layers size={20} />
                    </div>
                  </div>
                  <div className="capture-info">
                    <div className="capture-name">{c.name}</div>
                    <div className="capture-meta">
                      {new Date(c.mtime).toLocaleDateString()} · {(c.size / 1024).toFixed(0)} KB
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="capture-list">
              {captures.map((c) => (
                <button
                  key={c.path}
                  className="capture-row"
                  onClick={() => void openCapture(c)}
                >
                  <div className="row-thumb">
                    <img src={`file://${c.path}`} alt={c.name} />
                  </div>
                  <div className="row-info">
                    <div className="row-name">{c.name}</div>
                    <div className="row-meta">
                      {new Date(c.mtime).toLocaleString()} · {(c.size / 1024).toFixed(0)} KB
                    </div>
                  </div>
                  <div className="row-actions">
                    <button className="icon-btn small" onClick={(e) => { e.stopPropagation(); void window.snapshot?.reveal(c.path); }} title="Show in folder">
                      <Icon.folder size={15} />
                    </button>
                  </div>
                </button>
              ))}
            </div>
          )}
        </main>
      </div>

      {dir && (
        <div className="library-footer">
          <span className="library-path">{dir}</span>
          <button className="ghost-btn" onClick={() => { void window.snapshot?.libraryOpenFolder(); }} title="Open in Finder/Explorer">
            <Icon.folder size={15} /> Open folder
          </button>
        </div>
      )}
    </div>
  );
}
