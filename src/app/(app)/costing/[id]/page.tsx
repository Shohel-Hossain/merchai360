import Link from "next/link";
import { notFound } from "next/navigation";
import Decimal from "decimal.js";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { SUMMARY_ROWS, type CostData, type CostResult } from "@/lib/costing";
import { Badge, Flash, Table } from "@/components/ui";
import { CostEditor } from "@/components/cost-editor";
import { importCostLines } from "../../../mod/quick";
import { costStatus } from "../../../mod/actions";

export default async function Sheet({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser(), sp = await searchParams;
  const s = await db.costSheet.findFirst({ where: { id: (await params).id, orgId: u.orgId }, include: { versions: { orderBy: { versionNo: "asc" } } } });
  if (!s) notFound();
  const v = s.versions.find((x) => x.versionNo === Number(sp.v)) ?? s.versions[s.versions.length - 1];
  const other = s.versions.find((x) => x.versionNo === Number(sp.compare));
  // Stored results are shown as saved, so an old version reads exactly as it did then.
  const a = other?.result as unknown as CostResult | undefined, b = v.result as unknown as CostResult;
  const Act = ({ action, text, primary }: { action: string; text: string; primary?: boolean }) => <form action={costStatus}><input type="hidden" name="id" value={v.id} /><input type="hidden" name="sheetId" value={s.id} /><button className={primary ? "btn-primary" : "btn"} name="action" value={action}>{text}</button></form>;
  return <div className="space-y-4">
    <div><Link href="/costing" className="text-sm text-accent">← Costing</Link><h1 className="page-title text-2xl font-semibold">{s.styleNo} <span className="text-slate-400">v{v.versionNo} {v.label}</span> <Badge value={v.status} /></h1><p className="text-sm text-slate-500">{[s.buyerName, s.productType, s.currency].filter(Boolean).join(" · ")} · saved by {v.userName}{v.approvedBy ? ` · approved by ${v.approvedBy}` : ""}</p></div>
    <Flash error={sp.error} notice={sp.notice} />
    <div className="flex flex-wrap items-center gap-2 text-sm">Versions: {s.versions.map((x) => <Link key={x.id} href={`?v=${x.versionNo}`} className={`rounded px-2 py-0.5 ${x.id === v.id ? "bg-navy text-white" : "bg-slate-200"}`}>v{x.versionNo} {x.label}</Link>)}
      {can(u.role, "edit") && (v.status === "DRAFT" || v.status === "REJECTED") && <Act action="submit" text="Submit for approval" />}
      {can(u.role, "approve") && v.status === "SUBMITTED" && <><Act action="approve" text="Approve" primary /><Act action="reject" text="Reject" /></>}
      <a className="btn" href={`/api/costing/${v.id}?format=xlsx`}>Excel</a><a className="btn" href={`/api/costing/${v.id}?format=pdf`}>PDF</a>
      <Link className="btn" href={`/email?template=costing`}>Costing email</Link></div>
    {s.versions.length > 1 && <form className="flex items-center gap-2 text-sm"><input type="hidden" name="v" value={v.versionNo} />Compare with<select className="input w-44" name="compare" defaultValue={sp.compare ?? ""}><option value="">—</option>{s.versions.filter((x) => x.id !== v.id).map((x) => <option key={x.id} value={x.versionNo}>v{x.versionNo} {x.label}</option>)}</select><button className="btn">Compare</button></form>}
    {a && other && <Table head={["Cost item", `v${other.versionNo} ${other.label}`, `v${v.versionNo} ${v.label}`, "Difference"]} empty="">{SUMMARY_ROWS.map(([l, g]) => { const x = g(a), y = g(b); return <tr key={l}><td>{l}</td><td>{x ?? "—"}</td><td>{y ?? "—"}</td><td>{x != null && y != null ? new Decimal(y).sub(x).toFixed(4) : "—"}</td></tr>; })}</Table>}
    {can(u.role, "edit") && <form action={importCostLines} className="card flex flex-wrap items-end gap-2 p-3"><input type="hidden" name="sheetId" value={s.id} /><h2 className="w-full text-sm font-semibold">Fill from Excel <span className="font-normal text-slate-500">(adds the lines as a new draft version; <a className="text-accent" href="/api/costing-template">download template</a>)</span></h2><input className="input w-auto max-w-full" type="file" name="file" accept=".xlsx,.csv" required aria-label="Costing file" /><button className="btn">Import</button></form>}
    <form action={`/api/costing/${v.id}`} className="card flex flex-wrap items-end gap-2 p-3"><input type="hidden" name="view" value="buyer" /><h2 className="w-full text-sm font-semibold">Quotation for the buyer <span className="font-normal text-slate-500">(price and specification only; no costs or profit)</span></h2>
      <label><span className="label">Valid until</span><input className="input" name="valid" type="date" /></label><label><span className="label">Lead time</span><input className="input" name="lead" placeholder="90 days after PO" /></label><label><span className="label">Payment terms</span><input className="input" name="terms" placeholder="LC at sight" /></label><label className="min-w-48 flex-1"><span className="label">Note</span><input className="input" name="note" /></label>
      <button className="btn-primary" name="format" value="pdf">PDF</button><button className="btn" name="format" value="xlsx">Excel</button></form>
    <CostEditor key={v.id} sheetId={s.id} currency={s.currency} initial={v.data as unknown as CostData} editable={can(u.role, "edit")} canPreset={can(u.role, "approve")} />
  </div>;
}
