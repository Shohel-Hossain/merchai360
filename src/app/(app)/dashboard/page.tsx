import Link from "next/link";
import Decimal from "decimal.js";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { iso, today } from "@/lib/dates";
import { orderValue } from "@/lib/order";
import { convert, type OrgSettings } from "@/lib/fx";
import { buildReport, moneyByCurrency } from "@/lib/reports";
import { control, isOpen } from "@/lib/control";
import { loadControl } from "@/lib/control-load";
import { aiConfigured } from "@/lib/ai/provider";
import { can } from "@/lib/permissions";
import { pretty } from "@/lib/resources";
import { Badge, Flash, Table } from "@/components/ui";
import { Bars } from "@/components/charts";
import { Live } from "@/components/live";
import { Briefing } from "@/components/briefing";
import { catchUp } from "@/lib/automation";

const TONE = { RED: "red", AMBER: "amber", GREEN: "green" } as const;
const AREAS = ["TNA", "Sample", "Material", "Costing", "Shipment", "Tech pack", "Reminder"];

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await requireUser(), now = today(), sp = await searchParams;
  const buyerId = sp.buyerId || "", ownerId = sp.ownerId || "", area = AREAS.includes(sp.area ?? "") ? sp.area! : "";
  const settings = u.org.settings as OrgSettings, base = settings.base || "USD";
  const edit = can(u.role, "edit");
  let [input, buyers, people, profit] = await Promise.all([
    loadControl(u.orgId, u.id, { buyerId, ownerId }), db.buyer.findMany({ where: { orgId: u.orgId }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { orgId: u.orgId, active: true }, select: { id: true, name: true } }), buildReport("profitability", u.orgId, { buyerId }),
  ]);
  // Anything records already prove is brought up to date before the page is drawn.
  const auto = edit ? await catchUp(u, input) : { calendars: 0, steps: 0 };
  if (auto.calendars || auto.steps) input = await loadControl(u.orgId, u.id, { buyerId, ownerId });
  const c = control(input, now), k = c.kpi;
  const open = input.orders.filter((o) => isOpen(o.status)), live = input.orders.filter((o) => o.status !== "CANCELLED");
  const percent = (v: number | null) => (v == null ? "—" : `${v}%`);
  const link = (p: Record<string, string>) => `/dashboard?${new URLSearchParams(Object.entries({ buyerId, ownerId, area, ...p }).filter(([, v]) => v))}`;
  const actions = area ? c.actions.filter((a) => a.area === area) : c.actions;
  const limit = sp.all ? 200 : 12;

  const top: [string, string | number, string, string, string][] = [
    ["Running orders", k.openOrders, `${k.openPieces.toLocaleString("en-US")} pieces`, "/orders", ""],
    ["Open order value", moneyByCurrency(open), "by order currency", "/reports/order-status", ""],
    ["Shipping within 30 days", k.ship30, "includes late orders", "/reports/shipment", k.ship30 ? "border-l-amber-400" : ""],
    ["Overdue TNA tasks", k.overdue, `${c.actions.length} actions in total`, "/tna", k.overdue ? "border-l-red-500" : "border-l-emerald-500"],
  ];
  const rates: [string, string][] = [["TNA done on time", percent(k.tnaOnTime)], ["Shipped on time", percent(k.shipOnTime)], ["Samples passed first time", percent(k.sampleFirstPass)], ["Material received", percent(k.materialIn)]];
  const waiting: [string, number, string][] = [["Samples with buyer", k.awaitingBuyer, "/samples?status=SUBMITTED"], ["Costings to approve", k.awaitingApproval, "/reports/approvals"], ["Tech packs to review", k.packsInReview, "/techpacks"]];

  const months = Array.from({ length: 12 }, (_, i) => iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1))).slice(0, 7));
  let unconverted = 0;
  const value = (o: (typeof live)[number]) => { const x = convert(orderValue(o.quantity, o.unitPrice), o.currency, settings); if (!x) unconverted++; return x ?? new Decimal(0); };
  const monthly = months.map((m) => ({ label: m.slice(2), value: live.filter((o) => iso(o.shipmentDate).startsWith(m)).reduce((a, o) => a.add(value(o)), new Decimal(0)).toDecimalPlaces(0).toNumber() }));
  const byBuyer = buyers.map((b) => ({ label: b.name.slice(0, 14), value: open.filter((o) => o.buyerId === b.id).reduce((a, o) => a + o.quantity, 0) })).filter((x) => x.value).sort((a, b) => b.value - a.value).slice(0, 8);
  const pipeline = ["NEW", "CONFIRMED", "IN_PRODUCTION", "SHIPPED", "CLOSED"].map((s) => ({ label: pretty(s), value: input.orders.filter((o) => o.status === s).length }));

  const team = people.map((p) => { const mine = c.orders.filter((h) => h.order.merchandiserId === p.id); return { ...p, orders: mine.length, red: mine.filter((h) => h.light === "RED").length, overdue: mine.reduce((a, h) => a + h.order.tna.filter((t) => t.status !== "DONE" && t.planned < now).length, 0) }; }).filter((p) => p.orders);
  const sampleStates = ["REQUESTED", "IN_PROGRESS", "SUBMITTED", "APPROVED", "REJECTED"];
  const sampleTypes = [...new Set(input.samples.map((s) => s.type))];
  const at = new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka" });

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-semibold">Merchandising control room</h1><p className="text-sm text-slate-500">{iso(now)}, Bangladesh time</p></div><Live at={at} /></div>
    <Flash notice={sp.notice ?? (auto.calendars || auto.steps ? `Updated automatically: ${auto.calendars} TNA calendar(s) created, ${auto.steps} step(s) ticked.` : undefined)} error={sp.error} />
    <div className="flex flex-wrap items-center justify-between gap-2">
      <form className="flex flex-wrap gap-2"><select className="input w-44" name="buyerId" aria-label="Buyer filter" defaultValue={buyerId}><option value="">All buyers</option>{buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <select className="input w-44" name="ownerId" aria-label="Merchandiser filter" defaultValue={ownerId}><option value="">All merchandisers</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="btn">Filter</button></form>
      <div className="flex flex-wrap gap-2">{edit && <Link className="btn-primary" href="/orders/new">New order</Link>}<a className="btn" href="/api/report/daily-actions?format=xlsx">Action list (Excel)</a></div>
    </div>

    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{top.map(([l, n, s, h, tone]) => <Link key={l} href={h} className={`card border-l-4 p-4 hover:border-accent ${tone || "border-l-indigo-500"}`}><div className="text-sm text-slate-500">{l}</div><div className="mt-1 break-words text-2xl font-semibold">{n}</div><div className="text-xs text-slate-500">{s}</div></Link>)}</div>

    <div className="grid gap-3 lg:grid-cols-3">
      <section className="card p-4"><h2 className="font-semibold">Order health</h2>
        <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${k.red} red, ${k.amber} amber, ${k.green} green`}>{([["bg-red-500", k.red], ["bg-amber-400", k.amber], ["bg-emerald-500", k.green]] as const).map(([cls, n]) => n > 0 && <span key={cls} className={cls} style={{ flexGrow: n }} />)}</div>
        <dl className="mt-3 grid grid-cols-3 text-center">{([["Red: act today", k.red, "text-red-700"], ["Amber: watch", k.amber, "text-amber-700"], ["Green: on track", k.green, "text-emerald-700"]] as const).map(([l, n, cls]) => <div key={l}><dd className={`text-2xl font-semibold ${cls}`}>{n}</dd><dt className="text-xs text-slate-500">{l}</dt></div>)}</dl></section>
      <section className="card p-4"><h2 className="font-semibold">Performance</h2><dl className="mt-3 grid grid-cols-2 gap-3">{rates.map(([l, v]) => <div key={l}><dd className="text-xl font-semibold">{v}</dd><dt className="text-xs text-slate-500">{l}</dt></div>)}</dl></section>
      <section className="card p-4"><h2 className="font-semibold">Waiting for a decision</h2><ul className="mt-2 divide-y divide-slate-100">{waiting.map(([l, n, h]) => <li key={l}><Link href={h} className="flex justify-between py-2 hover:text-accent"><span>{l}</span><b>{n}</b></Link></li>)}</ul></section>
    </div>

    <Briefing ai={aiConfigured() && edit} buyerId={buyerId} ownerId={ownerId} />

    <section className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Today&apos;s actions</h2>
      <nav className="flex flex-wrap gap-1" aria-label="Action type">{["", ...AREAS].map((a) => { const n = a ? c.actions.filter((x) => x.area === a).length : c.actions.length; return (!a || n > 0) && <Link key={a} scroll={false} href={link({ area: a, all: "" })} className={`rounded-full border px-3 py-1 text-xs ${area === a ? "border-accent bg-indigo-50 font-semibold text-accent" : "bg-white"}`}>{a || "All"} {n}</Link>; })}</nav></div>
      <Table head={["Priority", "Area", "Order / style", "What needs doing", "Date", ""]} empty="Nothing needs action right now.">{actions.slice(0, limit).map((a, i) => <tr key={i}><td><Badge value={a.level} /></td><td>{a.area}</td><td>{a.ref || "—"}</td><td className="min-w-56">{a.text}</td><td className="whitespace-nowrap">{iso(a.due) || "—"}</td><td className="whitespace-nowrap"><Link className="text-accent" href={a.href}>Open</Link>{edit && a.email && <Link className="ml-3 text-accent" href={a.email}>Draft email</Link>}</td></tr>)}</Table>
      {actions.length > limit && <Link scroll={false} className="text-sm text-accent" href={link({ all: "1" })}>Show all {actions.length}</Link>}</section>

    <section className="space-y-2"><h2 className="text-lg font-semibold">Order tracker</h2>
      <Table head={["Health", "Order", "Qty", "Ship date", "TNA", "Material", "PP sample", "Costing", "Next step and flags"]} empty="No running orders. Add an order and its TNA calendar is created for you.">{c.orders.slice(0, 50).map((h) => <tr key={h.order.id} className="align-top">
        <td><Badge tone={TONE[h.light]}>{h.light}</Badge></td><td className="min-w-36"><Link className="whitespace-nowrap text-accent" href={`/orders/${h.order.id}`}>{h.order.internalNo}</Link><div className="text-xs text-slate-500">{h.order.buyer.name}<br />{h.order.styleNo}</div></td><td>{h.order.quantity.toLocaleString("en-US")}</td>
        <td className="whitespace-nowrap">{iso(h.order.shipmentDate)}<div className={`text-xs ${h.daysLeft < 0 ? "font-semibold text-red-700" : "text-slate-500"}`}>{h.daysLeft < 0 ? `${-h.daysLeft} days late` : `${h.daysLeft} days left`}</div></td>
        <td>{h.tnaPct == null ? "—" : <div className="w-16"><div className="h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-accent" style={{ width: `${h.tnaPct}%` }} /></div><span className="text-xs">{h.tnaPct}%</span></div>}</td>
        <td>{percent(h.materialPct)}</td><td>{h.pp}</td><td>{h.costing}</td>
        <td className="min-w-64">{h.next ? <div>{h.next} <span className="whitespace-nowrap text-xs text-slate-500">{iso(h.nextDate)}</span></div> : null}<div className="text-xs text-slate-600">{h.reasons.slice(0, 3).join(". ") || "On track"}{h.reasons.length > 3 && ` (+${h.reasons.length - 3} more)`}</div></td></tr>)}</Table></section>

    <div className="grid gap-3 xl:grid-cols-2">
      <section className="card p-3"><h2 className="font-semibold">Pieces to ship, next 12 weeks</h2><p className="text-xs text-slate-500">By week starting date. Late orders are in the first bar.</p><Bars data={c.weeks.some((w) => w.value) ? c.weeks : []} name="pieces" /></section>
      <section className="card p-3"><h2 className="font-semibold">Monthly order value ({base}, by shipment month)</h2><Bars data={monthly.some((m) => m.value) ? monthly : []} name={base} />{unconverted > 0 && <p className="text-xs text-amber-700">Some orders are left out: add exchange rates in Settings.</p>}</section>
      <section className="card p-3"><h2 className="font-semibold">Running pieces by buyer</h2><Bars data={byBuyer} name="pieces" /></section>
      <section className="card p-3"><h2 className="font-semibold">Orders by status</h2><Bars data={input.orders.length ? pipeline : []} name="orders" /></section>
    </div>

    <div className="grid gap-3 xl:grid-cols-2">
      <section className="min-w-0 space-y-2"><h2 className="text-lg font-semibold">Sample pipeline</h2><Table head={["Type", ...sampleStates.map(pretty)]} empty="No samples yet.">{sampleTypes.map((t) => <tr key={t}><td>{pretty(t)}</td>{sampleStates.map((s) => <td key={s}>{input.samples.filter((x) => x.type === t && x.status === s).length || "—"}</td>)}</tr>)}</Table></section>
      <section className="min-w-0 space-y-2"><h2 className="text-lg font-semibold">Merchandiser workload</h2><Table head={["Merchandiser", "Running orders", "Red orders", "Overdue tasks"]} empty="No orders are assigned.">{team.map((p) => <tr key={p.id}><td><Link className="text-accent" href={link({ ownerId: p.id })}>{p.name}</Link></td><td>{p.orders}</td><td className={p.red ? "text-red-700" : ""}>{p.red}</td><td>{p.overdue}</td></tr>)}</Table></section>
    </div>

    <section className="space-y-2"><h2 className="text-lg font-semibold">Order profitability</h2><Table head={["Order", "Style", "Unit price", "Currency", "Profit / pc", "Total profit", "Margin %", "Basis"]} empty="No orders.">{profit![0].rows.slice(0, 8).map((r, i) => <tr key={i}>{[0, 1, 3, 4, 6, 7, 8, 9].map((x) => <td key={x}>{r[x] ?? "—"}</td>)}</tr>)}</Table></section>

    <p className="text-xs text-slate-500">Automatic: a new order gets its TNA calendar (the buyer&apos;s template if there is one). Confirming an order, booking or receiving materials, submitting or approving samples and shipping tick the matching TNA steps. A step you reopen is left to you. A step ticked without a recorded date shows the day it was detected and is left out of the on-time rate. Nothing is approved or emailed automatically.</p>
  </div>;
}
