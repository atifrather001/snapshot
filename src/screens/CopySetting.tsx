import { useEffect, useState } from "react";

// Settings → After capture: copy each new capture to the clipboard (on by default).
export default function CopySetting() {
  const api = window.snapshot;
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { void api?.getCopyAfterCapture?.().then(setOn); }, [api]);
  if (!api?.setCopyAfterCapture || on === null) return null;
  return (
    <>
      <div className="section-label">After capture</div>
      <label className="toggle-row">
        <span>
          <strong>Copy to clipboard</strong>
          <small>Every new capture is ready to paste, no need to press Copy.</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={on}
          onChange={async (e) => { setOn(await api.setCopyAfterCapture!(e.target.checked)); }}
        />
      </label>
    </>
  );
}
