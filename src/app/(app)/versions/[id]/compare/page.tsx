import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { versionForOrg } from "@/lib/scope";
import { compareItems } from "@/lib/compare";
import { Badge, Table } from "@/components/ui";

export default async function Compare({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ with?: string }> }) {
  const u = await requireUser();
  const v = await versionForOrg((await params).id, u.orgId);
  const others = await db.techPackVersion.findMany({ where: { techPackId: v.techPackId, id: { not: v.id } }, orderBy: { versionNo: "desc" }, select: { id: true, versionNo: true } });
  const wanted = (await searchParams).with;
  const other = others.find((o) => o.id === wanted) ?? others.find((o) => o.versionNo < v.versionNo) ?? others[0];
  if (!other) return <p>Upload a second version to compare.</p>;
  const [from, to] = other.versionNo < v.versionNo ? [other, v] : [v, other];
  const [a, b] = await Promise.all([from, to].map((x) => db.extractedItem.findMany({ where: { versionId: x.id } })));
  const changes = compareItems(a, b);
  const groups = [["MEASUREMENT", "Measurement changes"], ["FIELD", "Specification changes"], ["BOM", "BOM changes"]];
  return (
    <div className="space-y-4">
      <div><Link className="text-sm text-accent" href={`/versions/${v.id}`}>← Back to {v.techPack.styleNumber} v{v.versionNo}</Link><h1 className="page-title text-2xl font-semibold">v{from.versionNo} → v{to.versionNo}</h1></div>
      <div className="flex gap-2 text-sm">Compare with: {others.map((o) => <Link key={o.id} href={`?with=${o.id}`} className={`rounded px-2 ${o.id === other.id ? "bg-navy text-white" : "bg-slate-200"}`}>v{o.versionNo}</Link>)}</div>
      <p className="text-sm text-slate-500">Includes entries not yet reviewed; rejected entries are left out. Check unconfirmed changes against both files.</p>
      {groups.map(([k, title]) => { const rows = changes.filter((c) => c.kind === k); return (
        <section key={k}><h2 className="mb-2 font-semibold">{title} ({rows.length})</h2>
          <Table head={["Change", "Item", "Size", `v${from.versionNo}`, `v${to.versionNo}`, ...(k === "MEASUREMENT" ? ["Difference"] : [])]} empty="No changes.">
            {rows.map((c, i) => <tr key={i} className={c.beyondTolerance ? "bg-red-50" : ""}><td><Badge tone={c.type === "ADDED" ? "green" : c.type === "REMOVED" ? "red" : "amber"}>{c.type}</Badge></td><td>{c.name}</td><td>{c.size}</td><td>{c.before || "—"}</td><td className="font-medium">{c.after || "—"}</td>
              {k === "MEASUREMENT" && <td>{c.delta} {c.beyondTolerance === true && <Badge tone="red">Beyond old tolerance</Badge>}{c.beyondTolerance === false && <Badge>Within old tolerance</Badge>}</td>}</tr>)}
          </Table></section>); })}
    </div>
  );
}
