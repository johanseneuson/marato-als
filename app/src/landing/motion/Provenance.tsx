import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { fill } from "../../i18n";
import { useS } from "../strings";
import type { Prov } from "../sources";

/**
 * A number you can hover, focus or tap to see where it came from.
 * Popover opens on hover (fine pointers), focus, or click; Escape or a click outside closes it.
 */
export default function Provenance({ prov, children, label }: { prov: Prov; children: ReactNode; label: string }) {
  const s = useS();
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); setPinned(false); } };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) { setOpen(false); setPinned(false); }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open]);

  const fine = typeof window !== "undefined" && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  return (
    <span className="lp-prov" ref={wrap}
      onMouseEnter={() => fine && setOpen(true)}
      onMouseLeave={() => fine && !pinned && setOpen(false)}>
      <button type="button" className="lp-prov-btn" aria-expanded={open} aria-controls={id}
        aria-label={`${label}. ${fill(s("showSource"), { what: label })}`}
        onFocus={() => setOpen(true)}
        onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget as Node) && !pinned) setOpen(false); }}
        onClick={() => { setPinned((p) => !p || !open); setOpen((o) => (fine ? true : !o)); }}>
        {children}
      </button>
      <span id={id} role="note" className="lp-pop" data-open={open || undefined}>
        <span className="lp-pop-row"><b>{s("provSource")}</b><code>{prov.file}</code></span>
        <span className="lp-pop-row"><b>{s("provData")}</b>
          {prov.data === "real" ? s("provReal") : <span className="lp-synth">{s("synthetic")}</span>}</span>
        {prov.rows && <span className="lp-pop-row"><b>{s("provRows")}</b>{prov.rows}</span>}
        <span className="lp-pop-row"><b>{s("provCmd")}</b><code>{prov.cmd}</code></span>
      </span>
    </span>
  );
}
