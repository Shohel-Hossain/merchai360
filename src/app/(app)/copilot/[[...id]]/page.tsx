import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiConfigured } from "@/lib/ai/provider";
import { contextOptions } from "@/lib/context";
import type { Msg } from "@/lib/ai/text";
import { Flash } from "@/components/ui";
import { Submit } from "@/components/submit";
import { sendChat } from "../../../mod/actions";
const IDEAS = ["Find missing information for this style.", "Write an email requesting price approval.", "Summarize this order and its risks.", "Calculate total fabric requirement for 25,000 pieces.", "Prepare a buyer clarification email."];
export default async function Copilot({ params, searchParams }: { params: Promise<{ id?: string[] }>; searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser("edit"), sp = await searchParams, id = (await params).id?.[0] ?? "";
  const [list, options] = await Promise.all([db.conversation.findMany({ where: { orgId: u.orgId, userId: u.id }, orderBy: { createdAt: "desc" }, take: 40 }), contextOptions(u.orgId)]);
  const c = id ? list.find((x) => x.id === id) ?? await db.conversation.findFirst({ where: { id, orgId: u.orgId, userId: u.id } }) : null;
  if (id && !c) notFound();
  const messages = (c?.messages ?? []) as unknown as Msg[], ai = aiConfigured();
  return <div className="grid gap-4 lg:grid-cols-[14rem_minmax(0,1fr)]">
    <aside className="space-y-1"><Link className="btn w-full" href="/copilot">New conversation</Link>{list.map((x) => <Link key={x.id} href={`/copilot/${x.id}`} className={`block truncate rounded px-2 py-1 text-sm ${x.id === id ? "bg-indigo-50 text-accent" : "hover:bg-slate-100"}`}>{x.title}</Link>)}</aside>
    <div className="space-y-3"><h1 className="page-title text-2xl font-semibold">AI Copilot</h1><Flash error={sp.error} />
      {!ai && <p className="rounded bg-amber-50 p-3 text-sm text-amber-800">AI is off: set GEMINI_API_KEY or ANTHROPIC_API_KEY on the server to use the Copilot.</p>}
      <p className="text-sm text-slate-500">The Copilot reads the record you select and answers. It cannot approve, change or send anything. Check figures on the Costing and Consumption screens.</p>
      {c?.context && <p className="text-sm">Context: <b>{options.find((o) => o.id === c.context)?.label ?? "record no longer available"}</b></p>}
      {messages.map((m, i) => <div key={i} className={`card whitespace-pre-wrap p-3 text-sm ${m.role === "user" ? "ml-8 bg-indigo-50" : "mr-8"}`}>{m.content}</div>)}
      <form key={messages.length} action={sendChat} className="card space-y-2 p-3"><input type="hidden" name="id" value={id} />
        {!c && <label className="block"><span className="label">Context</span><select className="input" name="context" defaultValue={sp.context ?? ""}><option value="">No record</option>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></label>}
        <textarea className="input" name="text" rows={3} required placeholder="Ask in Bangla, Banglish or English" aria-label="Message" />
        <Submit disabled={!ai}>Send</Submit>
        {!c && <p className="text-xs text-slate-500">Try: {IDEAS.join(" · ")}</p>}</form></div></div>;
}
