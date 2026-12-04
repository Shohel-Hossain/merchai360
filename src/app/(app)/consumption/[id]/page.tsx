import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { CALCULATORS, type Entry } from "@/lib/calculators";
import { CalcForm } from "@/components/calc-form";
import { Table } from "@/components/ui";
import { iso } from "@/lib/dates";
export default async function Calc({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ load?: string }> }) {
  const u = await requireUser(), id = (await params).id, c = CALCULATORS.find((x) => x.id === id);
  if (!c) notFound();
  const saved = await db.calculation.findMany({ where: { orgId: u.orgId, calculator: id }, orderBy: { createdAt: "desc" }, take: 50 });
  const wanted = (await searchParams).load, load = saved.find((s) => s.id === wanted);
  return <div className="space-y-4"><div><Link href="/consumption" className="text-sm text-accent">← Calculators</Link><h1 className="text-2xl font-semibold">{c.name}</h1></div>
    <CalcForm key={id + (load?.id ?? "")} id={id} initial={load?.inputs as Entry | undefined} canSave={can(u.role, "edit")} />
    <h2 className="font-semibold">Saved calculations</h2>
    <Table head={["Title", "Result", "By", "Date", "Export"]} empty="Nothing saved yet.">{saved.map((s) => <tr key={s.id}><td><Link className="text-accent" href={`?load=${s.id}`}>{s.title}</Link></td><td>{(s.result as { results: { label: string; value: string }[] }).results.slice(0, 2).map((r) => `${r.label}: ${r.value}`).join("; ")}</td><td>{s.userName}</td><td>{iso(s.createdAt)}</td><td className="whitespace-nowrap"><a className="text-accent" href={`/api/calc/${s.id}?format=pdf`}>PDF</a> · <a className="text-accent" href={`/api/calc/${s.id}?format=xlsx`}>Excel</a></td></tr>)}</Table></div>;
}
