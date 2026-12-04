import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiConfigured } from "@/lib/ai/provider";
import { TEMPLATES } from "@/lib/emails";
import { iso } from "@/lib/dates";
import { EmailStudio } from "@/components/email-studio";
import { Table } from "@/components/ui";
import { saveReminder } from "../../mod/actions";
export default async function Email({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser("edit"), sp = await searchParams;
  const drafts = await db.emailDraft.findMany({ where: { orgId: u.orgId }, orderBy: { updatedAt: "desc" }, take: 100 });
  const d = drafts.find((x) => x.id === sp.draft), t = TEMPLATES.find((x) => x.id === sp.template);
  const buyer = sp.buyerId ? await db.buyer.findFirst({ where: { id: sp.buyerId, orgId: u.orgId } }) : null;
  const initial = d ? { id: d.id, subject: d.subject, body: d.body, to: d.to, template: d.template } : { id: "", subject: t?.subject ?? "", body: t?.body ?? "", to: buyer?.email ?? "", template: t?.id ?? "" };
  return <div className="space-y-4"><div className="flex justify-between"><h1 className="text-2xl font-semibold">Email Studio</h1><Link className="btn" href="/email">New email</Link></div>
    <EmailStudio key={sp.draft ?? `new${sp.template}${sp.buyerId}`} initial={initial} ai={aiConfigured()} saved={!!d && sp.saved === "1"} />
    <form action={saveReminder} className="card flex flex-wrap items-end gap-2 p-3"><input type="hidden" name="path" value="/email" /><label className="min-w-52 flex-1"><span className="label">Follow-up reminder</span><input className="input" name="title" required placeholder="Follow up on costing" defaultValue={d ? `Follow up: ${d.subject}` : ""} key={d?.id} /></label><label><span className="label">Date</span><input className="input" type="date" name="due" required /></label><button className="btn">Create reminder</button></form>
    <h2 className="font-semibold">Saved drafts</h2><Table head={["Subject", "To", "By", "Updated"]} empty="No drafts yet.">{drafts.map((x) => <tr key={x.id}><td><Link className="text-accent" href={`/email?draft=${x.id}`}>{x.subject || "(no subject)"}</Link></td><td>{x.to}</td><td>{x.userName}</td><td>{iso(x.updatedAt)}</td></tr>)}</Table></div>;
}
