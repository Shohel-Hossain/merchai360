import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import { iso } from "@/lib/dates";
import { Flash, Table } from "@/components/ui";
import { Submit } from "@/components/submit";
import { uploadWorkbook } from "../../mod/actions";
export default async function Excel({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser("edit"), sp = await searchParams;
  const list = await db.workbook.findMany({ where: { orgId: u.orgId }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, userName: true, createdAt: true }, take: 100 });
  return <div className="space-y-4"><h1 className="page-title text-2xl font-semibold">Excel Assistant</h1><Flash error={sp.error} />
    {can(u.role, "upload") && <form action={uploadWorkbook} className="card flex flex-wrap items-end gap-2 p-3"><label><span className="label">.xlsx or .csv, up to 5 MB</span><input className="input" type="file" name="file" accept=".xlsx,.csv" required /></label><Submit>Upload</Submit></form>}
    <p className="text-sm text-slate-500">Costing and consumption sheets can be generated from the <Link className="text-accent" href="/costing">Costing</Link> and <Link className="text-accent" href="/consumption">Consumption</Link> screens.</p>
    <Table head={["File", "By", "Date"]} empty="No files yet.">{list.map((w) => <tr key={w.id}><td><Link className="text-accent" href={`/excel/${w.id}`}>{w.name}</Link></td><td>{w.userName}</td><td>{iso(w.createdAt)}</td></tr>)}</Table></div>;
}
