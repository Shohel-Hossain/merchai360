import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import { iso, today } from "@/lib/dates";
import { pretty } from "@/lib/resources";
import { AUTO_MAX, AUTO_MIN, plan, STAGES } from "@/lib/aql";
import { Badge, Flash, Table } from "@/components/ui";
import { InspectionForm } from "@/components/inspection-form";
import { deleteInspection } from "../../mod/quick";

export default async function Inspections({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await requireUser(), sp = await searchParams, edit = can(u.role, "edit");
  const orders = await db.order.findMany({ where: { orgId: u.orgId, status: { not: "CANCELLED" } }, include: { buyer: true, inspections: { orderBy: [{ date: "desc" }, { createdAt: "desc" }] } }, orderBy: { shipmentDate: "desc" }, take: 200 });
  const o = orders.find((x) => x.id === sp.orderId) ?? orders.find((x) => ["CONFIRMED", "IN_PRODUCTION"].includes(x.status)) ?? orders[0];
  return <div className="space-y-5">
    <div><h1 className="page-title text-2xl font-semibold">Quality inspection (AQL)</h1><p className="max-w-2xl text-sm text-slate-600">Enter the lot size and the defective pieces found. Sample size, accept numbers and pass or fail are worked out for you. A passed final inspection ticks the TNA step; a failure is flagged on the dashboard.</p></div>
    <Flash notice={sp.notice} error={sp.error} />
    {!o ? <p className="card p-8 text-center text-sm text-slate-500">No orders yet. <Link className="text-accent" href="/orders/new">Add an order</Link> first.</p> : <>
      <form className="flex flex-wrap items-end gap-2"><label className="min-w-60"><span className="label">Order</span><select className="input" name="orderId" defaultValue={o.id} key={o.id}>{orders.map((x) => <option key={x.id} value={x.id}>{x.internalNo}, {x.buyer.name}, {x.styleNo}</option>)}</select></label><button className="btn">Show</button></form>
      {edit && <InspectionForm key={o.id + o.inspections.length} orderId={o.id} quantity={o.quantity} today={iso(today())} />}
      <section className="space-y-2"><h2 className="text-lg font-semibold">Inspections of {o.internalNo}</h2><Table head={["Date", "Stage", "Lot", "Sample", "Critical", "Major (accept)", "Minor (accept)", "Result", "Inspector", "Comments", ""]} empty="No inspections yet.">{o.inspections.map((i) => <tr key={i.id}><td className="whitespace-nowrap">{iso(i.date)}</td><td>{pretty(i.stage)}</td><td>{i.lotSize}</td><td>{i.sampleSize}</td><td>{i.critical}</td><td className="whitespace-nowrap">{i.major} ({i.majorAccept}), AQL {i.majorAql}</td><td>{i.minor} ({i.minorAccept})</td><td><Badge tone={i.result === "PASS" ? "green" : "red"}>{i.result}</Badge></td><td>{i.inspector}</td><td className="min-w-40">{i.comments}</td><td>{edit && <form action={deleteInspection}><input type="hidden" name="id" value={i.id} /><input type="hidden" name="orderId" value={o.id} /><button className="text-sm text-red-700">Remove</button></form>}</td></tr>)}</Table></section>
    </>}
    <details className="card p-4"><summary className="cursor-pointer font-semibold">Sampling table used (normal inspection, general level II)</summary><p className="my-2 text-xs text-slate-500">Lots from {AUTO_MIN} to {AUTO_MAX.toLocaleString("en-US")} pieces. Minor defects use AQL 4.0, and any critical defect fails the lot. Always follow your buyer&apos;s own manual where it differs.</p>
      <Table head={["Lot size", "Sample", "Accept, AQL 1.5", "Accept, AQL 2.5", "Accept, AQL 4.0"]} empty="">{([[151, 280], [281, 500], [501, 1200], [1201, 3200], [3201, 10000], [10001, 35000]] as const).map(([a, b]) => { const x = plan(a, "1.5")!, y = plan(a, "2.5")!; return <tr key={a}><td>{a} to {b}</td><td>{x.sampleSize}</td><td>{x.majorAccept}</td><td>{y.majorAccept}</td><td>{y.minorAccept}</td></tr>; })}</Table><p className="mt-1 text-xs text-slate-500">Stages: {STAGES.map(pretty).join(", ")}.</p></details>
  </div>;
}
