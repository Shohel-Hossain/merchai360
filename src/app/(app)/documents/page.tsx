import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { iso } from "@/lib/dates";
import { maxUploadBytes } from "@/lib/files";
import { Badge, Flash, Table } from "@/components/ui";
import { uploadDocument } from "../../mod/actions";
const CATS = ["Purchase order", "Tech pack", "Costing sheet", "BOM", "Invoice", "Packing list", "Commercial document", "Inspection report", "Approval record", "Shipment document", "Other"];
export default async function Docs({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser(), sp = await searchParams, q = sp.q?.trim() ?? "", has = { contains: q, mode: "insensitive" as const };
  const mgr = can(u.role, "approve");
  const [docs, orders, buyers] = await Promise.all([
    db.document.findMany({ where: { orgId: u.orgId, ...(mgr ? {} : { restricted: false }), ...(sp.category ? { category: sp.category } : {}), ...(sp.orderId ? { orderId: sp.orderId } : {}), ...(sp.buyerId ? { buyerId: sp.buyerId } : {}), ...(q ? { OR: [{ title: has }, { tags: has }, { fileName: has }] } : {}) }, omit: { fileData: true }, orderBy: [{ createdAt: "desc" }] }),
    db.order.findMany({ where: { orgId: u.orgId } }), db.buyer.findMany({ where: { orgId: u.orgId } }),
  ]);
  const groups = new Map<string, typeof docs>();
  for (const d of docs) groups.set(d.groupKey, [...(groups.get(d.groupKey) ?? []), d].sort((a, b) => b.versionNo - a.versionNo));
  return <div className="space-y-4"><h1 className="page-title text-2xl font-semibold">Documents</h1><Flash error={sp.error} />
    {can(u.role, "upload") && <form action={uploadDocument} className="card flex flex-wrap items-end gap-2 p-3">
      <label><span className="label">File (PDF, DOCX, XLSX, CSV, TXT, JPG, PNG; {maxUploadBytes() / 1048576} MB)</span><input className="input" type="file" name="file" required /></label>
      <label><span className="label">Title</span><input className="input" name="title" /></label>
      <label><span className="label">Category</span><select className="input" name="category">{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label><span className="label">Tags</span><input className="input" name="tags" /></label>
      <label><span className="label">Order</span><select className="input" name="orderId" defaultValue={sp.orderId ?? ""}><option value="">None</option>{orders.map((o) => <option key={o.id} value={o.id}>{o.internalNo}</option>)}</select></label>
      <label><span className="label">Buyer</span><select className="input" name="buyerId" defaultValue={sp.buyerId ?? ""}><option value="">None</option>{buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      {mgr && <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="restricted" />Managers only</label>}
      <button className="btn-primary">Upload</button></form>}
    <form className="flex flex-wrap gap-2"><input className="input max-w-xs" name="q" defaultValue={q} placeholder="Search title, tag, file name" /><select className="input max-w-52" name="category" aria-label="Category" defaultValue={sp.category ?? ""}><option value="">All categories</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select>{sp.orderId && <input type="hidden" name="orderId" value={sp.orderId} />}<button className="btn">Search</button>{(sp.orderId || sp.buyerId) && <Link className="btn" href="/documents">Show all</Link>}</form>
    <Table head={["Title", "Category", "Tags", "Linked to", "Versions", "Updated", "New version"]} empty="No documents.">{[...groups.values()].map(([d, ...old]) => <tr key={d.groupKey}>
      <td><a className="font-medium text-accent" href={`/api/documents/${d.id}`} target="_blank">{d.title}</a> {d.restricted && <Badge tone="red">Managers only</Badge>}<div className="text-xs text-slate-500">{d.fileName}</div></td><td>{d.category}</td><td>{d.tags}</td>
      <td>{orders.find((o) => o.id === d.orderId)?.internalNo} {buyers.find((b) => b.id === d.buyerId)?.name}</td><td>v{d.versionNo}{old.map((o) => <a key={o.id} className="ml-2 text-xs text-accent" href={`/api/documents/${o.id}`}>v{o.versionNo}</a>)}</td><td>{iso(d.createdAt)}<div className="text-xs text-slate-500">{d.userName}</div></td>
      <td>{can(u.role, "upload") && <form action={uploadDocument} className="flex gap-1"><input type="hidden" name="groupKey" value={d.groupKey} /><input className="input w-44" type="file" name="file" required aria-label={`New version of ${d.title}`} /><button className="btn">Add</button></form>}</td></tr>)}</Table></div>;
}
