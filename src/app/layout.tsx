import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "MerchAI 360", description: "AI tech pack analysis for garments merchandising" };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
