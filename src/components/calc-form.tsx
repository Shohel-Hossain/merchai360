"use client";
import { useState, useTransition } from "react";
import { calculate, CALCULATORS, UNITS, type Entry } from "@/lib/calculators";
import { saveCalculation } from "@/app/mod/actions";

export function CalcForm({ id, initial, canSave }: { id: string; initial?: Entry; canSave: boolean }) {
  const c = CALCULATORS.find((x) => x.id === id)!;
  const [e, setE] = useState<Entry>(initial ?? {}), [title, setTitle] = useState(""), [msg, setMsg] = useState(""), [saved, setSaved] = useState(""), [busy, start] = useTransition();
  let out: ReturnType<typeof calculate> | null = null, err = "";
  if (Object.values(e).some((x) => x.value)) try { out = calculate(id, e); } catch (x) { err = (x as Error).message; }
  const set = (k: string, p: { value?: string; unit?: string }) => { setSaved(""); setMsg(""); setE({ ...e, [k]: { value: e[k]?.value ?? "", unit: e[k]?.unit, ...p } }); };
  return <div className="grid gap-4 lg:grid-cols-2">
    <div className="card space-y-2 p-4">
      {c.inputs.map((i) => <div key={i.key} className="flex items-end gap-2"><label className="flex-1"><span className="label">{i.label}{i.optional ? " (optional)" : " *"}{i.dim === "percent" ? " %" : ""}</span><input className="input" value={e[i.key]?.value ?? ""} inputMode={i.dim === "list" ? "text" : "decimal"} onChange={(x) => set(i.key, { value: x.target.value })} /></label>
        {(i.dim === "length" || i.dim === "weight") && <select aria-label={`${i.label} unit`} className="input w-24" value={e[i.key]?.unit ?? i.unit} onChange={(x) => set(i.key, { unit: x.target.value })}>{Object.keys(UNITS[i.dim]).map((u) => <option key={u}>{u}</option>)}</select>}</div>)}
      <button type="button" className="btn" onClick={() => { setE({}); setSaved(""); setMsg(""); }}>Reset</button>
    </div>
    <div className="space-y-3">
      <div className="card p-4 text-sm"><h3 className="font-semibold">Formula</h3><p className="text-slate-600">{c.formula}</p></div>
      {err && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">{err}</p>}
      {out && <div className="card space-y-2 p-4"><h3 className="font-semibold">Steps</h3><ol className="list-decimal pl-5 font-mono text-xs text-slate-600">{out.steps.map((s, n) => <li key={n}>{s}</li>)}</ol><h3 className="font-semibold">Result</h3>{out.results.map((r, n) => <div key={n} className="flex justify-between border-t border-edge pt-1 text-sm"><span>{r.label}</span><b>{r.value}</b></div>)}</div>}
      {out && canSave && <div className="card flex flex-wrap items-center gap-2 p-3"><input className="input min-w-40 flex-1" placeholder="Title, e.g. style number" value={title} onChange={(x) => setTitle(x.target.value)} />
        <button type="button" className="btn-primary" disabled={busy} onClick={() => start(async () => { const r = await saveCalculation(id, title, e); setSaved(r.id ?? ""); setMsg(r.error ?? "Saved."); })}>Save calculation</button>
        {msg && <span role="status" className="text-sm">{msg}</span>}{saved ? <><a className="btn" href={`/api/calc/${saved}?format=pdf`}>PDF</a><a className="btn" href={`/api/calc/${saved}?format=xlsx`}>Excel</a></> : <span className="w-full text-xs text-slate-500">Save to export as PDF or Excel.</span>}</div>}
    </div>
  </div>;
}
