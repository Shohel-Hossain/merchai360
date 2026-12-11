"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const MAIN: [string, string, string][] = [["/dashboard", "Home", "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"], ["/orders", "Orders", "M5 4h14v16H5zM9 9h6M9 13h6"], ["/costing", "Costing", "M12 3v18M16 7c0-2-8-2-8 1s8 2 8 5-8 3-8 1"], ["/techpacks", "Tech pack", "M7 3h8l4 4v14H7zM15 3v4h4"]];
/** Phone navigation: four main places and a More sheet with every page. The desktop sidebar is hidden on phones. */
export function MobileNav({ items, children }: { items: [string, string][]; children?: React.ReactNode }) {
  const p = usePathname(), [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [p]);
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false); addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const on = (h: string) => p.startsWith(h) || (h === "/techpacks" && (p.startsWith("/versions") || p === "/upload"));
  const Ico = ({ d }: { d: string }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
  return <div className="md:hidden">
    {open && <div className="fixed inset-0 z-40 bg-slate-900/40" onClick={() => setOpen(false)} aria-hidden="true" />}
    {open && <div role="dialog" aria-label="All pages" className="fixed inset-x-0 bottom-16 z-50 max-h-[70vh] overflow-y-auto rounded-t-2xl border border-edge bg-white p-3 shadow-2xl">
      <div className="grid grid-cols-3 gap-2"><Link href="/" className="flex min-h-12 items-center justify-center rounded-lg border border-edge px-2 py-2 text-center text-sm font-medium">Home page</Link>{items.map(([h, l]) => <Link key={h} href={h} aria-current={on(h) ? "page" : undefined} className={`flex min-h-12 items-center justify-center rounded-lg border px-2 py-2 text-center text-sm font-medium ${on(h) ? "border-accent bg-indigo-50 text-accent" : "border-edge"}`}>{l}</Link>)}</div>
      <div className="mt-3 border-t border-edge pt-3">{children}</div>
    </div>}
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-50 flex border-t border-edge bg-white pb-[env(safe-area-inset-bottom)]">
      {MAIN.map(([h, l, d]) => <Link key={h} href={h} aria-current={on(h) ? "page" : undefined} className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${on(h) ? "text-accent" : "text-slate-500"}`}><Ico d={d} />{l}</Link>)}
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${open ? "text-accent" : "text-slate-500"}`}><Ico d="M4 7h16M4 12h16M4 17h16" />More</button>
    </nav>
  </div>;
}
