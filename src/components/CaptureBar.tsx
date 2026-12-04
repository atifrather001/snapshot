import { Icon } from "./Icons";

// The capture buttons on the main screens: one click starts the capture
// straight away (no picker in between). The chevron opens the full picker.
const DIRECT = [
  { id: "region", label: "Region", icon: Icon.region, title: "Drag around any area" },
  { id: "all-in-one", label: "All-in-One", icon: Icon.allInOne, title: "Drag an area, or click for the whole screen" },
  { id: "scrolling", label: "Scrolling", icon: Icon.scrolling, title: "Capture a long page by scrolling it" },
  { id: "text", label: "Grab Text", icon: Icon.grabText, title: "Copy the text in an area" },
];

export default function CaptureBar({ onCapture, className = "", modes }: { onCapture(mode: string): void; className?: string; modes?: string[] }) {
  return (
    <div className={`capture-switch ${className}`} role="toolbar" aria-label="Capture">
      {DIRECT.filter((m) => !modes || modes.includes(m.id)).map((m) => (
        <button key={m.id} onClick={() => onCapture(m.id)} title={m.title}>
          <m.icon size={16} /><span>{m.label}</span>
        </button>
      ))}
      <button className="more" onClick={() => onCapture("choose")} title="More capture types"><Icon.chevron size={14} /></button>
    </div>
  );
}
