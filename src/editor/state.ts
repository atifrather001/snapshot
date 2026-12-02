import type { EditorDoc, SceneObject, ToolId } from "../lib/types";
import { getStamp } from "./stamps";

export interface EditorState {
  doc: EditorDoc;
  tool: ToolId;
  selectedId: string | null;
  editingTextId: string | null;
  zoom: number;
  past: EditorDoc[];
  future: EditorDoc[];
  toast: string | null;
  droppedId: string | null; // last object dropped in by a tool click; drives the pop-in animation
}

export type Action =
  | { type: "tool"; tool: ToolId }
  | { type: "add"; object: SceneObject }
  | { type: "drop"; object: SceneObject }
  | { type: "bake"; image: string; add?: SceneObject }
  | { type: "update"; id: string; patch: Partial<SceneObject>; commit?: boolean }
  | { type: "delete"; id: string }
  | { type: "select"; id: string | null }
  | { type: "editText"; id: string | null }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "zoom"; zoom: number }
  | { type: "toast"; message: string | null }
  | { type: "doc"; doc: EditorDoc; push?: boolean }
  | { type: "load"; doc: EditorDoc };

// Tools that drop a ready-made annotation onto the capture when clicked.
export const DROP_TOOLS: ToolId[] = ["arrow", "line", "text", "highlight", "callout"];

export const HIGHLIGHT_YELLOW = "#FFD60A";

/** A default annotation for a drop tool, centred on (cx, cy) in document pixels. */
export function makeDropObject(tool: ToolId, cx: number, cy: number, doc: { width: number; height: number }, defaults: Partial<SceneObject>): SceneObject {
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  if (tool === "arrow" || tool === "line") {
    // Starts top-left and points down to the right.
    const len = clamp(Math.min(doc.width, doc.height) * 0.28, 120, 360);
    const dx = len * 0.82, dy = len * 0.5;
    return makeObject(tool, cx - dx / 2, cy - dy / 2, dx, dy, defaults);
  }
  if (tool === "highlight") {
    const w = clamp(doc.width * 0.24, 160, 420);
    const h = clamp(w * 0.16, 34, 64);
    const o = makeObject("highlight", cx - w / 2, cy - h / 2, w, h, defaults);
    o.color = defaults.color ?? HIGHLIGHT_YELLOW; o.fill = o.color; o.opacity = defaults.opacity ?? 100;
    return o;
  }
  if (tool === "stamp") {
    const def = getStamp(defaults.stamp);
    const h = clamp(Math.min(doc.width, doc.height) * 0.09, 52, 120);
    const w = h * (def.vw / def.vh);
    const o = makeObject("stamp", cx - w / 2, cy - h / 2, w, h, defaults);
    o.stamp = def.id;
    o.color = defaults.color ?? "#1F7AE0";
    return o;
  }
  if (tool === "callout") {
    const w = clamp(doc.width * 0.2, 200, 340);
    const h = Math.round(w * 0.42);
    const o = makeObject("callout", cx - w / 2, cy - h / 2, w, h, defaults);
    // Tail points down and to the left of the bubble; drag its tip anywhere.
    o.tx = o.x + w * 0.18;
    o.ty = o.y + h + Math.max(46, h * 0.55);
    o.shape = "rounded";
    o.fill = defaults.fill && defaults.fill !== "transparent" ? defaults.fill : "#FFFFFF";
    o.strokeWidth = Math.min(o.strokeWidth, 4);
    o.text = "Text";
    o.fontSize = Math.round(28 * (defaults.fontSize ?? 34) / 34);
    return o;
  }
  // text
  const fontSize = defaults.fontSize ?? 34;
  const o = makeObject("text", 0, 0, 260, fontSize * 1.4, defaults);
  o.x = cx - o.w / 2; o.y = cy - o.h / 2;
  o.text = "Text";
  o.fontSize = fontSize;
  o.color = defaults.color ?? "#1F242B";
  return o;
}

export const uid = () => Math.random().toString(36).slice(2, 10);

export function makeObject(tool: ToolId, x: number, y: number, w: number, h: number, defaults: Partial<SceneObject>): SceneObject {
  return {
    id: uid(),
    tool,
    x, y, w, h,
    color: "#1F7AE0",
    fill: "#FFFFFF",
    strokeWidth: 6,
    opacity: 100,
    rotation: 0,
    shadow: false,
    ...defaults,
  };
}

export function initialState(doc: EditorDoc): EditorState {
  return { doc, tool: "move", selectedId: null, editingTextId: null, zoom: 1, past: [], future: [], toast: null, droppedId: null };
}

function withDoc(state: EditorState, doc: EditorDoc, commit = true): EditorState {
  if (!commit) return { ...state, doc };
  return { ...state, doc, past: [...state.past.slice(-49), state.doc], future: [] };
}

export function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case "tool":
      return { ...state, tool: action.tool, selectedId: action.tool === "move" ? state.selectedId : null, editingTextId: null };
    case "add": {
      const doc = { ...state.doc, objects: [...state.doc.objects, action.object] };
      // Drop tools stay active after drawing, so the next drag draws another.
      const tool = DROP_TOOLS.includes(action.object.tool) ? state.tool : "move";
      return { ...withDoc(state, doc), selectedId: action.object.id, tool };
    }
    case "bake": {
      // Selection tool edits: new pixels (and maybe a lifted patch) as one undo step.
      // Patches are part of the picture, so they sit under every annotation.
      const objects = action.add ? [action.add, ...state.doc.objects] : state.doc.objects;
      const doc = { ...state.doc, image: action.image, objects };
      return { ...withDoc(state, doc), selectedId: action.add ? action.add.id : state.selectedId };
    }
    case "drop": {
      const doc = { ...state.doc, objects: [...state.doc.objects, action.object] };
      return { ...withDoc(state, doc), selectedId: action.object.id, tool: action.object.tool, droppedId: action.object.id };
    }
    case "update": {
      const doc = {
        ...state.doc,
        objects: state.doc.objects.map((o) => (o.id === action.id ? { ...o, ...action.patch } : o)),
      };
      return withDoc(state, doc, action.commit !== false);
    }
    case "delete": {
      const doc = { ...state.doc, objects: state.doc.objects.filter((o) => o.id !== action.id) };
      return { ...withDoc(state, doc), selectedId: null, editingTextId: null };
    }
    case "select":
      return { ...state, selectedId: action.id, editingTextId: null, droppedId: null };
    case "editText":
      return { ...state, editingTextId: action.id };
    case "undo": {
      if (!state.past.length) return state;
      const prev = state.past[state.past.length - 1];
      return { ...state, doc: prev, past: state.past.slice(0, -1), future: [state.doc, ...state.future], selectedId: null, editingTextId: null };
    }
    case "redo": {
      if (!state.future.length) return state;
      const next = state.future[0];
      return { ...state, doc: next, future: state.future.slice(1), past: [...state.past, state.doc], selectedId: null };
    }
    case "zoom":
      return { ...state, zoom: Math.min(4, Math.max(0.25, action.zoom)) };
    case "toast":
      return { ...state, toast: action.message };
    case "doc":
      return withDoc(state, action.doc, action.push !== false);
    case "load":
      return initialState(action.doc);
    default:
      return state;
  }
}

export const TOOL_META: { id: ToolId; label: string; hint: string; group: number; desc: string }[] = [
  { id: "move", label: "Move", hint: "V", group: 0, desc: "Select and move objects" },
  { id: "select", label: "Selection", hint: "G", group: 0, desc: "Drag over part of the capture to fill, delete, move or copy it" },
  { id: "arrow", label: "Arrow", hint: "A", group: 1, desc: "Click to add an arrow, then drag its ends into place" },
  { id: "line", label: "Line", hint: "L", group: 1, desc: "Click to add a line, then drag its ends into place" },
  { id: "shape", label: "Shape", hint: "R", group: 1, desc: "Drag to draw a rectangle or outline" },
  { id: "callout", label: "Callout", hint: "C", group: 1, desc: "Click to add a speech bubble and type. Drag the orange dot or the pointer to aim it" },
  { id: "text", label: "Text box", hint: "T", group: 1, desc: "Click to add a text box, then type" },
  { id: "step", label: "Step", hint: "N", group: 1, desc: "Drop numbered step markers" },
  { id: "blur", label: "Blur", hint: "B", group: 2, desc: "Hide sensitive details" },
  { id: "highlight", label: "Highlight", hint: "H", group: 2, desc: "Drag over an area to highlight it in color" },
  { id: "spotlight", label: "Spotlight", hint: "S", group: 2, desc: "Dim everything except one area" },
  { id: "magnify", label: "Magnify", hint: "M", group: 2, desc: "Zoom in on a detail" },
  { id: "cutout", label: "Cut Out", hint: "X", group: 2, desc: "Remove a strip of the image" },
  { id: "fill", label: "Fill", hint: "F", group: 2, desc: "Fill an area with a solid color" },
  { id: "stamp", label: "Stamp", hint: "P", group: 2, desc: "Pick a stamp on the right to drop it: ticks, numbers, signs, arrows, faces, labels" },
  { id: "eraser", label: "Eraser", hint: "E", group: 2, desc: "Erase annotations" },
  { id: "crop", label: "Crop", hint: "K", group: 3, desc: "Trim the image" },
  { id: "resize", label: "Resize", hint: "I", group: 3, desc: "Change the image size" },
];
