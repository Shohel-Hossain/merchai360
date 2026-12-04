"use client";
import { useState } from "react";
import type { Breakdown } from "@/lib/order";
export function BreakdownGrid({ initial }: { initial: Breakdown }) {
  const start = [...new Set(initial.flatMap((c) => c.sizes.map((s) => s.size)))];
  const [sizes, setSizes] = useState(start.length ? start : ["S", "M", "L", "XL"]);
  const [rows, setRows] = useState((initial.length ? initial : [{ color: "", sizes: [] }]).map((c) => ({ color: c.color, q: Object.fromEntries(c.sizes.map((s) => [s.size, String(s.qty)])) as Record<string, string> })));
  const total = rows.reduce((a, r) => a + sizes.reduce((b, s) => b + (Number(r.q[s]) || 0), 0), 0);
  const value = JSON.stringify(rows.filter((r) => r.color.trim() || sizes.some((s) => r.q[s])).map((r) => ({ color: r.color, sizes: sizes.map((s) => ({ size: s, qty: r.q[s] || 0 })) })));
  return (
    <div className="space-y-2">
      <input type="hidden" name="breakdown" value={value} />
      <label className="block max-w-sm"><span className="label">Sizes (comma separated)</span><input className="input" defaultValue={sizes.join(", ")} onBlur={(e) => { const s = [...new Set(e.target.value.split(",").map((x) => x.trim()).filter(Boolean))]; if (s.length) setSizes(s); }} /></label>
      <div className="overflow-x-auto"><table className="table"><thead><tr><th>Color</th>{sizes.map((s) => <th key={s}>{s}</th>)}<th>Total</th><th /></tr></thead><tbody>
        {rows.map((r, i) => <tr key={i}><td><input aria-label="Color" className="input min-w-32" value={r.color} onChange={(e) => setRows(rows.map((x, n) => n === i ? { ...x, color: e.target.value } : x))} /></td>
          {sizes.map((s) => <td key={s}><input aria-label={`Quantity ${s}`} className="input min-w-16" inputMode="numeric" value={r.q[s] ?? ""} onChange={(e) => setRows(rows.map((x, n) => n === i ? { ...x, q: { ...x.q, [s]: e.target.value.replace(/\D/g, "") } } : x))} /></td>)}
          <td>{sizes.reduce((b, s) => b + (Number(r.q[s]) || 0), 0)}</td><td><button type="button" className="btn" onClick={() => setRows(rows.filter((_, n) => n !== i))}>×</button></td></tr>)}
      </tbody></table></div>
      <div className="flex items-center justify-between"><button type="button" className="btn" onClick={() => setRows([...rows, { color: "", q: {} }])}>Add color</button><b className="text-sm">Order quantity: {total.toLocaleString("en-US")}</b></div>
    </div>
  );
}
