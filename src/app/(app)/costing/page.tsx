import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import type { CostResult } from "@/lib/costing";
import { Badge, Flash, Table } from "@/components/ui";
import { createSheet } from "../../mod/actions";

export default async function Costing({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser(), sp = await searchParams;
  const [sheets, orders, boms] = await Promise.all([
    db.costSheet.findMany({ where: { orgId: u.orgId }, orderBy: { createdAt: "desc" }, include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } } }),
    db.order.findMany({ where: { orgId: u.orgId }, orderBy: { createdAt: "desc" } }),
    db.techPackVersion.findMany({ where: { techPack: { orgId: u.orgId }, bomLines: { some: {} } }, include: { techPack: true }, omit: { fileData: true } }),
  ]);
  return <>
    <h1 className="mb-4 page-title text-2xl font-semibold">Costing</h1><Flash error={sp.error} notice={sp.notice} />
    {can(u.role, "edit") && <form action={createSheet} className="card mb-4 flex flex-wrap items-end gap-2 p-3">
      <label><span className="label">Style no. *</span><input className="input" name="styleNo" required defaultValue={sp.styleNo} /></label>
      <label><span className="label">Buyer</span><input className="input" name="buyerName" /></label>
      <label><span className="label">Product</span><select className="input" name="productType"><option>KNIT</option><option>WOVEN</option><option>SWEATER</option></select></label>
      <label className="w-24"><span className="label">Currency *</span><input className="input" name="currency" required defaultValue="USD" maxLength={3} /></label>
      <label><span className="label">Order</span><select className="input" name="orderId" defaultValue={sp.orderId ?? ""}><option value="">None</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.internalNo} · {o.styleNo}</option>)}</select></label>
      <label><span className="label">Import BOM from tech pack</span><select className="input" name="bomVersion"><option value="">None</option>{boms.map((b) => <option key={b.id} value={b.id}>{b.techPack.styleNumber} v{b.versionNo}</option>)}</select></label>
      <label><span className="label">Copy from earlier costing (saves typing)</span><select className="input" name="copyFrom" defaultValue=""><option value="">Start fresh</option>{sheets.map((s) => <option key={s.id} value={s.id}>{s.styleNo}{s.buyerName ? `, ${s.buyerName}` : ""} ({s.currency})</option>)}</select></label>
      <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="preset" />Use factory preset</label>
      <button className="btn-primary">New costing sheet</button>
      <p className="w-full text-xs text-slate-500">Copying keeps lines, rates and rules but clears selling prices. Blank material prices are filled from valid supplier quotations with the same item name.</p>
    </form>}
    <Table head={["Style", "Buyer", "Product", "Latest", "Status", "Cost / pc", "Calculated FOB", "Proposed FOB", "Margin %"]} empty="No costing sheets yet.">
      {sheets.map((s) => { const v = s.versions[0], r = v?.result as unknown as CostResult; return <tr key={s.id}><td><Link className="font-medium text-accent" href={`/costing/${s.id}`}>{s.styleNo}</Link></td><td>{s.buyerName}</td><td>{s.productType}</td><td>v{v?.versionNo} {v?.label}</td><td><Badge value={v?.status} /></td><td>{r?.fixedCost ?? "incomplete"} {s.currency}</td><td>{r?.targetFob ?? "—"}</td><td>{r?.proposedFob ?? "—"}</td><td>{r?.marginPct ?? "—"}</td></tr>; })}
    </Table>
  </>;
}
