import { z } from "zod";
import type { Prepared } from "../documents";
import { SYSTEM } from "./anthropic";
import { ExtractionSchema } from "./schema";
import type { AiProvider } from "./provider";

export const geminiModel = () => process.env.GEMINI_MODEL || "gemini-3.8-flash";
type Part = { text?: string; thought?: boolean; inlineData?: { mimeType: string; data: string } };
export type Turn = { role: "user" | "assistant"; content: string };

/** One generateContent call over REST. The key stays on the server and travels in a header, never in the address. */
async function call(system: string, contents: { role: string; parts: Part[] }[], generationConfig: object, timeout: number) {
  const base = process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com";
  let res: Response;
  try {
    res = await fetch(`${base}/v1beta/models/${encodeURIComponent(geminiModel())}:generateContent`, {
      method: "POST", signal: AbortSignal.timeout(timeout),
      headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig }),
    });
  } catch (e) {
    console.error(e);
    throw new Error("Gemini did not answer in time. Try again, or use a smaller file.");
  }
  if (!res.ok) {
    console.error("Gemini error", res.status, (await res.text()).slice(0, 1000));
    if (res.status === 429) throw new Error("The Gemini free limit is used up for now. Wait a few minutes (or until tomorrow) and try again.");
    if (res.status === 401 || res.status === 403) throw new Error("Gemini rejected the API key. Check GEMINI_API_KEY on the server.");
    if (res.status === 404) throw new Error(`Gemini does not offer the model "${geminiModel()}". Set GEMINI_MODEL to a current one.`);
    throw new Error(`Gemini could not process the request (error ${res.status}). Check the key and model, then try again.`);
  }
  const body = (await res.json()) as { candidates?: { finishReason?: string; content?: { parts?: Part[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number } };
  const c = body.candidates?.[0];
  return {
    finish: c?.finishReason ?? "BLOCKED",
    text: (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim(),
    inputTokens: body.usageMetadata?.promptTokenCount ?? 0, outputTokens: body.usageMetadata?.candidatesTokenCount ?? 0,
  };
}

export async function geminiText(system: string, messages: Turn[]) {
  const r = await call(system, messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })), { maxOutputTokens: 16000 }, 55_000);
  if (r.finish !== "STOP" && r.finish !== "MAX_TOKENS") throw new Error("The AI service declined this request.");
  if (!r.text) throw new Error("The AI returned an empty answer. Try again.");
  return { ...r, text: r.finish === "MAX_TOKENS" ? `${r.text}\n\n[Answer cut off: ask for a shorter or narrower result.]` : r.text };
}

const toPart = (b: Prepared["blocks"][number]): Part => {
  if (b.type === "text") return { text: b.text };
  if ((b.type === "document" || b.type === "image") && b.source.type === "base64") return { inlineData: { mimeType: b.source.media_type, data: b.source.data } };
  throw new Error("This file type cannot be sent to Gemini.");
};

export function geminiProvider(): AiProvider {
  return {
    name: "gemini",
    async extractTechPack(doc: Prepared) {
      const { $schema: _, ...schema } = z.toJSONSchema(ExtractionSchema) as Record<string, unknown>;
      const r = await call(SYSTEM, [{ role: "user", parts: [...doc.blocks.map(toPart), { text: "Analyze this tech pack." }] }],
        { maxOutputTokens: 64000, responseFormat: { text: { mimeType: "APPLICATION_JSON", schema } } }, 280_000);
      if (r.finish === "MAX_TOKENS") throw new Error("The tech pack produced more data than fits in one response. Split the file and upload the parts.");
      if (r.finish !== "STOP") throw new Error("The AI service declined to process this document.");
      let json: unknown;
      try { json = JSON.parse(r.text); } catch { throw new Error("The AI response did not match the expected structure."); }
      // Validated here as well: nothing is saved unless every required property is present.
      const parsed = ExtractionSchema.safeParse(json);
      if (!parsed.success) throw new Error("The AI response did not match the expected structure.");
      return { data: parsed.data, model: geminiModel(), inputTokens: r.inputTokens, outputTokens: r.outputTokens };
    },
  };
}
