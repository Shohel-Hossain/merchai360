"use client";
import { useState, useTransition } from "react";
import { previewImport, runImport, type Preview } from "@/app/mod/quick";

export function OrderImport() {
  const [p, setP] = useState<Preview>({}), [busy, start] = useTransition();
  const fresh = p.orders?.filter((o) => !o.exists) ?? [];
  return <div className="space-y-4">
    <form className="card flex flex-wrap items-end gap-3 p-4" action={(form) => start(async () => setP(await previewImport(form)))}>
      <label className="min-w-60 flex-1"><span className="label">Excel (.xlsx) or CSV file</span><input className="input" type="file" name="file" accept=".xlsx,.csv" required onChange={() => setP({})} /></label>
      <button className="btn-primary" disabled={busy}>{busy ? "Reading" : "Preview"}</button>
      <a className="btn" href="/api/import-template">Download template</a>
    </form>
    {p.error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{p.error}</p>}
    {!!p.errors?.length && <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"><b>These rows have problems. Their orders will not be added.</b><ul className="mt-1 list-disc pl-5">{p.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
    {p.orders && <>
      <div className="card overflow-x-auto"><table className="table"><thead><tr>{["Order", "Buyer", "PO", "Style", "Quantity", "Price", "Ship date", "Result"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{p.orders.map((o) => <tr key={o.internalNo}><td>{o.internalNo}</td><td>{o.buyer}{o.newBuyer && !o.exists && <div className="text-xs text-indigo-700">new buyer</div>}</td><td>{o.buyerPo}</td><td>{o.styleNo}</td><td>{o.quantity.toLocaleString("en-US")}</td><td>{o.unitPrice} {o.currency}</td><td className="whitespace-nowrap">{o.shipmentDate}</td><td>{o.exists ? <span className="text-amber-700">Already exists, skipped</span> : "Will be added"}</td></tr>)}</tbody></table>
        {!p.orders.length && <p className="p-6 text-center text-sm text-slate-500">No usable orders in this file.</p>}</div>
      {fresh.length > 0 && <button type="button" className="btn-primary" disabled={busy} onClick={() => start(async () => { const r = await runImport(p.rows!); if (r?.error) setP({ ...p, error: r.error }); })}>{busy ? "Adding" : `Add ${fresh.length} order(s)`}</button>}
    </>}
  </div>;
}
