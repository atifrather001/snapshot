import type { EditorDoc, SceneObject } from "../lib/types";
import { getStamp, stampDataUrl } from "./stamps";

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function roundRectPath(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  g.beginPath();
  g.moveTo(x + rr, y);
  g.arcTo(x + w, y, x + w, y + h, rr);
  g.arcTo(x + w, y + h, x, y + h, rr);
  g.arcTo(x, y + h, x, y, rr);
  g.arcTo(x, y, x + w, y, rr);
  g.closePath();
}

/**
 * Arrow geometry shared by the canvas and the export: a bold
 * head that grows with the line thickness, and the shaft stopping inside the
 * head so its round cap never pokes past the point.
 */
export function arrowGeom(o: SceneObject) {
  const x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  // Middle ground: clearly visible but not dominant (about 32px at the default 6px line).
  const headLen = Math.min(Math.max(28, o.strokeWidth * 5.3), len * 0.5);
  const halfW = headLen * 0.5;
  const bx = x2 - ux * headLen, by = y2 - uy * headLen; // middle of the head's base
  return {
    x1, y1,
    shaftX: x2 - ux * headLen * 0.6, shaftY: y2 - uy * headLen * 0.6,
    head: [
      { x: x2, y: y2 },
      { x: bx - uy * halfW, y: by + ux * halfW },
      { x: bx + uy * halfW, y: by - ux * halfW },
    ],
  };
}

/** Composites the capture + annotations exactly as the canvas renders them. */
export async function renderComposite(doc: EditorDoc, objects = doc.objects): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = doc.width;
  canvas.height = doc.height;
  const g = canvas.getContext("2d")!;

  g.fillStyle = "#FFFFFF";
  g.fillRect(0, 0, canvas.width, canvas.height);

  let base: HTMLImageElement | null = null;
  if (doc.image) {
    try { base = await loadImage(doc.image); } catch { base = null; }
  }
  if (base) g.drawImage(base, 0, 0, doc.width, doc.height);

  let stepIndex = 0;

  for (const o of objects) {
    if (o.tool === "crop") continue; // selection marquee, not artwork
    const x = Math.min(o.x, o.x + o.w);
    const y = Math.min(o.y, o.y + o.h);
    const w = Math.abs(o.w);
    const h = Math.abs(o.h);
    g.save();
    g.globalAlpha = o.opacity / 100;
    if (o.shadow) {
      g.shadowColor = "rgba(12,20,30,.35)";
      g.shadowBlur = 16;
      g.shadowOffsetX = 5;
      g.shadowOffsetY = 6;
    }

    switch (o.tool) {
      case "patch": {
        if (o.src) {
          try { g.drawImage(await loadImage(o.src), x, y, w, h); } catch { /* skip */ }
        }
        break;
      }
      case "arrow": {
        const a = arrowGeom(o);
        g.strokeStyle = o.color;
        g.lineWidth = o.strokeWidth;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(a.x1, a.y1);
        g.lineTo(a.shaftX, a.shaftY);
        g.stroke();
        g.fillStyle = o.color;
        g.lineJoin = "round";
        g.lineWidth = Math.max(2, o.strokeWidth * 0.35);
        g.beginPath();
        a.head.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
        g.fill();
        g.stroke();
        break;
      }
      case "line": {
        g.strokeStyle = o.color;
        g.lineWidth = o.strokeWidth;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(o.x, o.y);
        g.lineTo(o.x + o.w, o.y + o.h);
        g.stroke();
        break;
      }
      case "shape":
      case "callout":
      case "highlight":
      case "fill": {
        // Fill and Highlight paint with the chosen colour; shapes use their fill.
        g.fillStyle = o.tool === "highlight" ? hexWithAlpha(o.color, 0.5) : o.tool === "fill" ? o.color : o.fill;
        g.strokeStyle = o.color;
        g.lineWidth = o.tool === "highlight" || o.tool === "fill" ? 0 : o.strokeWidth;
        if (o.tool === "highlight") g.globalCompositeOperation = "multiply";
        if (o.tool === "callout") {
          roundRectPath(g, x, y, w, h, o.shape === "rect" ? 4 : 12);
          g.fill();
          if (o.strokeWidth) g.stroke();
          const tail = calloutTail(o);
          if (tail) {
            g.shadowColor = "transparent";
            g.beginPath();
            tail.patch.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
            g.closePath();
            g.fill();
            if (o.strokeWidth) {
              g.lineJoin = "round";
              g.beginPath();
              g.moveTo(tail.b1.x, tail.b1.y);
              g.lineTo(tail.tip.x, tail.tip.y);
              g.lineTo(tail.b2.x, tail.b2.y);
              g.stroke();
            }
          }
        } else if (o.shape === "ellipse") {
          g.beginPath();
          g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
          g.fill();
          if (g.lineWidth) g.stroke();
        } else if (o.shape === "triangle") {
          g.beginPath();
          g.moveTo(x + w / 2, y);
          g.lineTo(x + w, y + h);
          g.lineTo(x, y + h);
          g.closePath();
          g.fill();
          if (g.lineWidth) g.stroke();
        } else {
          roundRectPath(g, x, y, w, h, o.shape === "rounded" ? 18 : 2);
          g.fill();
          if (g.lineWidth) g.stroke();
        }
        if (o.text) {
          g.globalCompositeOperation = "source-over";
          g.fillStyle = o.color;
          g.textAlign = "center";
          g.textBaseline = "middle";
          if (o.tool === "callout") {
            const L = calloutLayout(o);
            g.font = `600 ${L.fontSize}px ${o.fontFamily || "Noto Sans"}`;
            L.lines.forEach((line, i) => g.fillText(line, L.cx, L.cy + (i - (L.lines.length - 1) / 2) * L.lineH));
          } else {
            g.font = `600 ${Math.max(12, Math.min(h * 0.34, 34))}px ${o.fontFamily || "Noto Sans"}`;
            g.fillText(o.text, x + w / 2, y + h / 2 - 4);
          }
        }
        break;
      }
      case "blur": {
        if (!base) break;
        const r = Math.max(4, (o.blur ?? 18));
        g.save();
        roundRectPath(g, x, y, w, h, 10);
        g.clip();
        g.filter = `blur(${r}px)`;
        g.drawImage(base, -r * 2, -r * 2, doc.width + r * 4, doc.height + r * 4);
        g.restore();
        g.filter = "none";
        break;
      }
      case "spotlight": {
        g.fillStyle = "rgba(10,16,24,.62)";
        g.beginPath();
        g.rect(0, 0, doc.width, doc.height);
        g.ellipse(x + w / 2, y + h / 2, Math.max(20, w / 2), Math.max(20, h / 2), 0, 0, Math.PI * 2);
        g.fill("evenodd");
        break;
      }
      case "magnify": {
        if (!base) break;
        const scale = 2.1;
        g.save();
        g.beginPath();
        g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        g.clip();
        g.drawImage(base, x - (scale - 1) * (w / 2), y - (scale - 1) * (h / 2), doc.width * scale, doc.height * scale);
        g.restore();
        g.strokeStyle = o.color;
        g.lineWidth = Math.max(3, o.strokeWidth);
        g.beginPath();
        g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        g.stroke();
        break;
      }
      case "cutout": {
        g.save();
        g.globalCompositeOperation = "destination-out";
        roundRectPath(g, x, y, w, h, 8);
        g.fill();
        g.restore();
        break;
      }
      case "step": {
        stepIndex += 1;
        const cx = x + w / 2, cy = y + h / 2;
        const radius = Math.max(16, Math.min(w, h) / 2);
        g.fillStyle = o.color;
        g.beginPath();
        g.arc(cx, cy, radius, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#FFFFFF";
        g.font = `700 ${Math.round(radius)}px Montserrat, sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(String(stepIndex), cx, cy + 1);
        break;
      }
      case "stamp": {
        // Rasterise the stamp's SVG at 2x so it stays crisp in the export.
        try { g.drawImage(await loadImage(stampDataUrl(getStamp(o.stamp), o.color, w * 2, h * 2)), x, y, w, h); } catch { /* skip */ }
        break;
      }
      case "text": {
        g.fillStyle = o.color;
        g.font = `600 ${o.fontSize ?? 34}px ${o.fontFamily || "Noto Sans"}`;
        g.textBaseline = "top";
        const lines = String(o.text ?? "").split("\n");
        lines.forEach((line, i) => {
          g.fillText(line, o.x, o.y + i * (o.fontSize ?? 34) * 1.28);
        });
        break;
      }
      default:
        break;
    }
    g.restore();
  }

  return canvas.toDataURL("image/png");
}

/** Where a callout's text sits: font size, lines and the bubble body box. */
export function calloutLayout(o: SceneObject) {
  const x = Math.min(o.x, o.x + o.w), y = Math.min(o.y, o.y + o.h);
  const w = Math.abs(o.w), bodyH = Math.max(12, Math.abs(o.h));
  const fontSize = o.fontSize ?? Math.max(12, Math.min(bodyH * 0.34, 34));
  const lines = (o.text ?? "").split("\n");
  const lineH = fontSize * 1.25;
  return { x, y, w, bodyH, fontSize, lines, lineH, cx: x + w / 2, cy: y + bodyH / 2 };
}

type Pt = { x: number; y: number };

/** The callout tail tip, defaulting to below-left of the bubble. */
export function calloutTip(o: SceneObject): Pt {
  const x = Math.min(o.x, o.x + o.w), y = Math.min(o.y, o.y + o.h);
  const w = Math.abs(o.w), h = Math.abs(o.h);
  return { x: o.tx ?? x + w * 0.18, y: o.ty ?? y + h + Math.max(46, h * 0.55) };
}

/**
 * Callout tail geometry: the tip, the two base points on the side of the bubble
 * that faces the tip, and a fill patch that hides the bubble's outline where
 * the tail joins it. Returns null when the tip is inside the bubble.
 */
export function calloutTail(o: SceneObject) {
  const x = Math.min(o.x, o.x + o.w), y = Math.min(o.y, o.y + o.h);
  const w = Math.abs(o.w), h = Math.abs(o.h);
  const tip = calloutTip(o);
  if (tip.x > x && tip.x < x + w && tip.y > y && tip.y < y + h) return null;
  const cx = x + w / 2, cy = y + h / 2;
  const nx = (tip.x - cx) / (w / 2), ny = (tip.y - cy) / (h / 2);
  const r = 12;
  const inset = Math.max(2, o.strokeWidth);
  let b1: Pt, b2: Pt, in1: Pt, in2: Pt;
  if (Math.abs(ny) >= Math.abs(nx)) {
    const bw = Math.max(16, Math.min(46, w * 0.24));
    const bx = Math.max(x + r + bw / 2, Math.min(x + w - r - bw / 2, tip.x));
    const sy = ny > 0 ? y + h : y;
    const d = ny > 0 ? -inset : inset;
    b1 = { x: bx - bw / 2, y: sy }; b2 = { x: bx + bw / 2, y: sy };
    in1 = { x: b1.x, y: sy + d }; in2 = { x: b2.x, y: sy + d };
  } else {
    const bh = Math.max(16, Math.min(46, h * 0.34));
    const by = Math.max(y + r + bh / 2, Math.min(y + h - r - bh / 2, tip.y));
    const sx = nx > 0 ? x + w : x;
    const d = nx > 0 ? -inset : inset;
    b1 = { x: sx, y: by - bh / 2 }; b2 = { x: sx, y: by + bh / 2 };
    in1 = { x: sx + d, y: b1.y }; in2 = { x: sx + d, y: b2.y };
  }
  return { tip, b1, b2, patch: [in1, b1, tip, b2, in2] };
}

export function hexWithAlpha(hex: string, alpha: number) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const gg = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${gg},${b},${alpha})`;
}

export function objectBounds(o: SceneObject) {
  return {
    x: Math.min(o.x, o.x + o.w),
    y: Math.min(o.y, o.y + o.h),
    w: Math.abs(o.w),
    h: Math.abs(o.h),
  };
}
