import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { today, iso } from "@/lib/dates";
import { control } from "@/lib/control";
import { loadControl } from "@/lib/control-load";
import { can } from "@/lib/permissions";
import { aiConfigured } from "@/lib/ai/provider";
import { OrderReview } from "@/components/order-review";

export const metadata = { title: "Risk board" };

export default async function Risk() {
  const u = await requireUser(), now = today(), edit = can(u.role, "edit");
  const [input, people] = await Promise.all([loadControl(u.orgId, u.id), db.user.findMany({ where: { orgId: u.orgId }, select: { id: true, name: true } })]);
  const c = control(input, now), name = new Map(people.map((p) => [p.id, p.name]));
  const rank = { RED: 0, AMBER: 1, GREEN: 2 } as const;
  const risky = c.orders.filter((h) => h.light !== "GREEN").sort((a, b) => rank[a.light] - rank[b.light] || a.daysLeft - b.daysLeft);
  const ai = aiConfigured();
  return <div className="space-y-4">
    <div><h1 className="page-title text-2xl font-semibold">Risk board</h1>
      <p className="mt-1 text-sm text-slate-600">Every running order that is red or amber, with the reason, the owner and the next step. {risky.length ? `${risky.filter((h) => h.light === "RED").length} red, ${risky.filter((h) => h.light === "AMBER").length} amber.` : ""}</p></div>
    {!risky.length && <p className="card p-4 text-sm">No red or amber orders right now. Every running order is on track.</p>}
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">{risky.map((h) => { const acts = c.actions.filter((a) => a.ref === h.order.internalNo && a.level === "HIGH").slice(0, 3);
      return <article key={h.order.id} className={`card min-w-0 border-l-4 p-4 ${h.light === "RED" ? "border-l-red-500" : "border-l-amber-400"}`}>
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><Link href={`/orders/${h.order.id}`} className="display text-lg font-semibold text-accent">{h.order.internalNo}</Link>
          <p className="truncate text-sm text-slate-600">{h.order.buyer.name}, {h.order.styleNo}, {h.order.quantity.toLocaleString("en-US")} pcs</p></div>
          <div className="shrink-0 text-right text-sm"><p className={`font-semibold ${h.daysLeft < 0 ? "text-red-600" : ""}`}>{h.daysLeft < 0 ? `${-h.daysLeft} days late` : `${h.daysLeft} days left`}</p><p className="text-xs text-slate-500">Ship {iso(h.order.shipmentDate)}</p></div></div>
        <p className="mt-2 text-xs text-slate-500">Owner: {(h.order.merchandiserId && name.get(h.order.merchandiserId)) || "Not assigned"}</p>
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">{h.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
        {h.next && <p className="mt-2 text-sm">Next: <Link className="font-medium underline underline-offset-2" href={`/tna/${h.order.id}`}>{h.next}</Link></p>}
        {acts.length > 0 && <ul className="mt-2 space-y-1 text-sm">{acts.map((a, i) => <li key={i}><Link className="text-accent hover:underline" href={a.href}>{a.area}: {a.text}</Link></li>)}</ul>}
        {edit && <details className="mt-3"><summary className="btn inline-flex cursor-pointer">AI recovery plan</summary><div className="mt-2"><OrderReview orderId={h.order.id} ai={ai} mode="recovery" /></div></details>}
      </article>; })}</div>
  </div>;
}
