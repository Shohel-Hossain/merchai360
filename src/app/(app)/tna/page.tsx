import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, iso, today } from "@/lib/dates";
import { riskOf } from "@/lib/tna";
import { pretty } from "@/lib/resources";
import { Badge, Table } from "@/components/ui";

export default async function Calendar({ searchParams }: { searchParams: Promise<{ month?: string; owner?: string }> }) {
  const u = await requireUser(), sp = await searchParams, now = today();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.month ?? "") ? sp.month! : iso(now).slice(0, 7);
  const first = new Date(`${month}-01T00:00:00Z`), start = addDays(first, -first.getUTCDay());
  const shift = (n: number) => iso(new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + n, 1))).slice(0, 7);
  const [orders, users] = await Promise.all([db.order.findMany({ where: { orgId: u.orgId }, include: { tna: true, buyer: true }, orderBy: { shipmentDate: "asc" } }), db.user.findMany({ where: { orgId: u.orgId } })]);
  const acts = orders.filter((o) => o.status !== "CANCELLED").flatMap((o) => o.tna.filter((a) => !sp.owner || a.ownerId === sp.owner).map((a) => ({ a, o, ...riskOf(a, o.tna, now) })));
  const critical = acts.filter((x) => x.risk === "OVERDUE" || x.risk === "AT_RISK" || x.risk === "DUE_SOON").sort((a, b) => a.a.planned.getTime() - b.a.planned.getTime());
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="page-title text-2xl font-semibold">TNA calendar</h1><Link className="btn" href="/tna/templates">Templates</Link></div>
    <div className="flex flex-wrap items-center gap-2"><Link className="btn" href={`?month=${shift(-1)}&owner=${sp.owner ?? ""}`}>←</Link><b>{first.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</b><Link className="btn" href={`?month=${shift(1)}&owner=${sp.owner ?? ""}`}>→</Link>
      <form className="flex gap-2"><input type="hidden" name="month" value={month} /><select className="input w-48" name="owner" aria-label="Responsible person" defaultValue={sp.owner ?? ""}><option value="">Everyone</option>{users.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select><button className="btn">Filter</button></form></div>
    <div className="card overflow-x-auto"><div className="grid min-w-[44rem] grid-cols-7 text-xs">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="bg-slate-50 p-1.5 font-semibold">{d}</div>)}
      {Array.from({ length: 42 }, (_, i) => addDays(start, i)).map((d) => <div key={iso(d)} className={`min-h-20 border-t border-r border-edge p-1 ${iso(d).startsWith(month) ? "" : "bg-slate-50 text-slate-400"} ${iso(d) === iso(now) ? "ring-2 ring-inset ring-accent" : ""}`}><div>{d.getUTCDate()}</div>
        {acts.filter((x) => iso(x.a.planned) === iso(d)).slice(0, 4).map((x) => <Link key={x.a.id} href={`/tna/${x.o.id}`} title={`${x.o.internalNo}: ${x.a.name}`} className={`mt-0.5 block truncate rounded px-1 ${x.risk === "OVERDUE" ? "bg-red-100 text-red-800" : x.risk === "DONE" || x.risk === "LATE_DONE" ? "bg-emerald-100 text-emerald-800" : x.risk === "ON_TRACK" ? "bg-indigo-50" : "bg-amber-100 text-amber-900"}`}>{x.o.internalNo}: {x.a.name}</Link>)}
        {acts.filter((x) => iso(x.a.planned) === iso(d)).length > 4 && <div>+{acts.filter((x) => iso(x.a.planned) === iso(d)).length - 4} more</div>}</div>)}</div></div>
    <h2 className="font-semibold">Delay alerts (rule-based)</h2>
    <Table head={["Order", "Activity", "Planned", "Alert", "Reason"]} empty="No critical activities.">{critical.slice(0, 50).map((x) => <tr key={x.a.id}><td><Link className="text-accent" href={`/tna/${x.o.id}`}>{x.o.internalNo}</Link></td><td>{x.a.name}</td><td>{iso(x.a.planned)}</td><td><Badge value={x.risk}>{pretty(x.risk)}</Badge></td><td>{x.why}</td></tr>)}</Table>
    <h2 className="font-semibold">Orders</h2>
    <Table head={["Order", "Buyer", "Shipment", "Progress"]} empty="Create an order first.">{orders.map((o) => <tr key={o.id}><td><Link className="text-accent" href={`/tna/${o.id}`}>{o.internalNo}</Link></td><td>{o.buyer.name}</td><td>{iso(o.shipmentDate)}</td><td>{o.tna.length ? `${o.tna.filter((a) => a.status === "DONE").length} / ${o.tna.length} done` : "No calendar yet"}</td></tr>)}</Table>
  </div>;
}
