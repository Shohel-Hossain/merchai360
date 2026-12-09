import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { aiConfigured, aiLabel, aiModel } from "@/lib/ai/provider";
import type { OrgSettings } from "@/lib/fx";
import { Flash } from "@/components/ui";
import { changePassword, saveAutomation, saveSettings } from "../../mod/actions";
import { enabled, RULES, type RuleSettings } from "@/lib/rules";
export default async function Settings({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser(), sp = await searchParams, s = u.org.settings as OrgSettings, mgr = can(u.role, "approve");
  return <div className="max-w-2xl space-y-4"><h1 className="page-title text-2xl font-semibold">Settings</h1><Flash error={sp.error} notice={sp.notice} />
    <div className="flex gap-2">{can(u.role, "manageUsers") && <Link className="btn" href="/team">Team & roles</Link>}{can(u.role, "viewAudit") && <Link className="btn" href="/audit">Audit log</Link>}<Link className="btn" href="/tna/templates">TNA templates</Link></div>
    <form action={saveSettings} className="card space-y-3 p-4"><h2 className="font-semibold">Organization and currency rates</h2><fieldset disabled={!mgr} className="space-y-3">
      <label className="block"><span className="label">Organization name</span><input className="input" name="orgName" defaultValue={u.org.name} /></label>
      <label className="block w-40"><span className="label">Base currency</span><input className="input" name="base" maxLength={3} defaultValue={s.base || "USD"} /></label>
      <label className="block"><span className="label">Rates, one per line: currency and the value of 1 unit in base currency{s.ratesUpdated && ` (updated ${s.ratesUpdated})`}</span><textarea className="input font-mono" name="rates" rows={5} placeholder="EUR 1.08" defaultValue={Object.entries(s.rates ?? {}).map(([c, r]) => `${c} ${r}`).join("\n")} /></label></fieldset>
      <p className="text-xs text-slate-500">Used for dashboard totals. Each costing version keeps its own rates so old calculations do not change.</p>{mgr ? <button className="btn-primary">Save</button> : <p className="text-sm text-slate-500">Only managers can change these.</p>}</form>
    <form action={saveAutomation} className="card space-y-3 p-4"><h2 className="font-semibold">Automation</h2><p className="text-xs text-slate-500">Automation drafts records and moves statuses forward from what is entered. It never approves, sends or deletes, and every change is in the audit log.</p>
      <fieldset disabled={!mgr} className="space-y-3">{RULES.map(([k, name, what]) => <label key={k} className="flex gap-3"><input type="checkbox" name={k} defaultChecked={enabled((s as { automation?: RuleSettings }).automation, k)} className="mt-1 h-4 w-4 shrink-0" /><span><span className="block text-sm font-medium">{name}</span><span className="block text-xs text-slate-500">{what}</span></span></label>)}</fieldset>
      {mgr ? <button className="btn-primary">Save automation</button> : <p className="text-sm text-slate-500">Only managers can change these. All are on unless a manager turned them off.</p>}</form>
    <div className="card p-4 text-sm"><h2 className="font-semibold">AI provider</h2><p>{aiConfigured() ? `${aiLabel()} (${aiModel()}): configured on the server.` : "Not configured. Set GEMINI_API_KEY or ANTHROPIC_API_KEY in the server environment; keys are never entered in the browser."}</p></div>
    <form action={changePassword} className="card space-y-2 p-4"><h2 className="font-semibold">Change my password</h2><input className="input" type="password" name="current" placeholder="Current password" required autoComplete="current-password" /><input className="input" type="password" name="next" placeholder="New password (10+ characters)" minLength={10} required autoComplete="new-password" /><button className="btn">Change password</button></form></div>;
}
