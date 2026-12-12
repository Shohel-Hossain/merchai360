"use client";
import { useState } from "react";
import { orderRecovery, orderReview } from "@/app/mod/actions";

export function OrderReview({ orderId, ai, mode = "review" }: { orderId: string; ai: boolean; mode?: "review" | "recovery" }) {
  const [text, setText] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const run = async (lang: "en" | "bn") => {
    setBusy(true); setError("");
    const r = await (mode === "recovery" ? orderRecovery(orderId) : orderReview(orderId, lang)).catch(() => ({ error: "The request failed. Try again.", text: undefined }));
    setBusy(false); setError(r.error ?? ""); if (r.text) setText(r.text);
  };
  return <section className="card p-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">{mode === "recovery" ? "AI recovery plan" : "AI order review"}</h2><p className="text-xs text-slate-500">A draft from this order&apos;s recorded steps, materials and margin. Check it before acting; it changes nothing.</p></div>
      <div className="flex gap-2"><button type="button" className="btn-primary" disabled={!ai || busy} onClick={() => run("en")}>{mode === "recovery" ? "Suggest recovery" : "Write review"}</button></div></div>
    {!ai && <p className="mt-2 text-amber-700">AI is off: no API key on the server.</p>}
    {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    {text && <textarea className="input mt-3 h-56 w-full" value={text} onChange={(e) => setText(e.target.value)} aria-label="Order review draft" />}
  </section>;
}
