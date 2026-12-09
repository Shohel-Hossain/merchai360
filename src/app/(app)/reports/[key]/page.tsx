import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { buildReport, REPORTS } from "@/lib/reports";
import { Table } from "@/components/ui";
export default async function Report({ params, searchParams }: { params: Promise<{ key: string }>; searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser(), key = (await params).key, sp = await searchParams;
  if (!REPORTS[key]) notFound();
  const date = (s?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s ?? "") ? s : undefined);
  const sections = (await buildReport(key, u.orgId, { buyerId: sp.buyerId || undefined, from: date(sp.from), to: date(sp.to) }))!;
  const buyers = await db.buyer.findMany({ where: { orgId: u.orgId } });
  const qs = new URLSearchParams(Object.entries({ buyerId: sp.buyerId, from: sp.from, to: sp.to }).filter((e): e is [string, string] => Boolean(e[1]))).toString();
  const filterable = !["style-costing", "cost-variance", "fabric-consumption", "approvals"].includes(key);
  return <div className="space-y-4"><div><Link href="/reports" className="text-sm text-accent">← Reports</Link><h1 className="page-title text-2xl font-semibold">{REPORTS[key]}</h1></div>
    {filterable && <form className="flex flex-wrap items-end gap-2"><label><span className="label">Buyer</span><select className="input" name="buyerId" defaultValue={sp.buyerId ?? ""}><option value="">All</option>{buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>{key !== "materials" && <><label><span className="label">Shipment from</span><input className="input" type="date" name="from" defaultValue={sp.from} /></label><label><span className="label">to</span><input className="input" type="date" name="to" defaultValue={sp.to} /></label></>}<button className="btn">Apply</button></form>}
    <div className="flex gap-2"><a className="btn" href={`/api/report/${key}?format=xlsx&${qs}`}>Export Excel</a><a className="btn" href={`/api/report/${key}?format=pdf&${qs}`}>Export PDF</a></div>
    {sections.map((s) => <section key={s.name}><h2 className="mb-1 font-semibold">{s.name}</h2><Table head={s.columns} empty="No data for this report yet.">{s.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c ?? "—"}</td>)}</tr>)}</Table></section>)}</div>;
}
