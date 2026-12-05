import type { Prepared } from "../documents";
import type { Extraction } from "./schema";
import { anthropicProvider } from "./anthropic";
import { geminiModel, geminiProvider } from "./gemini";

export type AiResult = { data: Extraction; model: string; inputTokens: number; outputTokens: number };
export interface AiProvider { name: string; extractTechPack(doc: Prepared): Promise<AiResult> }

/** Claude or Gemini, chosen by which key the server has. AI_PROVIDER forces one when both are set. */
export function aiName(): "anthropic" | "gemini" | null {
  const claude = Boolean(process.env.ANTHROPIC_API_KEY), gemini = Boolean(process.env.GEMINI_API_KEY);
  if (process.env.AI_PROVIDER === "gemini") return gemini ? "gemini" : null;
  if (process.env.AI_PROVIDER === "anthropic") return claude ? "anthropic" : null;
  return claude ? "anthropic" : gemini ? "gemini" : null;
}
export const aiConfigured = () => aiName() !== null;
export const aiLabel = () => (aiName() === "gemini" ? "Gemini" : "Claude");
export const aiModel = () => (aiName() === "gemini" ? geminiModel() : process.env.ANTHROPIC_MODEL || "claude-opus-5-5");

export function getProvider(): AiProvider {
  const name = aiName();
  if (!name) throw new Error("No AI key is configured. Set GEMINI_API_KEY or ANTHROPIC_API_KEY on the server.");
  return name === "gemini" ? geminiProvider() : anthropicProvider();
}
