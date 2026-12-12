"use client";
import { useRef, useState } from "react";

const TABS = [
  { id: "dashboard", label: "Dashboard", src: "/shots/dashboard-desktop.webp", alt: "The dashboard: a morning summary, quick actions and a list of urgent tasks", note: "What to do first, and which orders are red, amber or on track." },
  { id: "techpack", label: "Tech pack", src: "/shots/tech-pack.webp", alt: "A tech pack under review: each specification with its source page and a Confirm button", note: "Every specification shows the page it came from and waits for you to confirm it." },
  { id: "costing", label: "Costing", src: "/shots/costing.webp", alt: "A costing sheet with fabric lines, a summary of costs and a buyer quotation form", note: "Versioned costing, with a buyer quotation that carries no costs." },
  { id: "tna", label: "TNA calendar", src: "/shots/tna-calendar.webp", alt: "The time and action calendar for open orders", note: "Every step counted back from the shipment date." },
] as const;

/** Product tour. Arrow keys move between tabs; only the shown picture loads first. */
export function ProductTabs() {
  const [i, setI] = useState(0), refs = useRef<(HTMLButtonElement | null)[]>([]);
  const go = (n: number) => { const k = (n + TABS.length) % TABS.length; setI(k); refs.current[k]?.focus(); };
  const t = TABS[i];
  return <div>
    <div role="tablist" aria-label="Product tour" className="w-tabs" onKeyDown={(e) => { if (e.key === "ArrowRight") go(i + 1); if (e.key === "ArrowLeft") go(i - 1); }}>
      {TABS.map((x, n) => <button key={x.id} ref={(el) => { refs.current[n] = el; }} role="tab" id={`tab-${x.id}`} aria-selected={n === i} aria-controls="tour-panel" tabIndex={n === i ? 0 : -1} onClick={() => setI(n)}>{x.label}</button>)}
    </div>
    <figure id="tour-panel" role="tabpanel" aria-labelledby={`tab-${t.id}`} className="w-browser">
      <div className="w-bar" aria-hidden="true"><i /><i /><i /></div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img key={t.id} src={t.src} width={1440} height={900} alt={t.alt} className="w-shot" />
    </figure>
    <p className="w-note">{t.note}</p>
  </div>;
}
