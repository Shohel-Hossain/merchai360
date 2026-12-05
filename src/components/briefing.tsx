"use client";
import { useState } from "react";
import { dailyBrief } from "@/app/mod/actions";

export function Briefing({ ai, buyerId, ownerId }: { ai: boolean; buyerId: string; ownerId: string }) {
  const [text, setText] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const run = async (lang: "en" | "bn") => {
    setBusy(true); setError("");
    const r = await dailyBrief(lang, buyerId, ownerId).catch(() => ({ error: "The request failed. Try again.", text: undefined }));
    setBusy(false); setError(r.error ?? ""); if (r.text) setText(r.text);
  };
  return <section className="card p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">AI daily briefing</h2><p className="text-xs text-slate-500">A draft summary of today&apos;s flags. Check it against the lists below.</p></div>
      <div className="flex gap-2"><button type="button" className="btn-primary" disabled={!ai || busy} onClick={() => run("bn")}>{busy ? "Writing" : "বাংলায় briefing"}</button><button type="button" className="btn" disabled={!ai || busy} onClick={() => run("en")}>In English</button></div></div>
    {!ai && <p className="mt-2 text-sm text-amber-700">AI is off: no API key on the server.</p>}
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    {text && <textarea className="input mt-3 h-64 w-full" value={text} onChange={(e) => setText(e.target.value)} aria-label="Briefing draft" />}
  </section>;
}
