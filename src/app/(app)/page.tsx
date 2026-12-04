import Link from "next/link";
import Decimal from "decimal.js";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { addDays, iso, today } from "@/lib/dates";
import { riskOf } from "@/lib/tna";
import { orderValue } from "@/lib/order";
import { convert, type OrgSettings } from "@/lib/fx";
import { alerts, buildReport, moneyByCurrency } from "@/lib/reports";
import { pretty } from "@/lib/resources";
import { Badge, Table } from "@/components/ui";
import { Bars } from "@/components/charts";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ buyerId?: string }> }) {
  const u = await requireUser(), now = today(), buyerId = (await searchParams).buyerId || undefined, org = { orgId: u.orgId };
  const settings = u.org.settings as OrgSettings, base = settings.base || "USD";
  const [orders, buyers, samples, bookings, costPending, techPending, list, profit] = await Promise.all([
    db.order.findMany({ where: { ...org, ...(buyerId ? { buyerId } : {}) }, include: { buyer: true, tna: true }, orderBy: { shipmentDate: "asc" } }),
    db.buyer.findMany({ where: org }), db.sample.findMany({ where: { ...org, ...(buyerId ? { order: { buyerId } } : {}) } }),
    db.booking.findMany({ where: { ...org, status: { not: "CANCELLED" }, ...(buyerId ? { order: { buyerId } } : {}) } }),
    db.costVersion.count({ where: { status: "SUBMITTED", sheet: org } }), db.techPackVersion.count({ where: { status: "REVIEW", techPack: org } }),
    alerts(u.orgId, u.id), buildReport("profitability", u.orgId, { buyerId }),
  ]);
  const running = orders.filter((o) => ["NEW", "CONFIRMED", "IN_PRODUCTION"].includes(o.status));
  const acts = running.flatMap((o) => o.tna.map((a) => ({ a, o, ...riskOf(a, o.tna, now) })));
  const progress = (types: string[]) => { const l = bookings.filter((b) => types.includes(b.materialType)); return l.length ? `${l.filter((b) => b.status !== "REQUISITION").length} / ${l.length} booked` : "none"; };
  const stats: [string, string | number, string][] = [
    ["Running orders", running.length, "/orders"], ["New purchase orders", orders.filter((o) => o.status === "NEW").length, "/orders?status=NEW"],
    ["Pending costing approvals", costPending, "/reports/approvals"], ["Pending buyer approvals", samples.filter((s) => s.status === "SUBMITTED").length, "/samples?status=SUBMITTED"],
    ["Tech packs in review", techPending, "/techpacks"], ["Samples in development", samples.filter((s) => ["REQUESTED", "IN_PROGRESS", "REJECTED"].includes(s.status)).length, "/samples"],
    ["Fabric & yarn booking", progress(["FABRIC", "YARN"]), "/fabric-trims"], ["Trims & accessories booking", progress(["TRIM", "ACCESSORY", "PACKAGING"]), "/fabric-trims"],
    ["Shipments in 30 days", running.filter((o) => o.shipmentDate <= addDays(now, 30)).length, "/reports/shipment"], ["Critical TNA activities", acts.filter((x) => x.risk === "AT_RISK" || x.risk === "DUE_SOON").length, "/tna"],
    ["Overdue tasks", acts.filter((x) => x.risk === "OVERDUE").length, "/tna"], ["Open order value", moneyByCurrency(running), "/reports/order-status"],
  ];
  const months = Array.from({ length: 12 }, (_, i) => iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1))).slice(0, 7));
  let unconverted = 0;
  const value = (o: (typeof orders)[number]) => { const c = convert(orderValue(o.quantity, o.unitPrice), o.currency, settings); if (!c) unconverted++; return c ?? new Decimal(0); };
  const live = orders.filter((o) => o.status !== "CANCELLED");
  const monthly = months.map((m) => ({ label: m.slice(2), value: live.filter((o) => iso(o.shipmentDate).startsWith(m)).reduce((a, o) => a.add(value(o)), new Decimal(0)).toDecimalPlaces(0).toNumber() }));
  const byBuyer = buyers.map((b) => ({ label: b.name.slice(0, 14), value: live.filter((o) => o.buyerId === b.id).reduce((a, o) => a + o.quantity, 0) })).filter((x) => x.value).sort((a, b) => b.value - a.value).slice(0, 8);
  const prod = ["NEW", "CONFIRMED", "IN_PRODUCTION", "SHIPPED", "CLOSED"].map((s) => ({ label: pretty(s), value: orders.filter((o) => o.status === s).length }));
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-semibold">Dashboard</h1><form className="flex gap-2"><select className="input w-52" name="buyerId" aria-label="Buyer filter" defaultValue={buyerId ?? ""}><option value="">All buyers</option>{buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select><button className="btn">Filter</button></form></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([l, n, h]) => <Link key={l} href={h} className="card p-3 hover:border-accent"><div className="text-xl font-semibold">{n}</div><div className="text-xs text-slate-500">{l}</div></Link>)}</div>
    <div className="grid gap-3 xl:grid-cols-3">
      <section className="card p-3"><h2 className="font-semibold">Monthly order value ({base}, by shipment month)</h2><Bars data={monthly.some((m) => m.value) ? monthly : []} name={base} />{unconverted > 0 && <p className="text-xs text-amber-700">Some orders are left out: add exchange rates in Settings.</p>}</section>
      <section className="card p-3"><h2 className="font-semibold">Pieces by buyer</h2><Bars data={byBuyer} name="pieces" /></section>
      <section className="card p-3"><h2 className="font-semibold">Production progress (orders by status)</h2><Bars data={orders.length ? prod : []} name="orders" /></section>
    </div>
    <h2 className="font-semibold">Upcoming shipments</h2><Table head={["Order", "Buyer", "Quantity", "Shipment", "TNA done", "Status"]} empty="No running orders.">{running.slice(0, 8).map((o) => <tr key={o.id}><td><Link className="text-accent" href={`/orders/${o.id}`}>{o.internalNo}</Link></td><td>{o.buyer.name}</td><td>{o.quantity.toLocaleString("en-US")}</td><td className={o.shipmentDate < now ? "text-red-700" : ""}>{iso(o.shipmentDate)}</td><td>{o.tna.length ? `${Math.round((o.tna.filter((a) => a.status === "DONE").length / o.tna.length) * 100)}%` : "—"}</td><td><Badge value={o.status}>{pretty(o.status)}</Badge></td></tr>)}</Table>
    <h2 className="font-semibold">Order profitability</h2><Table head={["Order", "Style", "Unit price", "Currency", "Profit / pc", "Total profit", "Margin %", "Basis"]} empty="No orders.">{profit![0].rows.slice(0, 8).map((r, i) => <tr key={i}>{[0, 1, 3, 4, 6, 7, 8, 9].map((c) => <td key={c}>{r[c] ?? "—"}</td>)}</tr>)}</Table>
    <h2 className="font-semibold">Needs attention</h2><Table head={["Level", "Item"]} empty="Nothing urgent.">{list.slice(0, 8).map((a, i) => <tr key={i}><td><Badge value={a.level} /></td><td><Link className="hover:underline" href={a.href}>{a.text}</Link></td></tr>)}</Table>
  </div>;
}
