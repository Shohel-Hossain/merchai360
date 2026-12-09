import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { STANDARD_TNA, templateText, type TemplateRow } from "@/lib/tna";
import { Flash } from "@/components/ui";
import { saveTemplate } from "../../../mod/actions";
export default async function Templates({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser(), sp = await searchParams;
  const [list, buyers] = await Promise.all([db.tnaTemplate.findMany({ where: { orgId: u.orgId } }), db.buyer.findMany({ where: { orgId: u.orgId } })]);
  const forms = [...list.map((t) => ({ id: t.id, name: t.name, buyerId: t.buyerId ?? "", text: templateText(t.activities as unknown as TemplateRow[]) })), { id: "", name: "", buyerId: "", text: templateText(STANDARD_TNA) }];
  return <div className="max-w-3xl space-y-4"><div><Link href="/tna" className="text-sm text-accent">← TNA</Link><h1 className="page-title text-2xl font-semibold">Buyer-specific TNA templates</h1><p className="text-sm text-slate-500">One activity per line: name | days from shipment date (negative = before) | line number it depends on.</p></div><Flash error={sp.error} />
    {forms.map((t) => <form key={t.id || "new"} action={saveTemplate} className="card space-y-2 p-3"><input type="hidden" name="id" value={t.id} /><h2 className="font-semibold">{t.id ? t.name : "New template"}</h2>
      <div className="flex flex-wrap gap-2"><input className="input max-w-xs" name="name" placeholder="Template name" required defaultValue={t.name} /><select className="input max-w-xs" name="buyerId" aria-label="Buyer" defaultValue={t.buyerId}><option value="">All buyers</option>{buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
      <textarea className="input font-mono" name="activities" rows={t.id ? 8 : 16} defaultValue={t.text} aria-label="Activities" />{can(u.role, "edit") && <button className="btn-primary">Save template</button>}</form>)}</div>;
}
