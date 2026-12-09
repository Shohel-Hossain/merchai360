import Link from "next/link";
import { REPORTS } from "@/lib/reports";
export default function Reports() {
  return <><h1 className="mb-4 page-title text-2xl font-semibold">Reports & analytics</h1><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Object.entries(REPORTS).map(([k, l]) => <Link key={k} href={`/reports/${k}`} className="card block p-4 font-semibold hover:border-accent">{l}</Link>)}</div></>;
}
