import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { diffDays, iso, today } from "@/lib/dates";
import { riskOf } from "@/lib/tna";
import { pretty } from "@/lib/resources";
import { Badge, Flash } from "@/components/ui";
import { generateTna, saveActivity } from "../../../mod/actions";

export default async function OrderTna({ params, searchParams }: { params: Promise<{ orderId: string }>; searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser(), sp = await searchParams, now = today();
  const o = await db.order.findFirst({ where: { id: (await params).orderId, orgId: u.orgId }, include: { tna: { orderBy: { seq: "asc" } }, buyer: true } });
  if (!o) notFound();
  const [templates, users] = await Promise.all([db.tnaTemplate.findMany({ where: { orgId: u.orgId, OR: [{ buyerId: null }, { buyerId: o.buyerId }] } }), db.user.findMany({ where: { orgId: u.orgId, active: true } })]);
  const dates = [...o.tna.flatMap((a) => [a.planned, a.actual ?? a.planned]), now, o.shipmentDate];
  const min = new Date(Math.min(...dates.map(Number))), span = Math.max(1, diffDays(new Date(Math.max(...dates.map(Number))), min));
  const x = (d: Date) => (diffDays(d, min) / span) * 100;
  const edit = can(u.role, "edit");
  return <div className="space-y-4">
    <div><Link href={`/orders/${o.id}`} className="text-sm text-accent">← Order {o.internalNo}</Link><h1 className="page-title text-2xl font-semibold">TNA: {o.styleNo}</h1><p className="text-sm text-slate-500">{o.buyer.name} · shipment {iso(o.shipmentDate)}</p></div>
    <Flash error={sp.error} />
    {edit && <form action={generateTna} className="card flex flex-wrap items-end gap-2 p-3"><input type="hidden" name="orderId" value={o.id} />
      <label><span className="label">Template (dates count back from shipment)</span><select className="input w-72" name="templateId"><option value="">Standard starting template</option>{templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      {o.tna.length > 0 && <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="sure" />Replace current calendar and its progress</label>}
      <button className="btn-primary">{o.tna.length ? "Regenerate" : "Generate TNA calendar"}</button></form>}
    {o.tna.length > 0 && <div className="card overflow-x-auto p-3"><h2 className="mb-2 font-semibold">Gantt</h2><div className="min-w-[40rem] space-y-1">
      {o.tna.map((a) => { const up = o.tna.find((p) => p.seq === a.dependsOn), from = up && up.planned < a.planned ? up.planned : a.planned, r = riskOf(a, o.tna, now).risk;
        return <div key={a.id} className="flex items-center gap-2 text-xs"><div className="w-44 shrink-0 truncate">{a.seq}. {a.name}</div><div className="relative h-4 flex-1 rounded bg-slate-100">
          <div title={`${iso(from)} to ${iso(a.planned)}`} className={`absolute h-4 rounded ${r === "OVERDUE" ? "bg-red-500" : r === "DONE" || r === "LATE_DONE" ? "bg-emerald-500" : r === "ON_TRACK" ? "bg-indigo-400" : "bg-amber-400"}`} style={{ left: `${x(from)}%`, width: `max(6px, ${x(a.planned) - x(from)}%)` }} />
          <div className="absolute h-4 w-px bg-navy" style={{ left: `${x(now)}%` }} /></div><div className="w-20 shrink-0">{iso(a.planned).slice(5)}</div></div>; })}
      <div className="flex justify-between pl-46 text-xs text-slate-500"><span>{iso(min)}</span><span>vertical line = today</span></div></div></div>}
    {o.tna.map((a) => { const r = riskOf(a, o.tna, now); return <form key={`${a.id}${iso(a.planned)}${a.status}`} action={saveActivity} className="card flex flex-wrap items-end gap-2 p-3">
      <input type="hidden" name="orderId" value={o.id} /><input type="hidden" name="id" value={a.id} />
      <div className="w-48"><b className="text-sm">{a.seq}. {a.name}</b><div className="text-xs text-slate-500">{a.dependsOn ? `after step ${a.dependsOn}` : "no dependency"}</div><Badge value={r.risk}>{pretty(r.risk)}</Badge></div>
      <label><span className="label">Planned</span><input className="input w-36" type="date" name="planned" defaultValue={iso(a.planned)} disabled={!edit} /></label>
      <label><span className="label">Actual</span><input className="input w-36" type="date" name="actual" defaultValue={iso(a.actual)} disabled={!edit} /></label>
      <label><span className="label">Status</span><select className="input w-36" name="status" defaultValue={a.status} disabled={!edit}><option value="PENDING">Pending</option><option value="IN_PROGRESS">In progress</option><option value="DONE">Done</option></select></label>
      <label><span className="label">Responsible</span><select className="input w-40" name="ownerId" defaultValue={a.ownerId ?? ""} disabled={!edit}><option value="">Unassigned</option>{users.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="min-w-40 flex-1"><span className="label">Notes</span><input className="input" name="notes" defaultValue={a.notes} disabled={!edit} /></label>
      {edit && <><label className="flex items-center gap-1 text-xs"><input type="checkbox" name="shift" />Shift dependents too</label><button className="btn">Save</button></>}
      {r.why && <p className="w-full text-xs text-amber-700">{r.why}</p>}</form>; })}
  </div>;
}
