"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

const EVERY = 60_000, IDLE = 15 * 60_000;
/** Re-reads the dashboard every minute while the tab is visible and someone has been active recently. */
export function Live({ at }: { at: string }) {
  const router = useRouter(), [on, setOn] = useState(true), [idle, setIdle] = useState(false), [busy, start] = useTransition(), seen = useRef(0);
  useEffect(() => {
    seen.current = Date.now();
    const touch = () => { seen.current = Date.now(); setIdle(false); };
    const events = ["pointerdown", "pointermove", "keydown", "scroll"] as const;
    events.forEach((e) => addEventListener(e, touch, { passive: true }));
    const t = setInterval(() => {
      if (!on || document.hidden) return;
      if (Date.now() - seen.current > IDLE) return setIdle(true);
      start(() => router.refresh());
    }, EVERY);
    return () => { clearInterval(t); events.forEach((e) => removeEventListener(e, touch)); };
  }, [on, router]);
  const live = on && !idle;
  return <div className="flex flex-wrap items-center gap-2 text-sm">
    <span className="inline-flex items-center gap-1.5 font-medium"><span className={`h-2.5 w-2.5 rounded-full ${live ? "animate-pulse bg-emerald-500" : "bg-slate-300"}`} />{live ? "Live" : idle ? "Paused while idle" : "Paused"}</span>
    <span className="text-slate-500" aria-live="polite">{busy ? "Updating" : `Updated ${at}`}</span>
    <button type="button" className="btn" onClick={() => start(() => router.refresh())}>Refresh</button>
    <button type="button" className="btn" onClick={() => setOn(!on)}>{on ? "Pause" : "Resume"}</button>
  </div>;
}
