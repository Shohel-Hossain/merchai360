"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
type Hit = { label: string; href: string };
export function Palette({ items }: { items: [string, string][] }) {
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [hits, setHits] = useState<Hit[]>([]), [i, setI] = useState(0);
  const router = useRouter();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  useEffect(() => {
    setI(0); if (q.trim().length < 2) return setHits([]);
    const c = new AbortController(), t = setTimeout(() => fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: c.signal }).then((r) => r.json()).then(setHits).catch(() => {}), 200);
    return () => { clearTimeout(t); c.abort(); };
  }, [q]);
  const all = [...items.filter(([l]) => l.toLowerCase().includes(q.toLowerCase())).map(([label, href]) => ({ label, href })), ...hits];
  const go = (h?: Hit) => { if (!h) return; setOpen(false); setQ(""); router.push(h.href); };
  return <>
    <button type="button" className="btn" onClick={() => setOpen(true)}>Commands <kbd className="ml-1 text-xs text-slate-400">Ctrl K</kbd></button>
    {open && <div className="fixed inset-0 z-50 bg-slate-900/40 p-4" onClick={() => setOpen(false)}>
      <div role="dialog" aria-label="Command palette" className="card mx-auto mt-16 max-w-lg p-2 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <input autoFocus className="input" placeholder="Type a command or search records" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setI(Math.min(i + 1, all.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setI(Math.max(i - 1, 0)); } if (e.key === "Enter") go(all[i]); }} />
        <ul className="mt-2 max-h-80 overflow-y-auto">{all.map((h, n) => <li key={h.href + n}><button className={`w-full rounded px-3 py-1.5 text-left text-sm ${n === i ? "bg-indigo-50 text-accent" : ""}`} onMouseEnter={() => setI(n)} onClick={() => go(h)}>{h.label}</button></li>)}{!all.length && <li className="p-3 text-sm text-slate-500">Nothing found.</li>}</ul>
      </div></div>}
  </>;
}
