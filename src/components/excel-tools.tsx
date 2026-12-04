"use client";
import { useState, useTransition } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { colName, pivot, type Agg, type Sheet } from "@/lib/sheets";
import { excelAi } from "@/app/mod/actions";

export function ExcelTools({ id, sheets, ai }: { id: string; sheets: Sheet[]; ai: boolean }) {
  const [n, setN] = useState(0), [g, setG] = useState(0), [v, setV] = useState(1), [agg, setAgg] = useState<Agg>("sum"), [q, setQ] = useState(""), [out, setOut] = useState(""), [busy, start] = useTransition();
  const s = sheets[n] ?? sheets[0], width = Math.max(1, ...s.rows.map((r) => r.length));
  const cols = Array.from({ length: width }, (_, i) => ({ i, name: String(s.rows[0]?.[i] ?? colName(i)) }));
  const p = pivot(s, Math.min(g, width - 1), Math.min(v, width - 1), agg);
  const pick = (label: string, value: number, set: (n: number) => void) => <label><span className="label">{label}</span><select className="input" value={value} onChange={(e) => set(Number(e.target.value))}>{cols.map((c) => <option key={c.i} value={c.i}>{c.name}</option>)}</select></label>;
  return <div className="space-y-4">
    {sheets.length > 1 && <div className="flex flex-wrap gap-1">{sheets.map((x, i) => <button key={i} type="button" className={i === n ? "btn-primary" : "btn"} onClick={() => { setN(i); setG(0); setV(1); }}>{x.name}</button>)}</div>}
    <div className="card max-h-80 overflow-auto"><table className="table"><thead><tr><th>#</th>{cols.map((c) => <th key={c.i}>{colName(c.i)}</th>)}</tr></thead><tbody>{s.rows.slice(0, 100).map((r, i) => <tr key={i}><td className="text-slate-400">{i + 1}</td>{cols.map((c) => <td key={c.i} className="whitespace-nowrap">{r[c.i]}</td>)}</tr>)}</tbody></table></div>
    {s.rows.length > 100 && <p className="text-xs text-slate-500">Showing 100 of {s.rows.length} rows. Tools use all rows.</p>}
    <div className="card space-y-3 p-4"><h2 className="font-semibold">Summary (pivot) and chart</h2><p className="text-xs text-slate-500">Row 1 is treated as headings.</p>
      <div className="flex flex-wrap gap-2">{pick("Group by", g, setG)}{pick("Value", v, setV)}<label><span className="label">Calculation</span><select className="input" value={agg} onChange={(e) => setAgg(e.target.value as Agg)}>{["sum", "count", "average", "min", "max"].map((a) => <option key={a}>{a}</option>)}</select></label></div>
      {p.skipped > 0 && <p className="text-sm text-amber-700">{p.skipped} non-numeric values were left out. Try “Clean data” first.</p>}
      <div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={p.rows.slice(0, 30)}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="key" fontSize={11} /><YAxis fontSize={11} /><Tooltip /><Bar dataKey="value" name={agg} fill="#4f46e5" /></BarChart></ResponsiveContainer></div>
      <div className="max-h-56 overflow-auto"><table className="table"><thead><tr><th>Group</th><th>{agg}</th></tr></thead><tbody>{p.rows.map((r) => <tr key={r.key}><td>{r.key}</td><td>{r.value ?? "—"}</td></tr>)}</tbody></table></div></div>
    <div className="card space-y-2 p-4"><h2 className="font-semibold">Ask AI about this file (analysis, formulas, fixes)</h2>
      {!ai && <p className="text-sm text-amber-700">AI is off: no Claude API key on the server.</p>}
      <textarea className="input" rows={3} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Question" placeholder="Which styles have the highest fabric cost? Give me a formula for cost per dozen." />
      <button type="button" className="btn-primary" disabled={!ai || busy} onClick={() => start(async () => { const r = await excelAi(id, q); setOut(r.error ?? r.text ?? ""); })}>{busy ? "Working…" : "Ask"}</button>
      {out && <pre className="whitespace-pre-wrap rounded bg-slate-50 p-3 font-sans text-sm">{out}</pre>}</div>
  </div>;
}
