"use client";
import { useFormStatus } from "react-dom";
export function Submit({ children, disabled }: { children: React.ReactNode; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return <button className="btn-primary" disabled={disabled || pending}>{pending ? "Working…" : children}</button>;
}
