"use client";
import { useState } from "react";
import { AUTO_MAX, AUTO_MIN, MAJOR_AQL, plan, STAGES } from "@/lib/aql";
import { pretty } from "@/lib/resources";
import { Submit } from "./submit";
import { saveInspection } from "@/app/mod/quick";

export function InspectionForm({ orderId, quantity, today }: { orderId: string; quantity: number; today: string }) {
  const [lot, setLot] = useState(String(quantity || "")), [aql, setAql] = useState<(typeof MAJOR_AQL)[number]>("2.5");
  const p = plan(Number(lot), aql);
  const field = (name: string, label: string, required = false) => <label><span className="label">{label}</span><input className="input" name={name} inputMode="numeric" pattern="\d{0,7}" required={required} placeholder={required ? "" : "0"} /></label>;
  return <form action={saveInspection} className="card space-y-3 p-4"><h2 className="font-semibold">New inspection</h2><input type="hidden" name="orderId" value={orderId} />
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <label><span className="label">Date</span><input className="input" type="date" name="date" required defaultValue={today} max={today} /></label>
      <label><span className="label">Stage</span><select className="input" name="stage" defaultValue="FINAL">{STAGES.map((s) => <option key={s} value={s}>{pretty(s)}</option>)}</select></label>
      <label><span className="label">Lot size (pcs)</span><input className="input" name="lotSize" inputMode="numeric" pattern="\d{1,7}" required value={lot} onChange={(e) => setLot(e.target.value)} /></label>
      <label><span className="label">AQL for major defects</span><select className="input" name="majorAql" value={aql} onChange={(e) => setAql(e.target.value as typeof aql)}>{MAJOR_AQL.map((a) => <option key={a}>{a}</option>)}</select></label>
      <label><span className="label">Inspector</span><input className="input" name="inspector" maxLength={80} /></label></div>
    {p ? <p className="rounded-lg bg-indigo-50 px-3 py-2 text-sm" role="status">Check <b>{p.sampleSize} pieces</b>. Accept up to <b>{p.majorAccept} major</b> and <b>{p.minorAccept} minor</b> defective pieces.</p>
      : <div className="space-y-2 rounded-lg bg-amber-50 p-3"><p className="text-sm">The built-in table covers lots of {AUTO_MIN} to {AUTO_MAX} pieces. For this lot, read the figures from your AQL chart.</p><div className="grid grid-cols-3 gap-3">{field("sampleSize", "Sample size", true)}{field("majorAccept", "Major accept", true)}{field("minorAccept", "Minor accept", true)}</div></div>}
    <div className="grid grid-cols-3 gap-3">{field("critical", "Critical found")}{field("major", "Major found")}{field("minor", "Minor found")}</div>
    <label className="block"><span className="label">Comments</span><textarea className="input" name="comments" rows={2} maxLength={1000} /></label>
    <Submit>Save inspection</Submit></form>;
}
