"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
export function NavLinks({ items }: { items: [string, string][] }) {
  const p = usePathname();
  const on = (h: string) => h === "/" ? p === "/" : p.startsWith(h) || (h === "/techpacks" && (p.startsWith("/versions") || p === "/upload")) || (h === "/buyers" && p.startsWith("/suppliers")) || (h === "/fabric-trims" && (p.startsWith("/bookings") || p.startsWith("/quotations")));
  return <nav className="flex gap-1 overflow-x-auto md:flex-col">{items.map(([h, l]) => <Link key={h} href={h} aria-current={on(h) ? "page" : undefined} className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${on(h) ? "bg-indigo-50 text-accent" : "hover:bg-slate-100"}`}>{l}</Link>)}</nav>;
}
