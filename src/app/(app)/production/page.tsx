import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import { iso, today } from "@/lib/dates";
import { progress, STAGES } from "@/lib/production";
import { Flash, Table } from "@/components/ui";
import { Submit } from "@/components/submit";
import { deleteProduction, saveProduction } from "../../mod/quick";

const LABEL = { cut: "Cut", sewn: "Sewn", finished: "Finished", packed: "Packed" } as const;

export default async function Production({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await requireUser(), sp = await searchParams, now = today(), edit = can(u.role, "edit");
  const orders = await db.order.findMany({ where: { orgId: u.orgId, status: { in: ["NEW", "CONFIRMED", "IN_PRODUCTION"] } }, include: { buyer: true, production: { orderBy: [{ date: "desc" }, { createdAt: "desc" }] } }, orderBy: { shipmentDate: "asc" } });
  const o = orders.find((x) => x.id === sp.orderId) ?? orders[0];
  return <div className="space-y-5">
    <div><h1 className="page-title text-2xl font-semibold">Production follow-up</h1><p className="max-w-2xl text-sm text-slate-600">Enter each day&apos;s figures. The finish date is forecast from recent sewing speed, matching TNA steps tick by themselves, and delays show on the dashboard.</p></div>
    <Flash notice={sp.notice} error={sp.error} />
    {!o ? <p className="card p-8 text-center text-sm text-slate-500">No running orders. <Link className="text-accent" href="/orders/new">Add an order</Link> first.</p> : <>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{orders.map((x) => { const p = progress(x.production, x.quantity, now); return <Link key={x.id} href={`/production?orderId=${x.id}`} aria-current={x.id === o.id ? "true" : undefined} className={`card min-w-0 p-3 ${x.id === o.id ? "border-accent ring-1 ring-accent" : ""}`}>
        <div className="flex justify-between gap-2"><b>{x.internalNo}</b><span className="text-xs text-slate-500">ships {iso(x.shipmentDate)}</span></div><p className="truncate text-xs text-slate-500">{x.buyer.name}, {x.styleNo}, {x.quantity.toLocaleString("en-US")} pcs</p>
        <div className="mt-2 space-y-1">{STAGES.map((k) => <div key={k} className="flex items-center gap-2 text-xs"><span className="w-14 text-slate-500">{LABEL[k]}</span><span className="h-1.5 flex-1 rounded bg-slate-100"><span className="block h-1.5 rounded bg-accent" style={{ width: `${Math.min(100, p.pct(k))}%` }} /></span><span className="w-9 text-right">{p.pct(k)}%</span></div>)}</div>
        <p className="mt-2 text-xs text-slate-600">{p.finish ? `${p.perDay} sewn a day; sewing should end ${iso(p.finish)}` : p.total.sewn >= x.quantity ? "Sewing complete" : "Forecast needs two days of sewing figures"}</p></Link>; })}</div>
      {edit && <form action={saveProduction} key={o.id + o.production.length} className="card space-y-3 p-4"><h2 className="font-semibold">Add figures for {o.internalNo}</h2><input type="hidden" name="orderId" value={o.id} />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          <label><span className="label">Date</span><input className="input" type="date" name="date" required defaultValue={iso(now)} max={iso(now)} min={iso(o.orderDate)} /></label>
          <label><span className="label">Line or floor</span><input className="input" name="line" maxLength={40} placeholder="Line 4" /></label>
          {[...STAGES, "rejected" as const].map((k) => <label key={k}><span className="label">{k === "rejected" ? "Rejected" : LABEL[k]} (pcs)</span><input className="input" name={k} inputMode="numeric" pattern="\d{0,7}" placeholder="0" /></label>)}</div>
        <Submit>Save figures</Submit></form>}
      <section className="space-y-2"><h2 className="text-lg font-semibold">Entries for {o.internalNo}</h2><Table head={["Date", "Line", "Cut", "Sewn", "Finished", "Packed", "Rejected", "By", ""]} empty="No figures yet.">{o.production.slice(0, 100).map((p) => <tr key={p.id}><td className="whitespace-nowrap">{iso(p.date)}</td><td>{p.line || "—"}</td><td>{p.cut}</td><td>{p.sewn}</td><td>{p.finished}</td><td>{p.packed}</td><td>{p.rejected}</td><td>{p.userName}</td><td>{edit && <form action={deleteProduction}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="orderId" value={o.id} /><button className="text-sm text-red-700">Remove</button></form>}</td></tr>)}</Table></section>
    </>}
  </div>;
}
