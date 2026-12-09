import { OrderReview } from "@/components/order-review";
import { aiConfigured } from "@/lib/ai/provider";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { RESOURCES, pretty } from "@/lib/resources";
import { refOptions, table } from "@/lib/records";
import { iso, today } from "@/lib/dates";
import { orderValue, type Breakdown } from "@/lib/order";
import { Badge, Flash, Table } from "@/components/ui";
import { BreakdownGrid } from "@/components/breakdown";
import { deleteRecord, duplicateOrder, saveRecord } from "../../../mod/actions";

export default async function Record_({ params, searchParams }: { params: Promise<{ resource: string; id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { resource: key, id } = await params, r = RESOURCES[key];
  if (!r) notFound();
  const u = await requireUser(), sp = await searchParams, isNew = id === "new";
  const row = isNew ? null : ((await table(r.model).findFirst({ where: { id, orgId: u.orgId } })) as Record<string, unknown> | null);
  if (!isNew && !row) notFound();
  const options = Object.fromEntries(await Promise.all(r.fields.filter((f) => f.type === "ref").map(async (f) => [f.name, await refOptions(f.ref!, u.orgId)])));
  const editable = can(u.role, "edit");
  const initial = (n: string, type: string) => {
    const v = row ? row[n] : sp[n] ?? (n === "revision" ? 1 : n === "bookedQty" || n === "receivedQty" ? 0 : n === "orderDate" ? today() : "");
    return type === "date" ? (v instanceof Date ? iso(v) : String(v ?? "")) : v == null ? "" : String(v);
  };
  const title = isNew ? `New ${r.one}` : String(row![r.titleField]);
  return (
    <div className="max-w-5xl space-y-4">
      <div><Link href={`/${key}`} className="text-sm text-accent">← {r.title}</Link><h1 className="page-title text-2xl font-semibold">{title}</h1></div>
      <Flash error={sp.error} notice={sp.notice} />
      {r.model === "order" && row && <div className="flex flex-wrap gap-2">
        <Link className="btn-primary" href={`/tna/${id}`}>TNA calendar</Link><Link className="btn" href={`/samples/new?orderId=${id}&styleNo=${encodeURIComponent(String(row.styleNo))}`}>Add sample</Link><Link className="btn" href={`/bookings/new?orderId=${id}`}>Add booking</Link>
        <Link className="btn" href={`/costing?orderId=${id}&styleNo=${encodeURIComponent(String(row.styleNo))}`}>Costing</Link><Link className="btn" href={`/documents?orderId=${id}`}>Attachments</Link><Link className="btn" href={`/inspections?orderId=${id}`}>Inspection</Link><Link className="btn" href={`/shipment-docs?orderId=${id}`}>Packing list & invoice</Link>
        <a className="btn" href={`/api/report/order?id=${id}&format=pdf`}>Summary PDF</a><a className="btn" href={`/api/report/order?id=${id}&format=xlsx`}>Summary Excel</a>
        <span className="self-center text-sm">Total value: <b>{orderValue(row.quantity as number, row.unitPrice as string).toFixed(2)} {String(row.currency)}</b> · revision {String(row.revision)}</span>
      </div>}
      <form action={saveRecord} className="card space-y-4 p-4">
        <input type="hidden" name="resource" value={key} /><input type="hidden" name="id" value={isNew ? "" : id} /><input type="hidden" name="revision" value={r.model === "order" ? String(row?.revision ?? 1) : ""} disabled={r.model !== "order"} />
        <fieldset disabled={!editable} className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {r.fields.map((f) => <label key={f.name + initial(f.name, f.type)} className={f.wide ? "sm:col-span-2 lg:col-span-3" : ""}><span className="label">{f.label}{f.required && " *"}</span>
            {f.type === "textarea" ? <textarea className="input" name={f.name} rows={3} defaultValue={initial(f.name, f.type)} />
              : f.type === "select" || f.type === "ref" ? <select className="input" name={f.name} required={f.required} defaultValue={initial(f.name, f.type)}><option value="">Select</option>{f.type === "ref" ? options[f.name].map((o: { id: string; label: string }) => <option key={o.id} value={o.id}>{o.label}</option>) : f.options!.map((o) => <option key={o} value={o}>{pretty(o)}</option>)}</select>
              : <input className="input" name={f.name} required={f.required} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "decimal" || f.type === "int" ? "decimal" : undefined} defaultValue={initial(f.name, f.type)} />}
          </label>)}
        </fieldset>
        {r.model === "order" && <fieldset disabled={!editable} className="min-w-0"><h2 className="mb-2 font-semibold">Color and size breakdown</h2><BreakdownGrid key={String(row?.revision ?? 0)} initial={(row?.breakdown ?? []) as Breakdown} /></fieldset>}
        {editable && <button className="btn-primary">Save {r.one}</button>}
      </form>
      {r.model === "order" && row && <OrderPanels id={id} orgId={u.orgId} editable={editable} />}
      {r.model === "buyer" && row && <BuyerPanels id={id} orgId={u.orgId} />}
      {r.model === "supplier" && row && <SupplierPanels id={id} orgId={u.orgId} />}
      {r.model === "sample" && row && <History id={id} orgId={u.orgId} />}
      {row && can(u.role, "approve") && <form action={deleteRecord} className="flex items-center gap-2 text-sm"><input type="hidden" name="resource" value={key} /><input type="hidden" name="id" value={id} /><label className="flex items-center gap-1"><input type="checkbox" name="sure" />Yes, delete this {r.one} permanently</label><button className="btn">Delete</button></form>}
    </div>
  );
}

async function OrderPanels({ id, orgId, editable }: { id: string; orgId: string; editable: boolean }) {
  const [revs, samples, bookings, docs, logs] = await Promise.all([
    db.orderRevision.findMany({ where: { orderId: id, orgId }, orderBy: { revision: "desc" } }), db.sample.findMany({ where: { orderId: id, orgId } }), db.booking.findMany({ where: { orderId: id, orgId } }),
    db.document.findMany({ where: { orderId: id, orgId, restricted: false }, omit: { fileData: true } }), db.auditLog.findMany({ where: { orgId, entityId: id }, orderBy: { createdAt: "desc" }, take: 40 }),
  ]);
  const od = await db.order.findFirst({ where: { id, orgId }, select: { techPackId: true, styleNo: true, buyer: { select: { name: true } } } });
  const tpk = await db.techPack.findFirst({ where: od?.techPackId ? { id: od.techPackId, orgId } : { orgId, styleNumber: { equals: od?.styleNo ?? "", mode: "insensitive" }, buyerName: { equals: od?.buyer.name ?? "", mode: "insensitive" } }, select: { styleNumber: true, versions: { orderBy: { versionNo: "desc" }, select: { id: true, versionNo: true, status: true } } } });
  const tl = tpk?.versions[0], ta = tpk?.versions.find((v) => v.status === "APPROVED");
  return <>
    <div className="card flex flex-wrap items-center gap-2 p-3 text-sm"><h2 className="font-semibold">Tech pack</h2>{tl ? <><Link className="text-accent" href={`/versions/${tl.id}`}>{tpk!.styleNumber} v{tl.versionNo}</Link><Badge value={tl.status} />{ta && ta.versionNo < tl.versionNo && <span className="text-amber-700">Approved is v{ta.versionNo}: review v{tl.versionNo}</span>}{!ta && <span className="text-slate-500">Not approved yet</span>}</> : <><span className="text-slate-500">None found for this style.</span><Link className="btn" href="/upload">Upload tech pack</Link></>}</div>
    {editable && <OrderReview orderId={id} ai={aiConfigured()} />}
    {editable && <form action={duplicateOrder} className="card flex flex-wrap items-end gap-2 p-3"><input type="hidden" name="id" value={id} /><label><span className="label">Duplicate this order as</span><input className="input" name="internalNo" placeholder="New internal order no." required /></label><button className="btn">Duplicate</button></form>}
    <h2 className="font-semibold">Samples</h2><Table head={["Type", "Status", "Required", "Submitted"]} empty="No samples.">{samples.map((s) => <tr key={s.id}><td><Link className="text-accent" href={`/samples/${s.id}`}>{pretty(s.type)}</Link></td><td><Badge value={s.status}>{pretty(s.status)}</Badge></td><td>{iso(s.requiredDate)}</td><td>{iso(s.submittedDate)}</td></tr>)}</Table>
    <h2 className="font-semibold">Materials</h2><Table head={["Item", "Required", "Received", "Status"]} empty="No bookings.">{bookings.map((b) => <tr key={b.id}><td><Link className="text-accent" href={`/bookings/${b.id}`}>{b.item}</Link></td><td>{b.requiredQty.toString()} {b.unit}</td><td>{b.receivedQty.toString()}</td><td>{pretty(b.status)}</td></tr>)}</Table>
    <h2 className="font-semibold">Attachments</h2><Table head={["Title", "Category", "Version"]} empty="No documents.">{docs.map((d) => <tr key={d.id}><td><a className="text-accent" href={`/api/documents/${d.id}`}>{d.title}</a></td><td>{d.category}</td><td>v{d.versionNo}</td></tr>)}</Table>
    <h2 className="font-semibold">Revision history</h2><Table head={["Revision", "Replaced on", "By", "Quantity", "Unit price", "Shipment", "Status"]} empty="No earlier revisions.">{revs.map((x) => { const s = x.snapshot as Record<string, string>; return <tr key={x.id}><td>{x.revision}</td><td>{iso(x.createdAt)}</td><td>{x.userName}</td><td>{s.quantity}</td><td>{s.unitPrice} {s.currency}</td><td>{String(s.shipmentDate).slice(0, 10)}</td><td>{pretty(s.status)}</td></tr>; })}</Table>
    <h2 className="font-semibold">Activity log</h2><Table head={["When", "Who", "Action"]} empty="No activity.">{logs.map((l) => <tr key={l.id}><td>{l.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</td><td>{l.userName}</td><td>{l.action}</td></tr>)}</Table>
  </>;
}
async function BuyerPanels({ id, orgId }: { id: string; orgId: string }) {
  const [orders, drafts] = await Promise.all([db.order.findMany({ where: { buyerId: id, orgId }, orderBy: { shipmentDate: "desc" } }), db.emailDraft.findMany({ where: { buyerId: id, orgId }, orderBy: { updatedAt: "desc" } })]);
  return <><div className="flex gap-2"><Link className="btn" href={`/orders/new?buyerId=${id}`}>New order</Link><Link className="btn" href={`/email?buyerId=${id}`}>Write email</Link><Link className="btn" href={`/documents?buyerId=${id}`}>Documents</Link></div>
    <h2 className="font-semibold">Order history</h2><Table head={["Order", "Style", "Quantity", "Shipment", "Status"]} empty="No orders yet.">{orders.map((o) => <tr key={o.id}><td><Link className="text-accent" href={`/orders/${o.id}`}>{o.internalNo}</Link></td><td>{o.styleNo}</td><td>{o.quantity}</td><td>{iso(o.shipmentDate)}</td><td>{pretty(o.status)}</td></tr>)}</Table>
    <h2 className="font-semibold">Saved email drafts</h2><Table head={["Subject", "Updated"]} empty="No drafts.">{drafts.map((d) => <tr key={d.id}><td><Link className="text-accent" href={`/email?draft=${d.id}`}>{d.subject}</Link></td><td>{iso(d.updatedAt)}</td></tr>)}</Table></>;
}
async function SupplierPanels({ id, orgId }: { id: string; orgId: string }) {
  const [quotes, bookings] = await Promise.all([db.quotation.findMany({ where: { supplierId: id, orgId }, orderBy: { createdAt: "desc" } }), db.booking.findMany({ where: { supplierId: id, orgId }, include: { order: true } })]);
  const late = bookings.filter((b) => b.expectedDate && b.expectedDate < today() && b.status !== "IN_HOUSE" && b.status !== "CANCELLED").length;
  return <><p className="text-sm">{bookings.length} bookings · {bookings.filter((b) => b.status === "IN_HOUSE").length} fully in-house · {late} currently late</p>
    <h2 className="font-semibold">Quotation history</h2><Table head={["Item", "Price", "Lead time", "Date"]} empty="No quotations.">{quotes.map((q) => <tr key={q.id}><td><Link className="text-accent" href={`/quotations/${q.id}`}>{q.item}</Link></td><td>{q.price.toString()} {q.currency}/{q.unit}</td><td>{q.leadTimeDays ?? ""}</td><td>{iso(q.createdAt)}</td></tr>)}</Table>
    <h2 className="font-semibold">Bookings</h2><Table head={["Order", "Item", "Expected", "Status"]} empty="No bookings.">{bookings.map((b) => <tr key={b.id}><td>{b.order.internalNo}</td><td><Link className="text-accent" href={`/bookings/${b.id}`}>{b.item}</Link></td><td>{iso(b.expectedDate)}</td><td>{pretty(b.status)}</td></tr>)}</Table></>;
}
async function History({ id, orgId }: { id: string; orgId: string }) {
  const logs = await db.auditLog.findMany({ where: { orgId, entityId: id }, orderBy: { createdAt: "desc" }, take: 50 });
  return <><h2 className="font-semibold">Status, comment and revision history</h2><Table head={["When", "Who", "Status", "Revision", "Comments"]} empty="No history yet.">{logs.map((l) => { const a = (l.after ?? {}) as Record<string, string>; return <tr key={l.id}><td>{l.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</td><td>{l.userName}</td><td>{a.status ? pretty(a.status) : ""}</td><td>{a.revision}</td><td className="whitespace-pre-wrap">{a.comments}</td></tr>; })}</Table></>;
}
