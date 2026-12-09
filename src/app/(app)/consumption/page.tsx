import Link from "next/link";
import { CALCULATORS } from "@/lib/calculators";
export default function Library() {
  return <><h1 className="mb-1 page-title text-2xl font-semibold">Consumption calculators</h1><p className="mb-4 text-sm text-slate-500">These are common methods. Constructions differ, so check each formula against your factory practice.</p>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{CALCULATORS.map((c) => <Link key={c.id} href={`/consumption/${c.id}`} className="card block p-4 hover:border-accent"><h2 className="font-semibold">{c.name}</h2><p className="mt-1 line-clamp-2 text-xs text-slate-500">{c.formula}</p></Link>)}</div></>;
}
