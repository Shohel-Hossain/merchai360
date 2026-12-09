import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { message } from "@/lib/action";
import { shipmentDoc } from "@/lib/shipment-doc";
import type { Section } from "@/lib/export/table";
import { Table } from "@/components/ui";

const TEXT = [["invoiceNo", "Invoice no."], ["incoterm", "Incoterm (FOB, CIF)"], ["loading", "Port of loading"], ["destination", "Destination"]] as const;
const BOX = [["perCarton", "Pieces per carton"], ["length", "Carton length (cm)"], ["width", "Carton width (cm)"], ["height", "Carton height (cm)"], ["net", "Net weight per carton (kg)"], ["gross", "Gross weight per carton (kg)"]] as const;

export default async function ShipmentDocs({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await requireUser(), sp = await searchParams;
  const orders = await db.order.findMany({ where: { orgId: u.orgId, status: { not: "CANCELLED" } }, include: { buyer: true }, orderBy: { shipmentDate: "asc" }, take: 300 });
  const o = orders.find((x) => x.id === sp.orderId) ?? orders[0];
  const q = { ...sp, orderId: o?.id };
  const docs: { kind: "packing" | "invoice"; title: string; sections: Section[] }[] = [];
  let problem = "";
  if (o && sp.make) for (const kind of ["packing", "invoice"] as const) {
    if (kind === "packing" && !sp.perCarton && !sp.length) continue;
    try { const d = await shipmentDoc(u.orgId, kind, q); if (d) docs.push({ kind, ...d }); } catch (e) { problem = message(e); }
  }
  const query = new URLSearchParams(Object.entries(q).filter((x): x is [string, string] => !!x[1] && x[0] !== "make")).toString();
  return <div className="space-y-5">
    <div><h1 className="page-title text-2xl font-semibold">Packing list and invoice</h1><p className="max-w-2xl text-sm text-slate-600">Made from the order&apos;s color and size breakdown. These are drafts: check them against the actual cartons and your LC before using them.</p></div>
    {!o ? <p className="card p-8 text-center text-sm text-slate-500">No orders yet. <Link className="text-accent" href="/orders/new">Add an order</Link> first.</p> :
      <form className="card space-y-3 p-4" key={o.id}><input type="hidden" name="make" value="1" />
        <label className="block max-w-md"><span className="label">Order</span><select className="input" name="orderId" defaultValue={o.id}>{orders.map((x) => <option key={x.id} value={x.id}>{x.internalNo}, {x.buyer.name}, {x.quantity} pcs</option>)}</select></label>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{TEXT.map(([k, l]) => <label key={k}><span className="label">{l}</span><input className="input" name={k} maxLength={120} defaultValue={sp[k]} /></label>)}</div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">{BOX.map(([k, l]) => <label key={k}><span className="label">{l}</span><input className="input" name={k} inputMode="decimal" defaultValue={sp[k]} /></label>)}</div>
        <p className="text-xs text-slate-500">Carton figures are needed for the packing list only.</p><button className="btn-primary">Make drafts</button></form>}
    {problem && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{problem}</p>}
    {docs.map((d) => <section key={d.kind} className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{d.title}</h2><div className="flex gap-2"><a className="btn-primary" href={`/api/shipment-doc?doc=${d.kind}&format=pdf&${query}`}>PDF</a><a className="btn" href={`/api/shipment-doc?doc=${d.kind}&format=xlsx&${query}`}>Excel</a></div></div>
      {d.sections.map((s) => <div key={s.name} className="space-y-1"><h3 className="text-sm font-semibold text-slate-600">{s.name}</h3><Table head={s.columns} empty="No quantities in this order's breakdown.">{s.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</Table></div>)}</section>)}
  </div>;
}
