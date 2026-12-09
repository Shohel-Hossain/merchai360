import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Table } from "@/components/ui";

export default async function Home({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const u = await requireUser();
  const q = (await searchParams).q?.trim() ?? "";
  const has = { contains: q, mode: "insensitive" as const };
  const packs = await db.techPack.findMany({
    where: { orgId: u.orgId, ...(q ? { OR: [{ buyerName: has }, { styleNumber: has }, { title: has }] } : {}) },
    orderBy: { createdAt: "desc" },
    include: { versions: { orderBy: { versionNo: "desc" }, take: 1, omit: { fileData: true }, include: { _count: { select: { items: { where: { status: "PENDING" } }, issues: { where: { resolved: false } } } } } } },
  });
  const latest = packs.flatMap((p) => p.versions);
  const stats = [["Styles", packs.length], ["Approved", latest.filter((v) => v.status === "APPROVED").length], ["Entries awaiting review", latest.reduce((a, v) => a + v._count.items, 0)], ["Open issues", latest.reduce((a, v) => a + v._count.issues, 0)]];
  return (
    <>
      <h1 className="mb-4 page-title text-2xl font-semibold">Tech packs</h1>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([l, n]) => <div key={l} className="card p-4"><div className="text-2xl font-semibold">{n}</div><div className="text-xs text-slate-500">{l}</div></div>)}</div>
      <form className="mb-3 flex max-w-md gap-2"><input className="input" name="q" defaultValue={q} placeholder="Search buyer, style or title" /><button className="btn">Search</button></form>
      <Table head={["Style", "Buyer", "Title", "Latest", "Status", "To review", "Open issues"]} empty={q ? "No matching tech packs." : "No tech packs yet. Use Upload to add one."}>
        {packs.map((p) => { const v = p.versions[0]; return v && (
          <tr key={p.id}><td><Link className="font-medium text-accent hover:underline" href={`/versions/${v.id}`}>{p.styleNumber}</Link></td><td>{p.buyerName}</td><td>{p.title}</td><td>v{v.versionNo}</td>
            <td><Badge value={v.status} /> {v.isDemo && <Badge tone="amber">Demo data</Badge>}</td><td>{v._count.items}</td><td>{v._count.issues}</td></tr>
        ); })}
      </Table>
    </>
  );
}
