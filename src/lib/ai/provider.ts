import type { Prepared } from "../documents";
import type { Extraction } from "./schema";
import { anthropicProvider } from "./anthropic";

export type AiResult = { data: Extraction; model: string; inputTokens: number; outputTokens: number };
export interface AiProvider { name: string; extractTechPack(doc: Prepared): Promise<AiResult> }

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

/** Add OpenAI or Gemini by implementing AiProvider and selecting it here. */
export function getProvider(): AiProvider {
  if (!aiConfigured()) throw new Error("No Claude API key is configured. Set ANTHROPIC_API_KEY on the server.");
  return anthropicProvider();
}
