"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { blankFabric, CM_HEADS, COMM_HEADS, computeCost, EMB_HEADS, scenarios, SUMMARY_ROWS, TRIM_HEADS, type CostData } from "@/lib/costing";
import { saveCostVersion } from "@/app/mod/actions";

type Col = { k: string; l: string; w?: string; sel?: [string, string][] };
const BASIS: Col = { k: "basis", l: "Basis", w: "w-28", sel: [["PIECE", "per piece"], ["DOZEN", "per dozen"]] };
const C = (k: string, l: string, w = "w-24"): Col => ({ k, l, w });
const FAB: Col[] = [C("name", "Fabric / yarn", "w-36"), C("composition", "Composition", "w-36"), C("gsm", "GSM", "w-16"), C("width", "Width", "w-20"), C("yarnCount", "Yarn count"), C("consumption", "Consumption"), BASIS, C("unit", "Unit (kg/yd/m)", "w-24"), C("wastagePct", "Wastage %", "w-20"), C("price", "Price / unit"), C("currency", "Currency", "w-20"), C("knitting", "Knitting"), C("dyeing", "Dyeing"), C("finishing", "Finishing"), C("compacting", "Compacting"), C("processing", "Other process")];
const ITEM: Col[] = [C("name", "Item", "w-40"), C("consumption", "Consumption"), BASIS, C("unit", "Unit", "w-20"), C("wastagePct", "Wastage %", "w-20"), C("price", "Price / unit"), C("currency", "Currency", "w-20")];
const AMT: Col[] = [C("name", "Cost head", "w-52"), C("amount", "Amount"), BASIS, C("currency", "Currency", "w-20")];
const COMM: Col[] = [C("name", "Cost head", "w-52"), { k: "type", l: "Type", w: "w-32", sel: [["AMOUNT", "Amount"], ["PCT_FOB", "% of FOB"]] }, C("value", "Value"), BASIS, C("currency", "Currency", "w-20")];
type Key = "fabrics" | "trims" | "cm" | "embellishment" | "commercial" | "rates";

export function CostEditor({ sheetId, currency, initial, editable, canPreset }: { sheetId: string; currency: string; initial: CostData; editable: boolean; canPreset: boolean }) {
  const [d, setD] = useState<CostData>(initial), [label, setLabel] = useState("Revised"), [msg, setMsg] = useState(""), [busy, start] = useTransition();
  const router = useRouter(), r = computeCost(d, currency), sc = scenarios(d, currency);
  const rows = (k: Key) => d[k] as unknown as Record<string, string>[];
  const set = (k: Key, v: Record<string, string>[]) => setD({ ...d, [k]: v } as CostData);
  const section = (title: string, k: Key, cols: Col[], heads: string[], make: (name: string) => Record<string, string>, res?: keyof typeof r.sections) => (
    <section className="card p-3">
      <div className="mb-2 flex justify-between gap-2"><h3 className="font-semibold">{title}</h3>{res && <span className="text-sm">{r.sections[res].total ? `${r.sections[res].total} ${currency}/pc` : "incomplete"}</span>}</div>
      {rows(k).map((row, i) => <div key={i} className="mb-2 border-b border-edge pb-2">
        <div className="flex flex-wrap items-end gap-2">{cols.map((c) => <label key={c.k} className={c.w}><span className="label">{c.l}</span>
          {c.sel ? <select className="input" disabled={!editable} value={row[c.k]} onChange={(e) => set(k, rows(k).map((x, n) => n === i ? { ...x, [c.k]: e.target.value } : x))}>{c.sel.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            : <input className="input" disabled={!editable} value={row[c.k] ?? ""} onChange={(e) => set(k, rows(k).map((x, n) => n === i ? { ...x, [c.k]: e.target.value } : x))} />}</label>)}
          {editable && <button type="button" className="btn" aria-label="Remove line" onClick={() => set(k, rows(k).filter((_, n) => n !== i))}>×</button>}</div>
        {res && <p className={`mt-1 font-mono text-xs ${r.sections[res].lines[i]?.value == null ? "text-amber-700" : "text-slate-500"}`}>{r.sections[res].lines[i]?.formula}</p>}
      </div>)}
      {editable && <div className="flex flex-wrap gap-2"><button type="button" className="btn" onClick={() => set(k, [...rows(k), make("")])}>Add line</button>
        {heads.length > 0 && <select className="input w-56" value="" aria-label={`Add ${title} head`} onChange={(e) => set(k, [...rows(k), make(e.target.value)])}><option value="">Add standard head…</option>{heads.map((h) => <option key={h}>{h}</option>)}</select>}</div>}
    </section>
  );
  const save = (preset: boolean) => start(async () => {
    const x = await saveCostVersion(sheetId, label, JSON.stringify(d), preset);
    setMsg(x.error ?? (preset ? "Saved as the factory preset for new costings." : `Saved as version ${x.versionNo}.`));
    if (x.versionNo) router.push(`/costing/${sheetId}?v=${x.versionNo}`);
  });
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-3">
        {section("A. Fabric / yarn (processing charges are per unit; leave blank if not applicable)", "fabrics", FAB, [], (name) => ({ ...blankFabric(), name, currency }), "fabric")}
        {section("C. Accessories and trims", "trims", ITEM, TRIM_HEADS, (name) => ({ name, consumption: "", basis: "PIECE", unit: "", wastagePct: "", price: "", currency }), "trims")}
        {section("D. CM", "cm", AMT, CM_HEADS, (name) => ({ name, amount: "", basis: "DOZEN", currency }), "cm")}
        {section("Washing, printing, embroidery", "embellishment", AMT, EMB_HEADS, (name) => ({ name, amount: "", basis: "DOZEN", currency }), "embellishment")}
        {section("E. Commercial", "commercial", COMM, COMM_HEADS, (name) => ({ name, type: "AMOUNT", value: "", basis: "PIECE", currency }), "commercial")}
        {section(`Exchange rates: value of 1 unit of a foreign currency in ${currency}`, "rates", [C("currency", "Currency"), C("rate", `1 unit = ? ${currency}`, "w-40")], [], () => ({ currency: "", rate: "" }))}
        <section className="card flex flex-wrap items-end gap-2 p-3">
          <h3 className="w-full font-semibold">Rules and prices</h3>
          <label><span className="label">Wastage rule</span><select className="input" disabled={!editable} value={d.rules.wastage} onChange={(e) => setD({ ...d, rules: { ...d.rules, wastage: e.target.value as "ADD" } })}><option value="ADD">consumption × (1 + w%)</option><option value="GROSS_UP">consumption ÷ (1 − w%)</option></select></label>
          <label><span className="label">Profit rule</span><select className="input" disabled={!editable} value={d.rules.profit} onChange={(e) => setD({ ...d, rules: { ...d.rules, profit: e.target.value as "ON_FOB" } })}><option value="ON_FOB">margin % of FOB</option><option value="ON_COST">mark-up % on cost</option></select></label>
          {([["profitPct", "Profit %"], ["proposedFob", `Proposed FOB (${currency}/pc)`], ["buyerTarget", "Buyer target price"]] as const).map(([k, l]) => <label key={k} className="w-44"><span className="label">{l}</span><input className="input" disabled={!editable} value={d[k]} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></label>)}
          <label className="w-full"><span className="label">Note</span><input className="input" disabled={!editable} value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} /></label>
        </section>
      </div>
      <aside className="h-fit space-y-3 xl:sticky xl:top-4">
        <div className="card p-3"><h3 className="mb-2 font-semibold">F. Summary ({currency} per piece)</h3>
          <dl className="space-y-1 text-sm">{SUMMARY_ROWS.map(([l, g]) => <div key={l} className="flex justify-between gap-2"><dt className="text-slate-500">{l}</dt><dd className="font-medium">{g(r) ?? "—"}</dd></div>)}</dl>
          <p className="mt-2 text-xs text-slate-500">Calculated FOB = {d.rules.profit === "ON_FOB" ? "cost before % charges ÷ (1 − (% charges + profit %))" : "cost before % charges × (1 + profit %) ÷ (1 − % charges)"}</p></div>
        {sc && <div className="card p-3"><h3 className="mb-1 font-semibold">What if? ({currency} per piece)</h3><p className="mb-2 text-xs text-slate-500">Calculated FOB now {sc.base}. Live from the numbers on this page.</p>
          <dl className="space-y-1 text-sm">{sc.profits.map((p) => <div key={p.label} className="flex justify-between gap-2"><dt className="text-slate-500">Quote for {p.label}</dt><dd className="font-medium">{p.fob ?? "—"}</dd></div>)}</dl>
          <dl className="mt-2 space-y-1 border-t border-edge pt-2 text-sm">{sc.moves.map((m) => <div key={m.label} className="flex justify-between gap-2"><dt className="text-slate-500">{m.label}</dt><dd className="font-medium">{m.change == null ? "—" : `${Number(m.change) > 0 ? "+" : ""}${m.change} FOB`}</dd></div>)}</dl></div>}
        {r.missing.length > 0 && <div className="card border-amber-200 bg-amber-50 p-3 text-xs text-amber-800"><b>Missing inputs (nothing is assumed)</b><ul className="mt-1 list-disc pl-4">{r.missing.slice(0, 20).map((m) => <li key={m}>{m}</li>)}</ul></div>}
        {editable && <div className="card space-y-2 p-3"><select className="input" aria-label="Version label" value={label} onChange={(e) => setLabel(e.target.value)}><option>Original</option><option>Revised</option><option>Final</option></select>
          <button type="button" className="btn-primary w-full" disabled={busy} onClick={() => save(false)}>{busy ? "Saving…" : "Save as new version"}</button>
          {canPreset && <button type="button" className="btn w-full" disabled={busy} onClick={() => save(true)}>Use as factory preset</button>}
          {msg && <p role="status" className="text-sm">{msg}</p>}</div>}
      </aside>
    </div>
  );
}
