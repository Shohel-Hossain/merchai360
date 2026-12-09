import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { alerts } from "@/lib/reports";
import { iso } from "@/lib/dates";
import { Badge, Flash, Table } from "@/components/ui";
import { saveReminder } from "../../mod/actions";
export default async function Notifications({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser();
  const [list, reminders] = await Promise.all([alerts(u.orgId, u.id), db.reminder.findMany({ where: { orgId: u.orgId, userId: u.id, done: false }, orderBy: { due: "asc" } })]);
  return <div className="space-y-4"><h1 className="page-title text-2xl font-semibold">Notifications</h1><Flash error={(await searchParams).error} /><p className="text-sm text-slate-500">Alerts are calculated from your data each time you open the app. No email or SMS is sent.</p>
    <Table head={["Level", "Alert"]} empty="Nothing needs attention.">{list.map((a, i) => <tr key={i}><td><Badge value={a.level} /></td><td><Link className="hover:underline" href={a.href}>{a.text}</Link></td></tr>)}</Table>
    <h2 className="font-semibold">My reminders</h2><Table head={["Reminder", "Due", ""]} empty="No open reminders.">{reminders.map((r) => <tr key={r.id}><td>{r.title}</td><td>{iso(r.due)}</td><td><form action={saveReminder}><input type="hidden" name="id" value={r.id} /><button className="btn">Done</button></form></td></tr>)}</Table>
    <form action={saveReminder} className="card flex flex-wrap items-end gap-2 p-3"><label className="min-w-52 flex-1"><span className="label">New reminder</span><input className="input" name="title" required /></label><label><span className="label">Date</span><input className="input" type="date" name="due" required /></label><button className="btn-primary">Add</button></form></div>;
}
