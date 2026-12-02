import { brand, canvasFonts, extraColors, quickStyles, themeColors } from "../theme/tokens";
import type { EditorDoc, SceneObject, ShapeKind, ToolId } from "../lib/types";
import { Icon } from "../components/Icons";
import { STAMPS, STAMP_CATEGORIES, stampMarkup } from "./stamps";

interface Props {
  doc: EditorDoc;
  tool: ToolId;
  selected: SceneObject | null;
  defaults: Partial<SceneObject>;
  onDefaults(patch: Partial<SceneObject>): void;
  onSelected(patch: Partial<SceneObject>): void;
  onCrop(): void;
  onCancelCrop(): void;
  onResize(w: number, h: number): void;
  cropActive: boolean;
  mod: string;
  onStamp(id: string): void;
}

const SHAPES: { id: ShapeKind; label: string }[] = [
  { id: "rect", label: "Rectangle" },
  { id: "rounded", label: "Rounded" },
  { id: "ellipse", label: "Ellipse" },
  { id: "triangle", label: "Triangle" },
];

export default function Inspector(props: Props) {
  const { doc, tool, selected, defaults, onDefaults, onSelected, cropActive } = props;
  const target = selected ?? defaults;
  const set = (patch: Partial<SceneObject>) => (selected ? onSelected(patch) : onDefaults(patch));
  const showFill = ["shape", "callout", "text"].includes(selected?.tool ?? tool);
  const showShape = (selected?.tool ?? tool) === "shape";
  const showBlur = (selected?.tool ?? tool) === "blur";
  const showText = ["text", "callout"].includes(selected?.tool ?? tool);
  const showCrop = tool === "crop" || cropActive;
  const showResize = tool === "resize";
  const showStamps = tool === "stamp" || selected?.tool === "stamp";
  const stampColor = target.color ?? brand.blue;

  return (
    <aside className="inspector">
      <div className="inspector-head">
        <h2>{selected ? `${labelFor(selected.tool)} selected` : labelFor(tool)}</h2>
        <span className="inspector-sub">{selected ? "Object properties" : "Tool properties"}</span>
      </div>

      {showStamps && (
        <section className="insp-section stamp-library">
          <div className="insp-label">Stamps <em>click to add</em></div>
          {STAMP_CATEGORIES.map((cat) => (
            <div key={cat} className="stamp-cat">
              <div className="stamp-cat-name">{cat}</div>
              <div className={`stamp-grid${cat === "Labels" ? " wide" : ""}`}>
                {STAMPS.filter((s) => s.category === cat).map((s) => (
                  <button
                    key={s.id}
                    className={`stamp-btn${(selected?.stamp ?? defaults.stamp) === s.id ? " active" : ""}`}
                    title={s.label}
                    aria-label={`Add ${s.label} stamp`}
                    onClick={() => props.onStamp(s.id)}
                  >
                    <svg viewBox={`0 0 ${s.vw} ${s.vh}`} dangerouslySetInnerHTML={{ __html: stampMarkup(s, stampColor) }} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="insp-section">
        <div className="insp-label">Quick Styles</div>
        <div className="swatch-grid">
          {quickStyles.map((c) => (
            <button
              key={c}
              className={`swatch${(target.color ?? "") === c ? " active" : ""}`}
              style={{ background: c }}
              title={c}
              onClick={() => set({ color: c })}
            />
          ))}
        </div>
        <div className="swatch-grid theme-row">
          {themeColors.map((c) => (
            <button key={c} className={`swatch${(target.color ?? "") === c ? " active" : ""}`} style={{ background: c }} title={`NexaSecure ${c}`} onClick={() => set({ color: c })} />
          ))}
        </div>
        <div className="swatch-grid theme-row">
          {extraColors.map((c) => (
            <button key={c} className={`swatch${(target.color ?? "") === c ? " active" : ""}`} style={{ background: c }} title={c} onClick={() => set({ color: c })} />
          ))}
        </div>
      </section>

      <section className="insp-section">
        <div className="insp-row">
          <div className="insp-label">{["fill", "highlight", "select"].includes(selected?.tool ?? tool) ? "Color" : "Stroke color"}</div>
          <input className="color-input" type="color" value={target.color ?? brand.blue} onChange={(e) => set({ color: e.target.value })} />
        </div>
        {showFill && (
          <div className="insp-row">
            <div className="insp-label">Fill</div>
            <div className="fill-group">
              <input className="color-input" type="color" value={target.fill ?? "#FFFFFF"} onChange={(e) => set({ fill: e.target.value })} />
              <button className="ghost-btn" onClick={() => set({ fill: "transparent" })} title="No fill">None</button>
            </div>
          </div>
        )}
        <div className="insp-row">
          <div className="insp-label">Thickness <em>{target.strokeWidth ?? 6}px</em></div>
          <input type="range" min={1} max={24} value={target.strokeWidth ?? 6} onChange={(e) => set({ strokeWidth: Number(e.target.value) })} />
        </div>
        <div className="insp-row">
          <div className="insp-label">Opacity <em>{target.opacity ?? 100}%</em></div>
          <input type="range" min={10} max={100} value={target.opacity ?? 100} onChange={(e) => set({ opacity: Number(e.target.value) })} />
        </div>
        <label className="check-row">
          <input type="checkbox" checked={Boolean(target.shadow)} onChange={(e) => set({ shadow: e.target.checked })} />
          <span>Drop shadow</span>
        </label>
      </section>

      {showShape && (
        <section className="insp-section">
          <div className="insp-label">Shape</div>
          <div className="seg-list">
            {SHAPES.map((s) => (
              <button
                key={s.id}
                className={`seg${(target.shape ?? "rounded") === s.id ? " active" : ""}`}
                onClick={() => set({ shape: s.id })}
              >
                {s.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {showBlur && (
        <section className="insp-section">
          <div className="insp-label">Blur strength <em>{target.blur ?? 18}</em></div>
          <input type="range" min={4} max={48} value={target.blur ?? 18} onChange={(e) => set({ blur: Number(e.target.value) })} />
        </section>
      )}

      {showText && (
        <section className="insp-section">
          <div className="insp-label">Font</div>
          <select
            className="select"
            value={target.fontFamily ?? "Noto Sans"}
            onChange={(e) => set({ fontFamily: e.target.value })}
          >
            {canvasFonts.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <div className="insp-row">
            <div className="insp-label">Size <em>{target.fontSize ?? 34}px</em></div>
            <input type="range" min={12} max={96} value={target.fontSize ?? 34} onChange={(e) => set({ fontSize: Number(e.target.value) })} />
          </div>
        </section>
      )}

      {showResize && (
        <section className="insp-section">
          <div className="insp-label">Canvas size</div>
          <div className="field-row">
            <input
              className="field" type="number" value={doc.width}
              onChange={(e) => props.onResize(Math.max(120, Number(e.target.value)), doc.height)}
            />
            <span className="times">×</span>
            <input
              className="field" type="number" value={doc.height}
              onChange={(e) => props.onResize(doc.width, Math.max(120, Number(e.target.value)))}
            />
          </div>
          <p className="hint">Pixels at 1×. Resizing keeps annotations anchored.</p>
        </section>
      )}

      {showCrop && (
        <section className="insp-section">
          <div className="insp-label">Crop</div>
          <p className="hint">Drag a region on the canvas, then apply.</p>
          <div className="field-row">
            <button className="primary-btn small" onClick={props.onCrop}>Apply crop</button>
            <button className="ghost-btn" onClick={props.onCancelCrop}>Cancel</button>
          </div>
        </section>
      )}

      <section className="insp-section footer-note">
        <div className="tip"><Icon.sparkle size={16} /><span>Hold <kbd>Space</kbd> to pan, <kbd>{props.mod}+scroll</kbd> to zoom.</span></div>
      </section>
    </aside>
  );
}

function labelFor(t: ToolId) {
  const map: Record<ToolId, string> = {
    move: "Move", arrow: "Arrow", line: "Line", shape: "Shape", callout: "Callout",
    text: "Text", blur: "Blur", highlight: "Highlight", stamp: "Stamp", step: "Step",
    crop: "Crop", resize: "Resize", cutout: "Cut Out", spotlight: "Spotlight",
    magnify: "Magnify", eraser: "Eraser", fill: "Fill", select: "Selection", patch: "Selection",
  };
  return map[t];
}
