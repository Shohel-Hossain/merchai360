"use client";
import { useRef, type ReactNode } from "react";
/** Turns the scene slightly toward the pointer. Touch and reduced-motion users get the resting angle. */
export function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const set = (x: number, y: number) => { ref.current?.style.setProperty("--mx", String(x)); ref.current?.style.setProperty("--my", String(y)); };
  return <div ref={ref} className={className} onPointerLeave={() => set(0, 0)} onPointerMove={(e) => {
    if (e.pointerType !== "mouse" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
  }}>{children}</div>;
}
