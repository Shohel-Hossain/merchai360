"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { TEMPLATES, TEMPLATE_GROUPS } from "@/lib/emails";
import { emailAi, saveEmail } from "@/app/mod/actions";

type Draft = { id: string; subject: string; body: string; to: string; template: string };
const ACTIONS = [["write", "Write from instructions"], ["tone", "Change tone"], ["grammar", "Fix grammar"], ["reply", "Draft reply"], ["summarize", "Summarize thread"], ["actions", "Action items"], ["subject", "Subject ideas"]] as const;

export function EmailStudio({ initial, ai, saved }: { initial: Draft; ai: boolean; saved?: boolean }) {
  const [d, setD] = useState(initial), [ins, setIns] = useState(""), [source, setSource] = useState(""), [out, setOut] = useState(""), [msg, setMsg] = useState(saved ? "Draft saved." : ""), [busy, start] = useTransition();
  const router = useRouter();
  const holes = [...new Set((d.subject + d.body).match(/\[[^\]\n]{1,40}\]/g) ?? [])];
  const run = (a: string) => start(async () => { setMsg(""); setOut(""); const r = await emailAi(a, ["summarize", "actions", "reply", "write"].includes(a) ? source : `Subject: ${d.subject}\n\n${d.body}`, ins); r.error ? setMsg(r.error) : setOut(r.text!); });
  const apply = () => { const m = out.match(/^\s*\**Subject:\**\s*(.+)\n+([\s\S]*)$/i); setD(m ? { ...d, subject: m[1].trim(), body: m[2].trim() } : { ...d, body: out }); setOut(""); };
  return <div className="grid gap-4 xl:grid-cols-2">
    <div className="card space-y-2 p-4">
      <label className="block"><span className="label">Template</span><select className="input" value={d.template} onChange={(e) => { const t = TEMPLATES.find((x) => x.id === e.target.value); if (t && d.body.trim() && !confirm("Replace the current text with the template?")) return; setD(t ? { ...d, template: t.id, subject: t.subject, body: t.body } : { ...d, template: "" }); }}><option value="">Blank</option>{TEMPLATE_GROUPS.map(([g, ids]) => <optgroup key={g} label={g}>{ids.map((id) => TEMPLATES.find((t) => t.id === id)).filter((t): t is (typeof TEMPLATES)[number] => !!t).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}{(() => { const rest = TEMPLATES.filter((t) => !TEMPLATE_GROUPS.some(([, ids]) => ids.includes(t.id))); return rest.length ? <optgroup label="Other">{rest.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup> : null; })()}</select></label>
      <label className="block"><span className="label">To</span><input className="input" value={d.to} onChange={(e) => setD({ ...d, to: e.target.value })} /></label>
      <label className="block"><span className="label">Subject</span><input className="input" value={d.subject} onChange={(e) => setD({ ...d, subject: e.target.value })} /></label>
      <label className="block"><span className="label">Body</span><textarea className="input" rows={18} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} /></label>
      {holes.length > 0 && <p className="text-xs text-amber-700">Still to fill: {holes.join(" ")}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={busy} onClick={() => start(async () => { const r = await saveEmail(d); if (r.id) { setD({ ...d, id: r.id }); setMsg("Draft saved."); router.replace(`/email?draft=${r.id}&saved=1`); } else setMsg(r.error!); })}>Save draft</button>
        <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(`Subject: ${d.subject}\n\n${d.body}`).then(() => setMsg("Copied."), () => setMsg("Copy failed. Select the text instead."))}>Copy</button>
        <a className="btn" href={`mailto:${encodeURIComponent(d.to)}?subject=${encodeURIComponent(d.subject)}&body=${encodeURIComponent(d.body)}`} onClick={(e) => { if (holes.length && !confirm("There are unfilled [placeholders]. Open anyway?")) e.preventDefault(); }}>Open in my mail app</a>
        {d.id && <a className="btn" href={`/api/email/${d.id}`}>Export .eml (saved version)</a>}
      </div>
      <p className="text-xs text-slate-500">Merchandising AI 360 never sends email. You review and send it yourself.</p>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
    <div className="card h-fit space-y-2 p-4"><h2 className="font-semibold">AI writing assistant</h2>
      {!ai && <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">AI is off: no API key on the server. Templates and editing still work.</p>}
      <label className="block"><span className="label">Instructions in plain words / requested tone</span><textarea className="input" rows={3} value={ins} onChange={(e) => setIns(e.target.value)} placeholder="যেমন: বায়ারকে জানাও শিপমেন্ট ৫ দিন পিছাবে" /></label>
      <label className="block"><span className="label">Buyer email or conversation (for write, reply, summarize, action items)</span><textarea className="input" rows={6} value={source} onChange={(e) => setSource(e.target.value)} /></label>
      <div className="flex flex-wrap gap-2">{ACTIONS.map(([a, l]) => <button key={a} type="button" className="btn" disabled={!ai || busy} onClick={() => run(a)}>{l}</button>)}</div>
      {busy && <p className="text-sm text-slate-500">Working…</p>}
      {out && <div className="space-y-2"><pre className="whitespace-pre-wrap rounded border border-edge bg-slate-50 p-3 font-sans text-sm">{out}</pre><button type="button" className="btn-primary" onClick={apply}>Put into editor</button> <button type="button" className="btn" onClick={() => setOut("")}>Discard</button></div>}
    </div>
  </div>;
}
