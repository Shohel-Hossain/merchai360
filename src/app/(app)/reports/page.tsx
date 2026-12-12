import Link from "next/link";
import { REPORTS } from "@/lib/reports";
export default function Reports() {
  return <><h1 className="mb-4 page-title text-2xl font-semibold">Reports & analytics</h1><section className="card mb-4 flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><h2 className="display font-semibold">Order to shipment workbook</h2><p className="text-sm text-slate-600">One Excel file: dashboard, orders, TNA, samples, materials, production, inspections and LC.</p></div><a className="btn-primary btn" href="/api/master-workbook">Download Excel</a></section><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{Object.entries(REPORTS).map(([k, l]) => <Link key={k} href={`/reports/${k}`} className="card block p-4 font-semibold hover:border-accent">{l}</Link>)}</div></>;
}
