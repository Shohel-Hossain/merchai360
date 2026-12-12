import type { Metadata } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/figtree";
import "./globals.css";
export const metadata: Metadata = { title: "Merchandising AI 360", description: "Garments merchandising workspace: costing, consumption, tech packs, TNA, samples and buyer email" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
