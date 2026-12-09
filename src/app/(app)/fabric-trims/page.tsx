import Link from "next/link";
import Decimal from "decimal.js";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { iso, today } from "@/lib/dates";
import { pretty } from "@/lib/resources";
import { SectionTabs } from "@/components/tabs";
import { Badge, Table } from "@/components/ui";
export default async function Materials() {
  const u = await requireUser(), now = today();
  const [bookings, quotes] = await Promise.all([db.booking.findMany({ where: { orgId: u.orgId, status: { not: "CANCELLED" } }, include: { order: true, supplier: true }, orderBy: { expectedDate: "asc" } }), db.quotation.findMany({ where: { orgId: u.orgId }, include: { supplier: true } })]);
  const short = bookings.map((b) => ({ b, s: Decimal.max(0, new Decimal(b.requiredQty.toString()).sub(b.receivedQty.toString())) })).filter((x) => x.s.gt(0));
  const groups = new Map<string, typeof quotes>();
  for (const q of quotes) { const k = `${q.item.trim().toLowerCase()} · per ${q.unit.toLowerCase()} · ${q.currency}`; groups.set(k, [...(groups.get(k) ?? []), q]); }
  const count = (s: string) => bookings.filter((b) => b.status === s).length;
  return <div className="space-y-4"><SectionTabs current="fabric-trims" /><h1 className="page-title text-2xl font-semibold">Fabric & trims</h1>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[["Requisitions", count("REQUISITION")], ["Booked", count("BOOKED") + count("PARTIAL")], ["In-house", count("IN_HOUSE")], ["Items short", short.length]].map(([l, n]) => <div key={l} className="card p-4"><div className="text-2xl font-semibold">{n}</div><div className="text-xs text-slate-500">{l}</div></div>)}</div>
    <h2 className="font-semibold">Shortage and delivery tracking</h2>
    <Table head={["Item", "Order", "Supplier", "Required", "Received", "Shortage", "Expected", "Status"]} empty="No shortages.">{short.map(({ b, s }) => <tr key={b.id} className={b.expectedDate && b.expectedDate < now ? "bg-red-50" : ""}><td><Link className="text-accent" href={`/bookings/${b.id}`}>{b.item}</Link></td><td>{b.order.internalNo}</td><td>{b.supplier?.name ?? "—"}</td><td>{b.requiredQty.toString()} {b.unit}</td><td>{b.receivedQty.toString()}</td><td className="font-medium">{s.toString()}</td><td>{iso(b.expectedDate)}</td><td><Badge value={b.status}>{pretty(b.status)}</Badge></td></tr>)}</Table>
    <h2 className="font-semibold">Quotation comparison</h2>
    {!groups.size && <p className="text-sm text-slate-500">Add quotations. Those with the same item, unit and currency are compared.</p>}
    {[...groups].map(([k, list]) => { const sorted = [...list].sort((a, b) => Number(a.price) - Number(b.price)); return <div key={k}><h3 className="mb-1 text-sm font-medium">{k}</h3><Table head={["Supplier", "Price", "Above lowest", "Lead time (days)", "MOQ", "Valid until"]} empty="">{sorted.map((q, i) => <tr key={q.id}><td><Link className="text-accent" href={`/quotations/${q.id}`}>{q.supplier.name}</Link> {i === 0 && <Badge tone="green">Lowest</Badge>}</td><td>{q.price.toString()}</td><td>{new Decimal(q.price.toString()).sub(sorted[0].price.toString()).toString()}</td><td>{q.leadTimeDays ?? "—"}</td><td>{q.moq}</td><td>{iso(q.validUntil)} {q.validUntil && q.validUntil < now && <Badge tone="red">Expired</Badge>}</td></tr>)}</Table></div>; })}
  </div>;
}
