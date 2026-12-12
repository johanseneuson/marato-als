import { useId, useState, type ReactNode } from "react";

export interface AccItem { id: string; title: ReactNode; short: ReactNode; body: ReactNode; tag?: ReactNode }

/** Disclosure list: real buttons with aria-expanded; rows open with a height transition (grid 0fr -> 1fr). */
export default function Accordion({ items, initial }: { items: AccItem[]; initial?: string }) {
  const [open, setOpen] = useState<string | null>(initial ?? null);
  const base = useId();
  return (
    <ul className="lp-acc">
      {items.map((it) => {
        const on = open === it.id;
        const pid = `${base}-${it.id}`;
        return (
          <li key={it.id} className="lp-acc-item" data-open={on || undefined}>
            <h3 className="lp-acc-h">
              <button type="button" className="lp-acc-btn" aria-expanded={on} aria-controls={pid}
                onClick={() => setOpen(on ? null : it.id)}>
                <span className="lp-acc-title">{it.title}{it.tag}</span>
                <span className="lp-acc-short">{it.short}</span>
                <span className="lp-acc-icon" aria-hidden="true" />
              </button>
            </h3>
            <div id={pid} className="lp-acc-panel" role="region" aria-label={typeof it.title === "string" ? it.title : undefined}
              inert={!on}>
              <div className="lp-acc-inner">{it.body}</div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
