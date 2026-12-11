import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { alertCount } from "@/lib/reports";
import { Palette } from "@/components/palette";
import { NavLinks } from "@/components/nav";
import { MobileNav } from "@/components/mobile-nav";
import { Logo } from "@/components/brand";
import { logout } from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const NAV: [string, string][] = [["/dashboard", "Dashboard"], ["/copilot", "AI Copilot"], ["/costing", "Costing"], ["/consumption", "Consumption"], ["/techpacks", "Tech Pack"], ["/bom", "BOM"], ["/orders", "Orders"], ["/production", "Production"], ["/inspections", "Inspection"], ["/shipment-docs", "Shipping Docs"], ["/lcs", "LC"], ["/tna", "TNA Calendar"], ["/samples", "Samples"], ["/fabric-trims", "Fabric & Trims"], ["/email", "Email Studio"], ["/excel", "Excel Assistant"], ["/reports", "Reports"], ["/documents", "Documents"], ["/buyers", "Buyers & Suppliers"], ["/settings", "Settings"]];
const QUICK: [string, string][] = [["New order", "/orders/new"], ["Import orders", "/import-orders"], ["New buyer", "/buyers/new"], ["New supplier", "/suppliers/new"], ["New sample", "/samples/new"], ["Upload tech pack", "/upload"], ["New booking", "/bookings/new"], ["Production entry", "/production"], ["New inspection", "/inspections"], ["New LC", "/lcs/new"]];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  const count = await alertCount(u.orgId, u.id);
  // Read-only users do not see the workspaces that create content, or the quick actions.
  const hidden = can(u.role, "edit") ? [] : ["/copilot", "/email", "/excel"];
  const nav = NAV.filter(([h]) => !hidden.includes(h));
  const quick = can(u.role, "edit") ? QUICK.filter(([, h]) => h !== "/upload" || can(u.role, "upload")) : [];
  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden border-b border-white/10 p-3 text-slate-200 md:sticky md:top-0 md:block md:h-screen md:w-52 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r-0 side">
        <Link href="/" title="Home page" className="block px-1 py-1 text-white"><Logo size={30} /></Link>
        <Link href="/" className="mb-1 block rounded-lg px-2 py-1.5 text-sm text-slate-300 hover:bg-white/10 hover:text-white">Home page</Link>
        <p className="mb-3 truncate px-2 text-xs text-slate-400">{u.org.name}</p>
        <NavLinks items={nav} />
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex flex-wrap items-center gap-2 border-b border-edge bg-white px-3 py-2 md:static md:px-8">
          <Link href="/" className="mr-auto md:hidden" aria-label="Home page"><Logo size={30} /></Link>
          <form action="/search" className="order-last w-full md:order-none md:min-w-40 md:max-w-md md:flex-1 md:w-auto"><input className="input" name="q" placeholder="Search everything" aria-label="Global search" /></form>
          <div className="hidden md:block"><Palette items={[...nav.map(([h, l]) => [l, h] as [string, string]), ...quick]} /></div>
          {quick.length > 0 && <details className="relative"><summary className="btn list-none">+ Quick</summary><div className="card absolute right-0 z-20 mt-1 w-44 p-1 shadow-lg">{quick.map(([l, h]) => <a key={h} href={h} className="block rounded px-3 py-1.5 text-sm hover:bg-slate-100">{l}</a>)}</div></details>}
          <Link href="/notifications" className="btn" aria-label={`${count} notifications`}>Alerts{count > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-xs text-white">{count}</span>}</Link>
          <form action={logout} className="ml-auto hidden items-center gap-2 md:flex"><Link href="/settings" className="text-right text-xs"><div className="font-medium">{u.name}</div><div className="text-slate-500">{u.role}</div></Link><button className="btn">Sign out</button></form>
        </header>
        {u.role === "GUEST" && <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900 md:px-8">Guest mode: a shared space, so anyone can see and change what you enter here. This includes uploaded files and AI chats. Do not use real buyer or company data. Uploads and AI have daily limits.</p>}
        <main className="p-3 pb-24 sm:p-4 sm:pb-24 md:p-8">{children}</main>
        <MobileNav items={nav}><form action={logout} className="flex items-center justify-between gap-2"><Link href="/settings" className="text-sm"><b>{u.name}</b> <span className="text-slate-500">{u.role}</span></Link><button className="btn">Sign out</button></form></MobileNav>
      </div>
    </div>
  );
}
