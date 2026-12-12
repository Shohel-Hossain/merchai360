import "@fontsource-variable/bricolage-grotesque";
import "./dashboard.css";
import Link from "next/link";
import Decimal from "decimal.js";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { iso, today, addDays } from "@/lib/dates";
import { orderValue } from "@/lib/order";
import { convert, type OrgSettings } from "@/lib/fx";
import { buildReport, moneyByCurrency } from "@/lib/reports";
import { control, isOpen, upcoming, type Action } from "@/lib/control";
import { loadControl } from "@/lib/control-load";
import { followups } from "@/lib/followups";
import { catchUp, describe } from "@/lib/automation";
import { aiConfigured } from "@/lib/ai/provider";
import { can } from "@/lib/permissions";
import { pretty } from "@/lib/resources";
import { Badge, Flash, Table } from "@/components/ui";
import { Bars } from "@/components/charts";
import { Live } from "@/components/live";
import { Briefing } from "@/components/briefing";
import { FollowupCard } from "@/components/followup-card";
import { Icon3D } from "@/components/icons3d";
import { Submit } from "@/components/submit";
import { quickUpdate } from "../../mod/quick";

const TONE = { RED: "red", AMBER: "amber", GREEN: "green" } as const;
const AREAS = ["LC", "Inspection", "Production", "TNA", "Sample", "Material", "Costing", "Shipment", "Tech pack", "Reminder"];
const PIPE = [["NEW", "Received"], ["CONFIRMED", "Confirmed"], ["IN_PRODUCTION", "In production"], ["SHIPPED", "Shipped"]] as const;
const TABS = [["today", "Today"], ["orders", "Orders"], ["followups", "Follow-ups"], ["analytics", "Analytics"]] as const;
const KIND = { Ship: "border-red-500", Sample: "border-violet-500", Material: "border-amber-500", TNA: "border-indigo-500", Reminder: "border-slate-400" } as const;
const TILES = [["New order", "/orders/new", "box"], ["Import Excel", "/import-orders", "chart"], ["New sample", "/samples/new", "tee"], ["New booking", "/bookings/new", "spool"], ["Production", "/production", "calendar"], ["Costing", "/costing", "coin"], ["Write email", "/email", "mail"]] as const;
const day = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await requireUser(), now = today(), sp = await searchParams;
  const buyerId = sp.buyerId || "", ownerId = sp.ownerId || "", area = AREAS.includes(sp.area ?? "") ? sp.area! : "";
  const tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? "today";
  const edit = can(u.role, "edit"), settings = u.org.settings as OrgSettings, base = settings.base || "USD";
  // Anything records already prove is brought up to date before the page is drawn.
  const auto = edit ? await catchUp(u) : null, did = auto ? describe(auto) : "";
  const input = await loadControl(u.orgId, u.id, { buyerId, ownerId });
  const [buyers, people, suppliers] = await Promise.all([
    db.buyer.findMany({ where: { orgId: u.orgId }, orderBy: { name: "asc" } }),
    db.user.findMany({ where: { orgId: u.orgId, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.supplier.findMany({ where: { orgId: u.orgId } }),
  ]);
  const c = control(input, now), k = c.kpi;
  const chase = followups(input, buyerId ? buyers.filter((b) => b.id === buyerId) : buyers, suppliers, now, u.role === "GUEST" ? "" : u.name);
  const events = upcoming(input, now), urgent = c.actions.filter((a) => a.level === "HIGH");
  const link = (p: Record<string, string>) => { const q = new URLSearchParams(Object.entries({ tab, buyerId, ownerId, area, ...p }).filter(([, v]) => v && v !== "today")).toString(); return q ? `/dashboard?${q}` : "/dashboard"; };
  const here = link({});
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", hour12: false }));
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const headline = !c.orders.length ? "No running orders yet. Add one, or import your order sheet." : urgent.length ? `${urgent.length} urgent task${urgent.length === 1 ? "" : "s"} today.` : "Nothing urgent today.";
  const first = urgent[0] ?? c.actions[0];
  const counts: Record<string, number> = { today: c.actions.length, orders: c.orders.length, followups: chase.length };

  const quick = (a: Action) => edit && a.quick && <form action={quickUpdate} className="inline"><input type="hidden" name="kind" value={a.quick.kind} /><input type="hidden" name="id" value={a.quick.id} /><input type="hidden" name="ret" value={here} /><Submit>{a.quick.label}</Submit></form>;

  return <div className="space-y-5">
    <Flash notice={sp.notice ?? (did ? `Updated automatically: ${did}.` : undefined)} error={sp.error} />
    <header className="desk p-4 sm:p-6 md:p-8">
      <svg className="thread" viewBox="0 0 800 300" preserveAspectRatio="none" aria-hidden="true"><path d="M-10 250 C 120 120, 230 330, 380 190 S 620 40, 810 120" /><circle cx="810" cy="120" r="5" /></svg>
      <div className="relative z-10 flex flex-wrap items-start justify-between gap-4 sm:gap-6">
        <div className="min-w-0 max-w-2xl"><p className="glass inline-block px-3 py-1 text-xs text-indigo-100">{day(now)} {now.getUTCFullYear()}, Dhaka</p>
          <h1 className="display mt-3 text-3xl font-semibold sm:text-4xl md:text-5xl">{greeting}{u.role === "GUEST" ? "" : `, ${u.name.split(" ")[0]}`}</h1>
          <p className="display mt-1 text-lg text-indigo-100 sm:mt-2 sm:text-2xl">{headline}</p>
          {first && <Link className="mt-4 flex w-fit max-w-full min-w-0 items-center rounded-full bg-white px-4 py-2 text-sm font-semibold text-navy shadow-lg transition hover:bg-indigo-50" href={first.href}><span className="mr-2 shrink-0 whitespace-nowrap text-xs font-medium text-accent">Start here</span><span className="min-w-0 truncate">{[first.ref, first.text].filter(Boolean).join(": ")}</span></Link>}</div>
        <dl className="flex gap-2 text-center">{([["Red", k.red, "bg-red-400"], ["Amber", k.amber, "bg-amber-300"], ["On track", k.green, "bg-emerald-400"]] as const).map(([l, n, dot]) => <div key={l} className="glass min-w-16 px-3 py-2"><dd className="display text-2xl font-semibold sm:text-3xl">{n}</dd><dt className="flex items-center justify-center gap-1 text-[11px] text-indigo-100"><span className={`h-1.5 w-1.5 rounded-full ${dot}`} />{l}</dt></div>)}</dl>
      </div>
      <dl className="relative z-10 mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:gap-3 lg:grid-cols-4">
        <div className="glass flex items-center gap-3 p-3"><div><dd className="display text-2xl font-semibold">{k.openPieces.toLocaleString("en-US")}</dd><dt className="text-xs text-indigo-100">Pieces running</dt></div></div>
        {([["Shipped on time", k.shipOnTime], ["TNA on time", k.tnaOnTime], ["Material in", k.materialIn]] as const).map(([l, v]) => <div key={l} className="glass flex items-center gap-3 p-3"><div className="ring" style={{ "--p": v ?? 0 } as React.CSSProperties}><b>{v == null ? "—" : `${v}%`}</b></div><dt className="text-xs leading-tight text-indigo-100">{l}</dt></div>)}
      </dl>
    </header>

    {edit && <nav aria-label="Quick actions" className="-mx-3 flex snap-x gap-2 overflow-x-auto px-3 pb-1 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-3 sm:overflow-visible sm:px-0 lg:grid-cols-7">{TILES.map(([l, h, icon]) => <Link key={h} href={h} className="tile card flex w-24 shrink-0 snap-start flex-col items-center gap-1 p-2 text-center text-xs font-medium hover:border-accent sm:w-auto sm:p-3 sm:text-sm"><Icon3D name={icon} size={38} />{l}</Link>)}</nav>}

    <section aria-label="Order pipeline" className="card p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="display text-base font-semibold">Order to shipment</h2>
        <div className="flex flex-wrap gap-2"><Link className="btn" href="/risk">Risk board</Link><a className="btn" href="/api/master-workbook">Download master Excel</a>{edit && <Link className="btn" href="/copilot">Ask AI</Link>}</div></div>
      <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{PIPE.map(([st, label]) => { const os = input.orders.filter((o) => o.status === st), pcs = os.reduce((a, o) => a + o.quantity, 0), late = st === "SHIPPED" ? 0 : os.filter((o) => o.shipmentDate < now).length;
        return <li key={st} className="min-w-0 rounded-xl border border-edge bg-white/70 p-3"><p className="truncate text-xs font-medium text-slate-500">{label}</p><p className="display text-2xl font-semibold">{os.length}</p><p className="truncate text-xs text-slate-500">{pcs.toLocaleString("en-US")} pcs{late ? <span className="ml-1 font-semibold text-red-600">{late} late</span> : null}</p></li>; })}</ol>
    </section>

    <div className="flex flex-wrap items-center justify-between gap-3"><Live at={new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka" })} />
      <form className="flex w-full gap-2 sm:w-auto"><input type="hidden" name="tab" value={tab} /><select className="input min-w-0 flex-1 sm:w-40 sm:flex-none" name="buyerId" aria-label="Buyer filter" defaultValue={buyerId} key={`b${buyerId}`}><option value="">All buyers</option>{buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
        <select className="input min-w-0 flex-1 sm:w-44 sm:flex-none" name="ownerId" aria-label="Merchandiser filter" defaultValue={ownerId} key={`o${ownerId}`}><option value="">All staff</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select><button className="btn">Filter</button></form></div>

    <nav aria-label="Dashboard sections" className="flex gap-1 overflow-x-auto border-b border-edge">{TABS.map(([key, label]) => <Link key={key} scroll={false} href={link({ tab: key, area: "" })} aria-current={tab === key ? "page" : undefined} className={`display whitespace-nowrap border-b-2 px-2.5 py-2 text-sm font-semibold sm:px-4 sm:text-base ${tab === key ? "border-accent text-accent" : "border-transparent text-slate-500 hover:text-navy"}`}>{label}{counts[key] ? <span className="ml-1.5 rounded-full bg-slate-200 px-1.5 text-xs text-navy">{counts[key]}</span> : null}</Link>)}</nav>

    {tab === "today" && Today()}
    {tab === "orders" && Orders()}
    {tab === "followups" && <section className="space-y-3"><p className="text-sm text-slate-600">Messages are written from your records: samples waiting 3 days or more, and deliveries late or due within 7 days. Read, edit, then send. Nothing is sent by itself.</p>
      {chase.length ? <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{chase.map((f) => <FollowupCard key={f.body} f={f} />)}</div> : <p className="card p-8 text-center text-sm text-slate-500">Nothing to chase right now.</p>}</section>}
    {tab === "analytics" && (await Analytics())}
  </div>;

  function Today() {
    const list = area ? c.actions.filter((a) => a.area === area) : c.actions, limit = sp.all ? 200 : 10;
    const days = Array.from({ length: 14 }, (_, i) => addDays(now, i));
    return <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="min-w-0 space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="display text-lg font-semibold">To do</h2>
          <nav className="-mx-3 flex gap-1 overflow-x-auto px-3 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" aria-label="Task type">{["", ...AREAS].map((a) => { const n = a ? c.actions.filter((x) => x.area === a).length : c.actions.length; return (!a || n > 0) && <Link key={a} scroll={false} href={link({ area: a, all: "" })} className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs ${area === a ? "border-accent bg-indigo-50 font-semibold text-accent" : "border-edge bg-white"}`}>{a || "All"} {n}</Link>; })}</nav></div>
          <ul className="card divide-y divide-edge">{list.slice(0, limit).map((a, i) => <li key={`${a.area}${a.ref}${a.text}${i}`} className={`row flex flex-wrap items-center gap-x-4 gap-y-2 border-l-4 px-3 py-3 sm:px-4 ${a.level === "HIGH" ? "border-l-red-500" : a.level === "MEDIUM" ? "border-l-amber-400" : "border-l-slate-300"}`}>
            <div className="min-w-0 flex-1 sm:min-w-52"><div className="break-words font-medium leading-snug">{a.text}</div><div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500"><b className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${a.level === "HIGH" ? "bg-red-50 text-red-700" : a.level === "MEDIUM" ? "bg-amber-50 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{a.level === "HIGH" ? "Urgent" : a.level === "MEDIUM" ? "Soon" : "Later"}</b><span>{a.area}</span>{a.ref && <span>{a.ref}</span>}{a.due && <span>Due {iso(a.due)}</span>}</div></div>
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none">{quick(a)}{edit && a.email && <Link className="btn" href={a.email}>Draft email</Link>}<Link className="btn" href={a.href}>Open</Link></div></li>)}
            {!list.length && <li className="p-8 text-center text-sm text-slate-500">Nothing needs action right now.</li>}</ul>
          {list.length > limit && <Link scroll={false} className="text-sm text-accent" href={link({ all: "1" })}>Show all {list.length}</Link>}</section>
        <aside className="min-w-0 space-y-4">
          <section className="card p-4"><h2 className="display font-semibold">Waiting for a decision</h2><ul className="mt-1 divide-y divide-edge">{([["Samples with buyer", k.awaitingBuyer, "/samples"], ["Costings to approve", k.awaitingApproval, "/reports/approvals"], ["Tech packs to review", k.packsInReview, "/techpacks"], ["Overdue TNA steps", k.overdue, "/tna"]] as const).map(([l, n, h]) => <li key={l}><Link href={h} className="flex justify-between py-2 text-sm hover:text-accent"><span>{l}</span><b>{n}</b></Link></li>)}</ul></section>
          {edit && <form action={quickUpdate} className="card space-y-2 p-4"><h2 className="display font-semibold">Remind me</h2><input type="hidden" name="kind" value="remind" /><input type="hidden" name="ret" value={here} /><input className="input" name="title" required maxLength={200} placeholder="Call the fabric mill" aria-label="Task" /><div className="flex gap-2"><input className="input" type="date" name="due" required defaultValue={iso(now)} min={iso(now)} aria-label="Date" /><Submit>Add</Submit></div></form>}
          <Briefing ai={aiConfigured() && edit} buyerId={buyerId} ownerId={ownerId} />
        </aside>
      </div>
      <section className="space-y-2"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="display text-lg font-semibold">Next 14 days</h2><p className="flex flex-wrap gap-3 text-xs text-slate-600">{Object.entries(KIND).map(([l, cls]) => <span key={l} className={`border-l-4 pl-1.5 ${cls}`}>{l}</span>)}</p></div>
        <div className="-mx-3 flex snap-x gap-2 overflow-x-auto px-3 pb-1 md:mx-0 md:grid md:grid-cols-7 md:overflow-visible md:px-0">{days.map((d, i) => { const list = events.filter((e) => e.date === iso(d)); return <div key={i} className={`card min-h-24 w-44 shrink-0 snap-start p-2 md:w-auto md:min-w-0 ${i === 0 ? "border-accent ring-1 ring-accent" : ""} ${list.length ? "" : "hidden md:block"}`}>
          <h3 className="text-xs font-semibold text-slate-600">{i === 0 ? "Today" : day(d)}</h3>
          <ul className="mt-1 space-y-1">{list.slice(0, 4).map((e, j) => <li key={j}><Link href={e.href} title={`${e.kind}: ${e.ref} ${e.text}`} className={`block border-l-4 pl-1.5 text-xs hover:bg-slate-50 ${KIND[e.kind]}`}><b className="block truncate">{e.ref || e.kind}</b><span className="line-clamp-2 text-slate-600">{e.text}</span></Link></li>)}
            {list.length > 4 && <li className="text-xs text-slate-500">+{list.length - 4} more</li>}</ul></div>; })}</div>
        {!events.length && <p className="text-sm text-slate-500">Nothing is scheduled in the next 14 days.</p>}</section>
    </div>;
  }

  function Orders() {
    const team = people.map((p) => { const mine = c.orders.filter((h) => h.order.merchandiserId === p.id); return { ...p, orders: mine.length, red: mine.filter((h) => h.light === "RED").length, overdue: mine.reduce((a, h) => a + h.order.tna.filter((t) => t.status !== "DONE" && t.planned < now).length, 0) }; }).filter((p) => p.orders);
    const states = ["REQUESTED", "IN_PROGRESS", "SUBMITTED", "APPROVED", "REJECTED"], types = [...new Set(input.samples.map((s) => s.type))];
    return <div className="space-y-5">
      <section className="space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="display text-lg font-semibold">Running orders: {k.openPieces.toLocaleString("en-US")} pieces, {moneyByCurrency(input.orders.filter((o) => isOpen(o.status)))}</h2>
        <div className="flex gap-2">{edit && <Link className="btn" href="/import-orders">Import Excel</Link>}<a className="btn" href="/api/report/daily-actions?format=xlsx">Download Excel</a></div></div>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{c.orders.slice(0, 50).map((h) => <article key={h.order.id} className={`card min-w-0 border-l-4 p-4 ${h.light === "RED" ? "border-l-red-500" : h.light === "AMBER" ? "border-l-amber-400" : "border-l-emerald-500"}`}>
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><Link href={`/orders/${h.order.id}`} className="display text-lg font-semibold text-accent">{h.order.internalNo}</Link><p className="truncate text-sm text-slate-600">{h.order.buyer.name}, {h.order.styleNo}, {h.order.quantity.toLocaleString("en-US")} pcs</p></div>
            <div className="text-right"><Badge tone={TONE[h.light]}>{h.light}</Badge><p className={`display mt-1 whitespace-nowrap text-sm font-semibold ${h.daysLeft < 0 ? "text-red-700" : ""}`}>{h.daysLeft < 0 ? `${-h.daysLeft} days late` : `${h.daysLeft} days to ship`}</p></div></div>
          <div className="mt-3 grid grid-cols-3 gap-3 text-xs">{([["TNA done", h.tnaPct], ["Material in", h.materialPct], ["Sewn", h.sewnPct]] as const).map(([l, v]) => <div key={l}><div className="flex justify-between"><span className="text-slate-500">{l}</span><b>{v == null ? "—" : `${v}%`}</b></div><div className="mt-1 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-accent" style={{ width: `${Math.min(100, v ?? 0)}%` }} /></div></div>)}</div>
          <p className="mt-2 text-xs text-slate-600">Ship date {iso(h.order.shipmentDate)}. PP sample: {h.pp.toLowerCase()}. Costing: {h.costing.toLowerCase()}{h.margin != null && <>, <b className={h.margin < 0 ? "text-red-700" : ""}>margin {h.margin}%</b>{h.targetMargin != null && ` (target ${h.targetMargin}%)`}</>}.</p>
          {h.next && <p className="mt-1 text-sm">Next: <Link className="font-medium underline underline-offset-2" href={`/tna/${h.order.id}`}>{h.next}</Link> <span className="text-slate-500">{iso(h.nextDate)}</span></p>}
          {h.reasons.length > 0 && <p className="mt-1 text-xs text-slate-600">{h.reasons.slice(0, 3).join(". ")}{h.reasons.length > 3 && ` (+${h.reasons.length - 3} more)`}</p>}</article>)}</div>
        {!c.orders.length && <p className="card p-8 text-center text-sm text-slate-500">No running orders. Add or import an order and its TNA calendar is created for you.</p>}</section>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="min-w-0 space-y-2"><h2 className="display text-lg font-semibold">Sample pipeline</h2><Table head={["Type", ...states.map(pretty)]} empty="No samples yet.">{types.map((t) => <tr key={t}><td>{pretty(t)}</td>{states.map((s) => <td key={s}>{input.samples.filter((x) => x.type === t && x.status === s).length || "—"}</td>)}</tr>)}</Table></section>
        <section className="min-w-0 space-y-2"><h2 className="display text-lg font-semibold">Merchandiser workload</h2><Table head={["Merchandiser", "Running orders", "Red orders", "Overdue steps"]} empty="No orders are assigned.">{team.map((p) => <tr key={p.id}><td><Link className="text-accent" href={link({ ownerId: p.id })}>{p.name}</Link></td><td>{p.orders}</td><td className={p.red ? "text-red-700" : ""}>{p.red}</td><td>{p.overdue}</td></tr>)}</Table></section>
      </div>
    </div>;
  }

  async function Analytics() {
    const profit = await buildReport("profitability", u.orgId, { buyerId });
    const live = input.orders.filter((o) => o.status !== "CANCELLED"), open = input.orders.filter((o) => isOpen(o.status));
    const months = Array.from({ length: 12 }, (_, i) => iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1))).slice(0, 7));
    let unconverted = 0;
    const value = (o: (typeof live)[number]) => { const x = convert(orderValue(o.quantity, o.unitPrice), o.currency, settings); if (!x) unconverted++; return x ?? new Decimal(0); };
    const monthly = months.map((m) => ({ label: m.slice(2), value: live.filter((o) => iso(o.shipmentDate).startsWith(m)).reduce((a, o) => a.add(value(o)), new Decimal(0)).toDecimalPlaces(0).toNumber() }));
    const byBuyer = buyers.map((b) => ({ label: b.name.slice(0, 14), value: open.filter((o) => o.buyerId === b.id).reduce((a, o) => a + o.quantity, 0) })).filter((x) => x.value).sort((a, b) => b.value - a.value).slice(0, 8);
    const pipeline = ["NEW", "CONFIRMED", "IN_PRODUCTION", "SHIPPED", "CLOSED"].map((s) => ({ label: pretty(s), value: input.orders.filter((o) => o.status === s).length }));
    const rates: [string, number | null][] = [["TNA done on time", k.tnaOnTime], ["Shipped on time", k.shipOnTime], ["Samples passed first time", k.sampleFirstPass], ["Material received", k.materialIn]];
    return <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{rates.map(([l, v]) => <div key={l} className="card p-4"><dt className="text-sm text-slate-500">{l}</dt><dd className="display text-3xl font-semibold">{v == null ? "No data" : `${v}%`}</dd></div>)}</dl>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <section className="card min-w-0 p-3"><h2 className="display font-semibold">Pieces to ship, next 12 weeks</h2><p className="text-xs text-slate-500">By week starting date. Late orders are in the first bar.</p><Bars data={c.weeks.some((w) => w.value) ? c.weeks : []} name="pieces" /></section>
        <section className="card min-w-0 p-3"><h2 className="display font-semibold">Order value in {base}, by shipment month</h2><Bars data={monthly.some((m) => m.value) ? monthly : []} name={base} />{unconverted > 0 && <p className="text-xs text-amber-700">Some orders are left out: add exchange rates in Settings.</p>}</section>
        <section className="card min-w-0 p-3"><h2 className="display font-semibold">Running pieces by buyer</h2><Bars data={byBuyer} name="pieces" /></section>
        <section className="card min-w-0 p-3"><h2 className="display font-semibold">Orders by status</h2><Bars data={input.orders.length ? pipeline : []} name="orders" /></section>
      </div>
      <section className="space-y-2"><h2 className="display text-lg font-semibold">Order profitability</h2><Table head={["Order", "Style", "Unit price", "Currency", "Profit / pc", "Total profit", "Margin %", "Basis"]} empty="No orders.">{profit![0].rows.slice(0, 12).map((r, i) => <tr key={i}>{[0, 1, 3, 4, 6, 7, 8, 9].map((x) => <td key={x}>{r[x] ?? "—"}</td>)}</tr>)}</Table></section>
      <p className="max-w-3xl text-xs text-slate-500">Automation rules can be switched on or off in Settings. TNA steps tick from your records. A step ticked without a recorded date shows the day it was detected and is left out of the on-time rate. A step you reopen is left to you.</p>
    </div>;
  }
}
