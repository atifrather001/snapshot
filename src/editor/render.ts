import type { EditorDoc, SceneObject } from "../lib/types";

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

function arrowHead(g: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number) {
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x - size * Math.cos(angle - 0.42), y - size * Math.sin(angle - 0.42));
  g.lineTo(x - size * Math.cos(angle + 0.42), y - size * Math.sin(angle + 0.42));
  g.closePath();
  g.fill();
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
      case "arrow": {
        const x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
        const angle = Math.atan2(y2 - y1, x2 - x1);
        g.strokeStyle = o.color;
        g.lineWidth = o.strokeWidth;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(x1, y1);
        g.lineTo(x2, y2);
        g.stroke();
        g.fillStyle = o.color;
        arrowHead(g, x2, y2, angle, Math.max(14, o.strokeWidth * 3.4));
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
        g.fillStyle = o.tool === "highlight" ? hexWithAlpha(o.color, 0.5) : o.fill;
        g.strokeStyle = o.color;
        g.lineWidth = o.tool === "highlight" || o.tool === "fill" ? 0 : o.strokeWidth;
        if (o.tool === "highlight") g.globalCompositeOperation = "multiply";
        if (o.tool === "callout") {
          roundRectPath(g, x, y, w, Math.max(12, h - 14), o.shape === "rect" ? 4 : 12);
          g.fill();
          if (o.strokeWidth) g.stroke();
          g.beginPath();
          g.moveTo(x + w * 0.16, y + h - 14);
          g.lineTo(x + w * 0.1, y + h);
          g.lineTo(x + w * 0.34, y + h - 14);
          g.closePath();
          g.fill();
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
        const cx = x + w / 2, cy = y + h / 2;
        const radius = Math.max(14, Math.min(w, h) / 2);
        g.strokeStyle = o.color;
        g.lineWidth = Math.max(4, o.strokeWidth);
        g.beginPath();
        g.arc(cx, cy, radius, 0, Math.PI * 2);
        g.stroke();
        g.beginPath();
        g.moveTo(cx - radius * 0.45, cy + radius * 0.05);
        g.lineTo(cx - radius * 0.08, cy + radius * 0.42);
        g.lineTo(cx + radius * 0.5, cy - radius * 0.38);
        g.lineWidth = Math.max(4, o.strokeWidth);
        g.stroke();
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

export const CALLOUT_TAIL = 14;

/** Where a callout's text sits: font size, lines and the bubble body box. */
export function calloutLayout(o: SceneObject) {
  const x = Math.min(o.x, o.x + o.w), y = Math.min(o.y, o.y + o.h);
  const w = Math.abs(o.w), bodyH = Math.max(12, Math.abs(o.h) - CALLOUT_TAIL);
  const fontSize = o.fontSize ?? Math.max(12, Math.min(bodyH * 0.34, 34));
  const lines = (o.text ?? "").split("\n");
  const lineH = fontSize * 1.25;
  return { x, y, w, bodyH, fontSize, lines, lineH, cx: x + w / 2, cy: y + bodyH / 2 };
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
