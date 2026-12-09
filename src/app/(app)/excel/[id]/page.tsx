import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiConfigured } from "@/lib/ai/provider";
import { compareSheets, findErrors, type Sheet } from "@/lib/sheets";
import { Flash, Table } from "@/components/ui";
import { ExcelTools } from "@/components/excel-tools";
import { cleanWorkbook } from "../../../mod/actions";
export default async function Workbook({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser("edit"), sp = await searchParams, id = (await params).id;
  const w = await db.workbook.findFirst({ where: { id, orgId: u.orgId } });
  if (!w) notFound();
  const sheets = w.sheets as unknown as Sheet[];
  const others = await db.workbook.findMany({ where: { orgId: u.orgId, id: { not: id } }, select: { id: true, name: true }, orderBy: { createdAt: "desc" }, take: 100 });
  const other = sp.compare ? await db.workbook.findFirst({ where: { id: sp.compare, orgId: u.orgId } }) : null;
  const diff = other ? compareSheets((other.sheets as unknown as Sheet[])[0], sheets[0]) : null;
  const errors = sheets.flatMap((s) => findErrors(s).map((e) => ({ ...e, sheet: s.name })));
  return <div className="space-y-4"><div><Link href="/excel" className="text-sm text-accent">← Excel Assistant</Link><h1 className="page-title text-2xl font-semibold">{w.name}</h1></div><Flash error={sp.error} notice={sp.notice} />
    <div className="flex flex-wrap items-center gap-2"><form action={cleanWorkbook}><input type="hidden" name="id" value={id} /><button className="btn">Clean data (makes a copy)</button></form><a className="btn" href={`/api/excel/${id}`}>Export Excel</a>
      <form className="flex gap-2"><select className="input w-64" name="compare" aria-label="Compare with" defaultValue={sp.compare ?? ""}><option value="">Compare with…</option>{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><button className="btn">Compare first sheets</button></form></div>
    {diff && other && <><h2 className="font-semibold">Changes from {other.name} to this file ({diff.changes.length})</h2><p className="text-xs text-slate-500">Rows matched by {diff.byKey ? "the first column" : "row number (first column values are not unique)"}.</p>
      <Table head={["Row", "Column", "Before", "After", "Difference"]} empty="No differences.">{diff.changes.slice(0, 500).map((c, i) => <tr key={i}><td>{c.row}</td><td>{c.column}</td><td>{c.before}</td><td>{c.after}</td><td>{c.delta}</td></tr>)}</Table></>}
    {errors.length > 0 && <><h2 className="font-semibold">Spreadsheet errors ({errors.length})</h2><Table head={["Sheet", "Cell", "Error", "Formula", "How to fix"]} empty="">{errors.slice(0, 200).map((e, i) => <tr key={i}><td>{e.sheet}</td><td>{e.cell}</td><td>{e.value}</td><td className="font-mono text-xs">{e.formula}</td><td>{e.fix}</td></tr>)}</Table></>}
    <ExcelTools id={id} sheets={sheets} ai={aiConfigured()} /></div>;
}
