import { useCallback, useEffect, useRef, useState } from "react";
import type { EditorDoc, SceneObject, ToolId } from "../lib/types";
import { DROP_TOOLS, HIGHLIGHT_YELLOW, makeObject } from "./state";
import { calloutLayout, hexWithAlpha } from "./render";

interface Props {
  doc: EditorDoc;
  tool: ToolId;
  zoom: number;
  selectedId: string | null;
  editingTextId: string | null;
  droppedId: string | null;
  onSelect(id: string | null): void;
  onAdd(object: SceneObject): void;
  onUpdate(id: string, patch: Partial<SceneObject>, commit?: boolean): void;
  onDelete(id: string): void;
  onEditText(id: string | null): void;
  defaults: Partial<SceneObject>;
}

type Drag =
  | { kind: "create"; sx: number; sy: number; x: number; y: number; w: number; h: number }
  | { kind: "move"; id: string; sx: number; sy: number; ox: number; oy: number }
  | { kind: "resize"; id: string; corner: "nw" | "ne" | "sw" | "se"; sx: number; sy: number; box: Box }
  | { kind: "end"; id: string; which: "start" | "end"; ox: number; oy: number; ow: number; oh: number }
  | { kind: "erase" };

interface Box { x: number; y: number; w: number; h: number }

const CREATE_TOOLS: ToolId[] = ["arrow", "line", "shape", "callout", "highlight", "blur", "spotlight", "magnify", "fill", "stamp", "step", "cutout", "crop"];

const boxOf = (o: SceneObject): Box => ({
  x: Math.min(o.x, o.x + o.w),
  y: Math.min(o.y, o.y + o.h),
  w: Math.abs(o.w),
  h: Math.abs(o.h),
});

export default function CanvasStage(props: Props) {
  const { doc, tool, zoom, selectedId, editingTextId, droppedId, defaults } = props;
  // With Arrow, Text or Highlight active you can still grab and move what is already there.
  const canManipulate = tool === "move" || DROP_TOOLS.includes(tool);
  const stageRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const lastDown = useRef<{ t: number; id: string | null }>({ t: 0, id: null });

  const toDoc = useCallback((cx: number, cy: number) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: (cx - r.left) / zoom, y: (cy - r.top) / zoom };
  }, [zoom]);

  const hitTest = useCallback((x: number, y: number) => {
    for (let i = doc.objects.length - 1; i >= 0; i--) {
      const o = doc.objects[i];
      if (o.tool === "arrow" || o.tool === "line") {
        // Lines are thin: hit within a few pixels of the segment, not its whole box.
        const len2 = o.w * o.w + o.h * o.h || 1;
        const t = Math.max(0, Math.min(1, ((x - o.x) * o.w + (y - o.y) * o.h) / len2));
        const dist = Math.hypot(x - (o.x + t * o.w), y - (o.y + t * o.h));
        if (dist <= o.strokeWidth / 2 + 12) return o;
        continue;
      }
      const b = boxOf(o);
      if (x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8) return o;
    }
    return null;
  }, [doc.objects]);

  const eraseAt = (x: number, y: number) => {
    const hit = hitTest(x, y);
    if (hit) props.onDelete(hit.id);
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    // Keep the browser from moving focus to the stage (which would blur the
    // inline text editor the moment it is created).
    e.preventDefault();
    const { x, y } = toDoc(e.clientX, e.clientY);

    // Double-click a text box or callout to edit its text. (pointerdown is
    // preventDefault-ed above, which also swallows the browser's dblclick.)
    const now = performance.now();
    const hitNow = canManipulate ? hitTest(x, y) : null;
    const prev = lastDown.current;
    lastDown.current = { t: now, id: hitNow?.id ?? null };
    if (hitNow && prev.id === hitNow.id && now - prev.t < 400 && (hitNow.tool === "text" || hitNow.tool === "callout")) {
      props.onSelect(hitNow.id);
      props.onEditText(hitNow.id);
      return;
    }

    if (DROP_TOOLS.includes(tool)) {
      const hit = hitTest(x, y);
      if (hit) {
        props.onSelect(hit.id);
        setDrag({ kind: "move", id: hit.id, sx: x, sy: y, ox: hit.x, oy: hit.y });
        return;
      }
      props.onSelect(null);
    }

    if (tool === "text") {
      const o = makeObject("text", x, y, 380, 46, defaults);
      o.text = "Text";
      o.fontSize = defaults.fontSize ?? 34;
      o.color = defaults.color ?? "#1F242B";
      o.h = (o.fontSize ?? 34) * 1.4;
      props.onAdd(o);
      props.onEditText(o.id);
      return;
    }
    if (tool === "eraser") { setDrag({ kind: "erase" }); eraseAt(x, y); return; }
    if (tool === "move") {
      const hit = hitTest(x, y);
      if (hit) {
        props.onSelect(hit.id);
        setDrag({ kind: "move", id: hit.id, sx: x, sy: y, ox: hit.x, oy: hit.y });
      } else props.onSelect(null);
      return;
    }
    if (CREATE_TOOLS.includes(tool)) {
      setDrag({ kind: "create", sx: x, sy: y, x, y, w: 0, h: 0 });
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const { x, y } = toDoc(e.clientX, e.clientY);
    if (!drag) {
      if (canManipulate) setHoverId(hitTest(x, y)?.id ?? null);
      return;
    }
    switch (drag.kind) {
      case "create":
        setDrag({ ...drag, w: x - drag.sx, h: y - drag.sy });
        break;
      case "move":
        props.onUpdate(drag.id, { x: drag.ox + (x - drag.sx), y: drag.oy + (y - drag.sy) }, false);
        break;
      case "resize": {
        const b = drag.box;
        let nx = b.x, ny = b.y, nw = b.w, nh = b.h;
        if (drag.corner.includes("e")) nw = Math.max(18, x - b.x);
        if (drag.corner.includes("s")) nh = Math.max(18, y - b.y);
        if (drag.corner.includes("w")) { const right = b.x + b.w; nx = Math.min(x, right - 18); nw = right - nx; }
        if (drag.corner.includes("n")) { const bottom = b.y + b.h; ny = Math.min(y, bottom - 18); nh = bottom - ny; }
        props.onUpdate(drag.id, { x: nx, y: ny, w: nw, h: nh }, false);
        break;
      }
      case "end":
        if (drag.which === "end") props.onUpdate(drag.id, { w: x - drag.ox, h: y - drag.oy }, false);
        else props.onUpdate(drag.id, { x, y, w: drag.ox + drag.ow - x, h: drag.oy + drag.oh - y }, false);
        break;
      case "erase":
        eraseAt(x, y);
        break;
    }
  };

  const finishDrag = () => {
    if (drag?.kind === "move" || drag?.kind === "resize" || drag?.kind === "end") {
      // Commit the gesture so undo/redo has a single history entry.
      const live = doc.objects.find((o) => o.id === drag.id);
      if (live) props.onUpdate(drag.id, { x: live.x, y: live.y, w: live.w, h: live.h }, true);
    }
    if (drag?.kind === "create") {
      const box = normalize(drag);
      if (box.w > 8 || box.h > 8) {
        const o = makeObject(tool, box.x, box.y, box.w, box.h, defaults);
        if (tool === "shape") { o.shape = defaults.shape ?? "rounded"; o.fill = defaults.fill ?? "#FFFFFF"; }
        if (tool === "callout") { o.shape = "rounded"; o.fill = defaults.fill && defaults.fill !== "transparent" ? defaults.fill : "#FFFFFF"; o.text = ""; o.fontSize = 28; }
        if (tool === "highlight") { o.color = defaults.color ?? HIGHLIGHT_YELLOW; o.fill = o.color; o.opacity = defaults.opacity ?? 100; }
        if (tool === "blur") o.blur = defaults.blur ?? 18;
        if (tool === "stamp" || tool === "step") o.color = defaults.color ?? "#087ACC";
        props.onAdd(o);
        if (tool === "callout") props.onEditText(o.id);
      }
    }
    setDrag(null);
  };

  useEffect(() => {
    const up = () => setDrag(null);
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, []);

  const onObjectPointerDown = (e: React.PointerEvent, o: SceneObject) => {
    if (!canManipulate) return;
    e.stopPropagation();
    const { x, y } = toDoc(e.clientX, e.clientY);
    props.onSelect(o.id);
    setDrag({ kind: "move", id: o.id, sx: x, sy: y, ox: o.x, oy: o.y });
  };

  const startResize = (e: React.PointerEvent, corner: "nw" | "ne" | "sw" | "se") => {
    e.stopPropagation();
    if (!selected) return;
    const { x, y } = toDoc(e.clientX, e.clientY);
    setDrag({ kind: "resize", id: selected.id, corner, sx: x, sy: y, box: boxOf(selected) });
  };

  const startEndpoint = (e: React.PointerEvent, which: "start" | "end") => {
    e.stopPropagation();
    e.preventDefault();
    if (!selected) return;
    setDrag({ kind: "end", id: selected.id, which, ox: selected.x, oy: selected.y, ow: selected.w, oh: selected.h });
  };

  const selected = doc.objects.find((o) => o.id === selectedId) ?? null;
  const selBox = selected ? boxOf(selected) : null;
  const editing = doc.objects.find((o) => o.id === editingTextId) ?? null;
  const draft = drag?.kind === "create" ? normalize(drag) : null;

  return (
    <div className="stage-scroll">
      <div className="stage" style={{ width: doc.width * zoom, height: doc.height * zoom }}>
        <div
          ref={stageRef}
          className={`stage-inner tool-${tool}${hoverId ? " hovering" : ""}`}
          style={{ width: doc.width, height: doc.height, transform: `scale(${zoom})` }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishDrag}
          onPointerLeave={() => setHoverId(null)}

        >
          {doc.image ? (
            <img className="stage-image" src={doc.image} alt="" draggable={false} />
          ) : (
            <div className="stage-empty">
              <div>
                <strong>No capture yet</strong>
                <span>Use All-in-One to grab your screen, or load the sample capture.</span>
              </div>
            </div>
          )}

          <svg className="stage-svg" viewBox={`0 0 ${doc.width} ${doc.height}`}>
            <defs>
              {doc.objects.filter((o) => o.tool === "blur").map((o) => {
                const b = boxOf(o);
                return (
                  <g key={`def-${o.id}`}>
                    <filter id={`blur-${o.id}`} x="-20%" y="-20%" width="140%" height="140%">
                      <feGaussianBlur stdDeviation={(o.blur ?? 18) / 2} />
                    </filter>
                    <clipPath id={`clip-${o.id}`}>
                      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={10} />
                    </clipPath>
                  </g>
                );
              })}
              {doc.objects.filter((o) => o.tool === "spotlight").map((o) => {
                const b = boxOf(o);
                return (
                  <mask key={`mask-${o.id}`} id={`mask-${o.id}`} maskUnits="userSpaceOnUse">
                    <rect x={0} y={0} width={doc.width} height={doc.height} fill="white" />
                    <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} fill="black" />
                  </mask>
                );
              })}
              {doc.objects.filter((o) => o.tool === "magnify").map((o) => {
                const b = boxOf(o);
                return (
                  <clipPath key={`mag-${o.id}`} id={`mag-${o.id}`}>
                    <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} />
                  </clipPath>
                );
              })}
              <pattern id="checker" width="16" height="16" patternUnits="userSpaceOnUse">
                <rect width="16" height="16" fill="#ffffff" />
                <rect width="8" height="8" fill="#d9dee4" />
                <rect x="8" y="8" width="8" height="8" fill="#d9dee4" />
              </pattern>
            </defs>

            {doc.objects.filter((o) => !(o.tool === "text" && o.id === editingTextId)).map((o) => (
              <ObjectShape
                key={o.id}
                hideText={o.id === editingTextId}
                dropped={droppedId === o.id}
                o={o}
                doc={doc}
                hovered={hoverId === o.id}
                onPointerDown={(e) => onObjectPointerDown(e, o)}
                onDoubleClick={() => {}}
              />
            ))}

            {draft && (
              <rect
                x={draft.x} y={draft.y} width={draft.w} height={draft.h}
                fill={hexWithAlpha(defaults.color ?? "#087ACC", 0.12)}
                stroke={defaults.color ?? "#087ACC"}
                strokeWidth={2}
                strokeDasharray="6 4"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>

          {selected && selBox && canManipulate && !editing && (selected.tool === "arrow" || selected.tool === "line") && (
            <>
              <div className={`selection selection-line${droppedId === selected.id ? " pop" : ""}`} style={{ left: selBox.x, top: selBox.y, width: selBox.w, height: selBox.h }} />
              <span className="handle handle-end" style={{ left: selected.x, top: selected.y }} onPointerDown={(e) => startEndpoint(e, "start")} />
              <span className="handle handle-end" style={{ left: selected.x + selected.w, top: selected.y + selected.h }} onPointerDown={(e) => startEndpoint(e, "end")} />
            </>
          )}

          {selected && selBox && canManipulate && !editing && selected.tool !== "arrow" && selected.tool !== "line" && (
            <div
              className={`selection${droppedId === selected.id ? " pop" : ""}`}
              style={{ left: selBox.x, top: selBox.y, width: selBox.w, height: selBox.h }}
            >
              {(["nw", "ne", "sw", "se"] as const).map((c) => (
                <span
                  key={c}
                  className={`handle handle-${c}`}
                  onPointerDown={(e) => startResize(e, c)}
                />
              ))}
            </div>
          )}

          {editing && (() => {
            const isCallout = editing.tool === "callout";
            const L = isCallout ? calloutLayout(editing) : null;
            const lineCount = Math.max(1, (editing.text ?? "").split("\n").length);
            const style: React.CSSProperties = L
              ? {
                  left: L.x + 8, top: L.y + 6, width: Math.max(40, L.w - 16), height: Math.max(24, L.bodyH - 12),
                  paddingTop: Math.max(0, (L.bodyH - 12 - lineCount * L.lineH) / 2), paddingBottom: 0,
                  textAlign: "center", lineHeight: `${L.lineH}px`, fontSize: L.fontSize,
                  color: editing.color, background: "transparent",
                  fontFamily: `"${editing.fontFamily ?? "Noto Sans"}", sans-serif`,
                }
              : {
                  left: editing.x, top: editing.y, width: Math.max(160, editing.w),
                  color: editing.color, fontSize: editing.fontSize ?? 34,
                  fontFamily: `"${editing.fontFamily ?? "Noto Sans"}", sans-serif`, lineHeight: 1.3,
                };
            return (
              <textarea
                className={`text-editor${isCallout ? " in-callout" : ""}${droppedId === editing.id ? " pop" : ""}`}
                ref={(el) => { if (el && document.activeElement !== el) { el.focus(); el.select(); } }}
                value={editing.text ?? ""}
                placeholder={isCallout ? "Type here" : undefined}
                style={style}
                onChange={(ev) => props.onUpdate(editing.id, { text: ev.target.value }, false)}
                onBlur={() => { props.onUpdate(editing.id, {}, true); props.onEditText(null); }}
                onKeyDown={(ev) => {
                  if (ev.key === "Escape") props.onEditText(null);
                  if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); props.onEditText(null); }
                  ev.stopPropagation();
                }}
              />
            );
          })()}
        </div>
      </div>
    </div>
  );
}

function normalize(d: { x: number; y: number; w: number; h: number }): Box {
  return { x: Math.min(d.x, d.x + d.w), y: Math.min(d.y, d.y + d.h), w: Math.abs(d.w), h: Math.abs(d.h) };
}

// Newly dropped annotations pop in; everything else renders as is.
function ObjectShape(props: {
  o: SceneObject; doc: EditorDoc; hovered: boolean; dropped: boolean; hideText: boolean;
  onPointerDown(e: React.PointerEvent): void; onDoubleClick(): void;
}) {
  const shape = <ObjectShapeInner {...props} />;
  return props.dropped ? <g className="drop-in">{shape}</g> : shape;
}

function ObjectShapeInner({
  o, doc, hovered, hideText, onPointerDown, onDoubleClick,
}: {
  o: SceneObject; doc: EditorDoc; hovered: boolean; hideText: boolean;
  onPointerDown(e: React.PointerEvent): void; onDoubleClick(): void;
}) {
  const b = boxOf(o);
  const common = {
    onPointerDown,
    onDoubleClick,
    opacity: o.opacity / 100,
    style: { cursor: "inherit" as const },
  };
  const shadow = o.shadow ? "drop-shadow(4px 6px 10px rgba(12,20,30,.35))" : undefined;

  switch (o.tool) {
    case "arrow": {
      const angle = Math.atan2(o.h, o.w) * (180 / Math.PI);
      return (
        <g {...common} filter={shadow}>
          <line x1={o.x} y1={o.y} x2={o.x + o.w} y2={o.y + o.h} stroke={o.color} strokeWidth={o.strokeWidth} strokeLinecap="round" />
          <path
            d="M0,0 L-18,-9 L-18,9 Z"
            fill={o.color}
            transform={`translate(${o.x + o.w},${o.y + o.h}) rotate(${angle}) scale(${Math.max(0.7, (o.strokeWidth + 10) / 22)})`}
          />
        </g>
      );
    }
    case "line":
      return <line {...common} x1={o.x} y1={o.y} x2={o.x + o.w} y2={o.y + o.h} stroke={o.color} strokeWidth={o.strokeWidth} strokeLinecap="round" filter={shadow} />;
    case "shape":
    case "fill":
    case "highlight":
    case "callout": {
      const fill = o.tool === "highlight" ? hexWithAlpha(o.color, 0.5) : o.fill;
      const stroke = o.tool === "highlight" || o.tool === "fill" ? "none" : o.color;
      const sw = o.tool === "highlight" || o.tool === "fill" ? 0 : o.strokeWidth;
      const content = (
        <>
          {o.shape === "ellipse" ? (
            <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} fill={fill} stroke={stroke} strokeWidth={sw} />
          ) : o.shape === "triangle" ? (
            <polygon points={`${b.x + b.w / 2},${b.y} ${b.x + b.w},${b.y + b.h} ${b.x},${b.y + b.h}`} fill={fill} stroke={stroke} strokeWidth={sw} />
          ) : (
            <rect
              x={b.x} y={b.y} width={b.w} height={Math.max(12, b.h - (o.tool === "callout" ? 14 : 0))}
              rx={o.shape === "rect" ? 3 : 12}
              fill={fill} stroke={stroke} strokeWidth={sw}
            />
          )}
          {o.tool === "callout" && (
            <path
              d={`M${b.x + b.w * 0.16},${b.y + b.h - 14} L${b.x + b.w * 0.1},${b.y + b.h} L${b.x + b.w * 0.34},${b.y + b.h - 14} Z`}
              fill={fill} stroke={stroke} strokeWidth={sw}
            />
          )}
          {o.text && !hideText && o.tool === "callout" && (() => {
            const L = calloutLayout(o);
            return L.lines.map((line, i) => (
              <text
                key={i}
                x={L.cx} y={L.cy + (i - (L.lines.length - 1) / 2) * L.lineH}
                textAnchor="middle" dominantBaseline="middle"
                fill={o.color} fontFamily={o.fontFamily ?? "Noto Sans"}
                fontWeight={600} fontSize={L.fontSize}
              >
                {line || " "}
              </text>
            ));
          })()}
          {o.text && !hideText && o.tool !== "callout" && (
            <text
              x={b.x + b.w / 2} y={b.y + b.h / 2}
              textAnchor="middle" dominantBaseline="middle"
              fill={o.color} fontFamily={o.fontFamily ?? "Noto Sans"}
              fontWeight={600} fontSize={Math.min(b.h * 0.34, 34)}
            >
              {o.text}
            </text>
          )}
        </>
      );
      return (
        <g {...common} filter={shadow} style={{ mixBlendMode: o.tool === "highlight" ? "multiply" : "normal" }}>
          {content}
        </g>
      );
    }
    case "blur":
      return (
        <g {...common}>
          {doc.image && (
            <image
              href={doc.image} x={0} y={0} width={doc.width} height={doc.height}
              filter={`url(#blur-${o.id})`} clipPath={`url(#clip-${o.id})`}
              opacity={o.opacity / 100}
            />
          )}
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={10} fill="none" stroke={hovered ? "#087ACC" : "transparent"} strokeWidth={2} strokeDasharray="5 4" />
        </g>
      );
    case "spotlight":
      return (
        <g {...common}>
          <rect x={0} y={0} width={doc.width} height={doc.height} fill="rgba(10,16,24,.62)" mask={`url(#mask-${o.id})`} />
          <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} fill="none" stroke="rgba(255,255,255,.5)" strokeWidth={1.5} strokeDasharray="6 5" />
        </g>
      );
    case "magnify":
      return (
        <g {...common} filter={shadow}>
          {doc.image && (
            <image
              href={doc.image}
              x={b.x - (2.1 - 1) * b.w / 2} y={b.y - (2.1 - 1) * b.h / 2}
              width={doc.width * 2.1} height={doc.height * 2.1}
              clipPath={`url(#mag-${o.id})`}
            />
          )}
          <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} fill="none" stroke={o.color} strokeWidth={Math.max(3, o.strokeWidth)} />
        </g>
      );
    case "crop": {
      const b2 = boxOf(o);
      return (
        <g {...common}>
          <path
            d={`M0,0H${doc.width}V${doc.height}H0Z M${b2.x},${b2.y}H${b2.x + b2.w}V${b2.y + b2.h}H${b2.x}Z`}
            fill="rgba(10,16,24,.5)"
            fillRule="evenodd"
            pointerEvents="none"
          />
          <rect x={b2.x} y={b2.y} width={b2.w} height={b2.h} fill="none" stroke="#ffffff" strokeWidth={2} strokeDasharray="8 6" vectorEffect="non-scaling-stroke" />
          <rect x={b2.x} y={b2.y} width={b2.w} height={b2.h} fill="none" stroke="#087ACC" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        </g>
      );
    }
    case "cutout":
      return (
        <g {...common}>
          <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={8} fill="url(#checker)" stroke="rgba(8,122,204,.55)" strokeWidth={1.5} strokeDasharray="6 4" />
        </g>
      );
    case "step": {
      const steps = doc.objects.filter((x) => x.tool === "step");
      const n = steps.findIndex((x) => x.id === o.id) + 1;
      const r = Math.max(16, Math.min(b.w, b.h) / 2);
      return (
        <g {...common} filter={shadow}>
          <circle cx={b.x + b.w / 2} cy={b.y + b.h / 2} r={r} fill={o.color} />
          <text x={b.x + b.w / 2} y={b.y + b.h / 2 + 1} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontFamily="Montserrat" fontWeight={700} fontSize={r}>{n}</text>
        </g>
      );
    }
    case "stamp": {
      const r = Math.max(14, Math.min(b.w, b.h) / 2);
      return (
        <g {...common} filter={shadow}>
          <circle cx={b.x + b.w / 2} cy={b.y + b.h / 2} r={r} fill="none" stroke={o.color} strokeWidth={Math.max(4, o.strokeWidth)} />
          <path
            d={`M${b.x + b.w / 2 - r * 0.45},${b.y + b.h / 2 + r * 0.05} L${b.x + b.w / 2 - r * 0.08},${b.y + b.h / 2 + r * 0.42} L${b.x + b.w / 2 + r * 0.5},${b.y + b.h / 2 - r * 0.38}`}
            fill="none" stroke={o.color} strokeWidth={Math.max(4, o.strokeWidth)} strokeLinecap="round"
          />
        </g>
      );
    }
    case "text":
      return (
        <g {...common} filter={shadow}>
          {(o.text ?? "").split("\n").map((line, i) => (
            <text
              key={i} x={o.x} y={o.y + (o.fontSize ?? 34) * (0.92 + i * 1.28)}
              fill={o.color} fontFamily={o.fontFamily ?? "Noto Sans"} fontWeight={600}
              fontSize={o.fontSize ?? 34} opacity={o.opacity / 100}
            >
              {line || " "}
            </text>
          ))}
        </g>
      );
    default:
      return null;
  }
}
