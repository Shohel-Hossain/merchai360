import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { alerts } from "@/lib/reports";
import { Palette } from "@/components/palette";
import { NavLinks } from "@/components/nav";
import { Logo } from "@/components/brand";
import { logout } from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const NAV: [string, string][] = [["/dashboard", "Dashboard"], ["/copilot", "AI Copilot"], ["/costing", "Costing"], ["/consumption", "Consumption"], ["/techpacks", "Tech Pack"], ["/bom", "BOM"], ["/orders", "Orders"], ["/production", "Production"], ["/inspections", "Inspection"], ["/shipment-docs", "Shipping Docs"], ["/lcs", "LC"], ["/tna", "TNA Calendar"], ["/samples", "Samples"], ["/fabric-trims", "Fabric & Trims"], ["/email", "Email Studio"], ["/excel", "Excel Assistant"], ["/reports", "Reports"], ["/documents", "Documents"], ["/buyers", "Buyers & Suppliers"], ["/settings", "Settings"]];
const QUICK: [string, string][] = [["New order", "/orders/new"], ["Import orders", "/import-orders"], ["New buyer", "/buyers/new"], ["New supplier", "/suppliers/new"], ["New sample", "/samples/new"], ["Upload tech pack", "/upload"], ["New booking", "/bookings/new"], ["Production entry", "/production"], ["New inspection", "/inspections"], ["New LC", "/lcs/new"]];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  const count = (await alerts(u.orgId, u.id)).length;
  // Read-only users do not see the workspaces that create content, or the quick actions.
  const hidden = can(u.role, "edit") ? [] : ["/copilot", "/email", "/excel"];
  const nav = NAV.filter(([h]) => !hidden.includes(h));
  const quick = can(u.role, "edit") ? QUICK.filter(([, h]) => h !== "/upload" || can(u.role, "upload")) : [];
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-edge bg-white p-3 md:sticky md:top-0 md:h-screen md:w-52 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
        <Link href="/" title="Home page" className="block px-1 py-1"><Logo size={30} /></Link>
        <p className="mb-2 truncate px-2 text-xs text-slate-500">{u.org.name}</p>
        <NavLinks items={nav} />
      </aside>
      <div className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center gap-2 border-b border-edge bg-white px-4 py-2 md:px-8">
          <form action="/search" className="min-w-40 max-w-md flex-1"><input className="input" name="q" placeholder="Search everything" aria-label="Global search" /></form>
          <Palette items={[...nav.map(([h, l]) => [l, h] as [string, string]), ...quick]} />
          {quick.length > 0 && <details className="relative"><summary className="btn list-none">+ Quick</summary><div className="card absolute right-0 z-20 mt-1 w-44 p-1 shadow-lg">{quick.map(([l, h]) => <a key={h} href={h} className="block rounded px-3 py-1.5 text-sm hover:bg-slate-100">{l}</a>)}</div></details>}
          <Link href="/notifications" className="btn" aria-label={`${count} notifications`}>Alerts{count > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs text-white">{count}</span>}</Link>
          <form action={logout} className="ml-auto flex items-center gap-2"><Link href="/settings" className="text-right text-xs"><div className="font-medium">{u.name}</div><div className="text-slate-500">{u.role}</div></Link><button className="btn">Sign out</button></form>
        </header>
        {u.role === "GUEST" && <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 md:px-8">Guest mode: a shared space, so anyone can see and change what you enter here. This includes uploaded files and AI chats. Do not use real buyer or company data. Uploads and AI have daily limits.</p>}
        <main className="p-4 md:p-8">{children}</main>
      </div>
    </div>
  );
}
