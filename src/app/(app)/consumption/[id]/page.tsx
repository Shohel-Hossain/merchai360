import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { CALCULATORS, type Entry } from "@/lib/calculators";
import { CalcForm } from "@/components/calc-form";
import { Table } from "@/components/ui";
import { consumptionOf } from "@/lib/costing";
import { applyCalculation } from "../../../mod/quick";
import { iso } from "@/lib/dates";
export default async function Calc({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ load?: string }> }) {
  const u = await requireUser(), id = (await params).id, c = CALCULATORS.find((x) => x.id === id);
  if (!c) notFound();
  const sheets = await db.costSheet.findMany({ where: { orgId: u.orgId }, orderBy: { createdAt: "desc" }, select: { id: true, styleNo: true, buyerName: true }, take: 200 });
  const saved = await db.calculation.findMany({ where: { orgId: u.orgId, calculator: id }, orderBy: { createdAt: "desc" }, take: 50 });
  const wanted = (await searchParams).load, load = saved.find((s) => s.id === wanted);
  return <div className="space-y-4"><div><Link href="/consumption" className="text-sm text-accent">← Calculators</Link><h1 className="page-title text-2xl font-semibold">{c.name}</h1></div>
    <CalcForm key={id + (load?.id ?? "")} id={id} initial={load?.inputs as Entry | undefined} canSave={can(u.role, "edit")} />
    <h2 className="font-semibold">Saved calculations</h2>
    <Table head={["Title", "Result", "By", "Date", "Export", "Use in costing"]} empty="Nothing saved yet.">{saved.map((s) => <tr key={s.id}><td><Link className="text-accent" href={`?load=${s.id}`}>{s.title}</Link></td><td>{(s.result as { results: { label: string; value: string }[] }).results.slice(0, 2).map((r) => `${r.label}: ${r.value}`).join("; ")}</td><td>{s.userName}</td><td>{iso(s.createdAt)}</td><td className="whitespace-nowrap"><a className="text-accent" href={`/api/calc/${s.id}?format=pdf`}>PDF</a> · <a className="text-accent" href={`/api/calc/${s.id}?format=xlsx`}>Excel</a></td><td className="min-w-64">{(() => { const c2 = consumptionOf((s.result as { results: { label: string; value: string }[] }).results); return can(u.role, "edit") && c2 && sheets.length ? <form action={applyCalculation} className="flex flex-wrap gap-1"><input type="hidden" name="calcId" value={s.id} /><input type="hidden" name="calculator" value={id} /><select className="input w-40" name="sheetId" aria-label="Costing sheet">{sheets.map((x) => <option key={x.id} value={x.id}>{x.styleNo}{x.buyerName ? `, ${x.buyerName}` : ""}</option>)}</select><select className="input w-24" name="kind" aria-label="Line type"><option value="fabrics">Fabric</option><option value="trims">Trim</option></select><button className="btn" title={`${c2.consumption} ${c2.unit} per ${c2.basis === "DOZEN" ? "dozen" : "piece"}`}>Add</button></form> : <span className="text-xs text-slate-400">—</span>; })()}</td></tr>)}</Table></div>;
}
