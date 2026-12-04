import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { logout } from "../actions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  const nav = [
    ["/", "Tech packs"],
    ...(can(u.role, "upload") ? [["/upload", "Upload"]] : []),
    ...(can(u.role, "viewAudit") ? [["/audit", "Audit log"]] : []),
    ...(can(u.role, "manageUsers") ? [["/team", "Team"]] : []),
  ];
  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-edge bg-white p-4 md:w-56 md:shrink-0 md:border-b-0 md:border-r">
        <Link href="/" className="block text-lg font-semibold">MerchAI <span className="text-accent">360</span></Link>
        <p className="mb-3 truncate text-xs text-slate-500">{u.org.name}</p>
        <nav className="flex flex-wrap gap-1 md:flex-col">{nav.map(([h, l]) => <Link key={h} href={h} className="rounded-lg px-3 py-1.5 text-sm font-medium hover:bg-slate-100">{l}</Link>)}</nav>
        <form action={logout} className="mt-3 flex items-center justify-between gap-2 border-t border-edge pt-3 md:block md:space-y-2">
          <div className="text-xs"><div className="font-medium">{u.name}</div><div className="text-slate-500">{u.role}</div></div>
          <button className="btn">Sign out</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}
