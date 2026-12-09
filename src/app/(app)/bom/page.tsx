import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Table } from "@/components/ui";
import { totalsByCurrency } from "@/lib/bom";
export default async function Boms() {
  const u = await requireUser();
  const versions = await db.techPackVersion.findMany({ where: { techPack: { orgId: u.orgId } }, include: { techPack: true, bomLines: true }, omit: { fileData: true }, orderBy: [{ createdAt: "desc" }] });
  return <><h1 className="mb-1 page-title text-2xl font-semibold">Bills of materials</h1><p className="mb-4 text-sm text-slate-500">Each tech pack version has its own BOM covering fabric, trims, accessories and packaging. For a style without a document, upload any reference file and add the lines by hand.</p>
    <Table head={["Style", "Version", "Lines", "Approved", "Order qty", "Material value"]} empty="Upload a tech pack to start a BOM.">{versions.map((v) => { const t = totalsByCurrency(v.bomLines, v.orderQty); return <tr key={v.id}><td><Link className="font-medium text-accent" href={`/versions/${v.id}?tab=bom`}>{v.techPack.styleNumber}</Link></td><td>v{v.versionNo}</td><td>{v.bomLines.length}</td><td>{v.bomLines.filter((l) => l.status === "CONFIRMED").length}</td><td>{v.orderQty ?? "—"}</td><td>{t.totals.map((x) => `${x.total.toFixed(2)} ${x.currency}`).join(" + ") || "—"}{t.incomplete > 0 && <span className="text-xs text-amber-700"> ({t.incomplete} incomplete)</span>}</td></tr>; })}</Table></>;
}
