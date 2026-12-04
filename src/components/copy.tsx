"use client";
import { useState } from "react";
export function Copy({ text }: { text: string }) {
  const [state, set] = useState("Copy email draft");
  return <button type="button" className="btn" onClick={() => navigator.clipboard.writeText(text).then(() => set("Copied"), () => set("Copy failed: select the text"))}>{state}</button>;
}
