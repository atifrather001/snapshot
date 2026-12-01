import { Icon } from "./Icons";

export default function WindowChrome({ platform, title, tone = "light" }: { platform: string; title: string; tone?: "light" | "dark" }) {
  const isMac = platform === "darwin";
  const desktop = Boolean(window.snapshot);
  const controls = window.snapshot?.windowControls;
  return (
    <div className={`window-chrome ${tone}${desktop ? " native" : ""}`} data-platform={platform}>
      <div className="chrome-drag">
        {isMac ? (
          <div className="traffic" aria-hidden="true">
            <span className="tl close" /><span className="tl min" /><span className="tl max" />
          </div>
        ) : desktop ? null : (
          <div className="win-brand">
            <Icon.win size={14} />
          </div>
        )}
        <span className="chrome-title">{title}</span>
      </div>
      {!isMac && (
        <div className="win-controls">
          <button className="wc" onClick={() => controls?.minimize()} aria-label="Minimize"><Icon.minimize size={14} /></button>
          <button className="wc" onClick={() => controls?.toggleMaximize()} aria-label="Maximize"><Icon.maximize size={12} /></button>
          <button className="wc close" onClick={() => controls?.close()} aria-label="Close"><Icon.close size={13} /></button>
        </div>
      )}
    </div>
  );
}
