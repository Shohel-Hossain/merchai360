import Link from "next/link";
const GROUPS = [[["buyers", "Buyers"], ["suppliers", "Suppliers"]], [["fabric-trims", "Overview"], ["bookings", "Bookings & requisitions"], ["quotations", "Quotations"], ["suppliers", "Suppliers"]]];
export function SectionTabs({ current }: { current: string }) {
  const g = current === "buyers" || current === "suppliers" ? GROUPS[0] : GROUPS.find((x) => x.some((t) => t[0] === current));
  if (!g) return null;
  return <nav className="mb-4 flex gap-1 overflow-x-auto border-b border-edge">{g.map(([k, l]) => <Link key={k} href={`/${k}`} className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${k === current ? "border-accent text-accent" : "border-transparent text-slate-500"}`}>{l}</Link>)}</nav>;
}
