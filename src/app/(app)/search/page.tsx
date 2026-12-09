import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { search } from "@/lib/search";
export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const u = await requireUser(), q = (await searchParams).q?.trim() ?? "";
  const hits = q.length < 2 ? [] : await search(q, u.orgId, can(u.role, "approve"));
  return <><h1 className="mb-3 page-title text-2xl font-semibold">Search: {q}</h1><div className="card divide-y divide-edge">{hits.map((h) => <Link key={h.href + h.label} href={h.href} className="block px-4 py-2 text-sm hover:bg-slate-50">{h.label}</Link>)}{!hits.length && <p className="p-4 text-sm text-slate-500">{q.length < 2 ? "Type at least two characters." : "No results."}</p>}</div></>;
}
