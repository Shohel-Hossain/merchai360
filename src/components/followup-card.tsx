"use client";
import { useState } from "react";
import { whatsappNumber, type Followup } from "@/lib/followups";

export function FollowupCard({ f }: { f: Followup }) {
  const [body, setBody] = useState(f.body), [msg, setMsg] = useState("");
  const wa = whatsappNumber(f.phone);
  return <article className={`card border-t-4 p-4 ${f.urgent ? "border-t-red-500" : "border-t-indigo-500"}`}>
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="font-semibold">{f.name}</h3><span className="text-xs text-slate-500">{f.to}, {f.count} item{f.count === 1 ? "" : "s"}{f.urgent ? ", urgent" : ""}</span></div>
    <p className="mt-1 text-sm text-slate-600">{f.subject}</p>
    <textarea className="input mt-2 h-48 w-full" value={body} onChange={(e) => setBody(e.target.value)} aria-label={`Message to ${f.name}`} />
    <div className="mt-2 flex flex-wrap gap-2">
      <a className="btn" href={`https://wa.me/${wa}?text=${encodeURIComponent(body)}`} target="_blank" rel="noreferrer">WhatsApp</a>
      <a className="btn" href={`mailto:${encodeURIComponent(f.email)}?subject=${encodeURIComponent(f.subject)}&body=${encodeURIComponent(body)}`}>Email</a>
      <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(body).then(() => setMsg("Copied"), () => setMsg("Select the text to copy it"))}>Copy</button>
      <span role="status" className="self-center text-xs text-slate-500">{msg}</span>
    </div>
    {(!f.email || !wa) && <p className="mt-1 text-xs text-slate-500">{[!f.email && "No email saved", !wa && "No WhatsApp number we can use, so you pick the chat"].filter(Boolean).join("; ")}.</p>}
  </article>;
}
