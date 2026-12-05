/** Exercises the real SDK against a local stand-in for the Claude API: checks the request we send and how replies are handled. */
import { createServer, type Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anthropicProvider } from "@/lib/ai/anthropic";
import { geminiProvider, geminiText } from "@/lib/ai/gemini";
import { demoPack } from "../scripts/demo-content";

let server: Server, body: any, reply = { text: "", stop: "end_turn" };
beforeAll(async () => {
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c)).on("end", () => {
      body = JSON.parse(raw);
      res.writeHead(200, { "content-type": "text/event-stream" });
      const send = (type: string, d: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
      send("message_start", { message: { id: "msg_test", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, usage: { input_tokens: 10, output_tokens: 0 } } });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      send("content_block_delta", { index: 0, delta: { type: "text_delta", text: reply.text } });
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: reply.stop }, usage: { output_tokens: 20 } });
      send("message_stop", {});
      res.end();
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  process.env.ANTHROPIC_API_KEY = "test-key-not-real";
});
afterAll(() => void server.close());

const doc = { blocks: [{ type: "text" as const, text: "x" }], pages: null, paged: false };

describe("Claude provider", () => {
  it("requests structured output and validates the reply", async () => {
    reply = { text: JSON.stringify(demoPack(1).extraction), stop: "end_turn" };
    const r = await anthropicProvider().extractTechPack(doc);
    expect(body.model).toBe("claude-opus-5-5");
    expect(body.output_config.format.type).toBe("json_schema");
    expect(body.system).toContain("Never fill in typical");
    expect(r.data.measurements).toHaveLength(12);
    expect(r.outputTokens).toBe(20);
  });
  it("reports truncated output", async () => { reply = { text: '{"summary":', stop: "max_tokens" }; await expect(anthropicProvider().extractTechPack(doc)).rejects.toThrow(/Split the file/); });
  it("rejects a reply that breaks the schema", async () => { reply = { text: '{"summary":"x"}', stop: "end_turn" }; await expect(anthropicProvider().extractTechPack(doc)).rejects.toThrow(); });
});

describe("Gemini provider", () => {
  let g: Server, seen: any, key: string | undefined, out: { status: number; text: string; finish: string };
  beforeAll(async () => {
    g = createServer((req, res) => { let raw = ""; req.on("data", (c) => (raw += c)).on("end", () => {
      seen = { url: req.url, body: JSON.parse(raw) }; key = req.headers["x-goog-api-key"] as string;
      res.writeHead(out.status, { "content-type": "application/json" });
      res.end(JSON.stringify({ candidates: [{ finishReason: out.finish, content: { parts: [{ text: "thinking", thought: true }, { text: out.text }] } }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 7 } }));
    }); });
    await new Promise<void>((r) => g.listen(0, r));
    process.env.GEMINI_BASE_URL = `http://127.0.0.1:${(g.address() as { port: number }).port}`;
    process.env.GEMINI_API_KEY = "gemini-test-not-real";
  });
  afterAll(() => { delete process.env.GEMINI_API_KEY; g.close(); });
  const pdf = { blocks: [{ type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: "QUJD" } }], pages: null, paged: true };
  it("sends the file and schema, keeps the key out of the address, validates the reply", async () => {
    out = { status: 200, finish: "STOP", text: JSON.stringify(demoPack(1).extraction) };
    const r = await geminiProvider().extractTechPack(pdf);
    expect(seen.url).toBe("/v1beta/models/gemini-3.8-flash:generateContent");
    expect(key).toBe("gemini-test-not-real");
    expect(seen.body.contents[0].parts[0].inlineData).toEqual({ mimeType: "application/pdf", data: "QUJD" });
    expect(seen.body.generationConfig.responseFormat.text.schema.required).toContain("measurements");
    expect(r.data.measurements).toHaveLength(12);
    expect(r.outputTokens).toBe(7);
  });
  it("rejects bad or cut-off replies", async () => {
    out = { status: 200, finish: "STOP", text: '{"summary":"x"}' }; await expect(geminiProvider().extractTechPack(pdf)).rejects.toThrow(/expected structure/);
    out = { status: 200, finish: "MAX_TOKENS", text: "{" }; await expect(geminiProvider().extractTechPack(pdf)).rejects.toThrow(/Split the file/);
  });
  it("explains the free limit", async () => { out = { status: 429, finish: "", text: "" }; await expect(geminiText("s", [{ role: "user", content: "hi" }])).rejects.toThrow(/free limit/); });
  it("returns text without the model's thoughts", async () => { out = { status: 200, finish: "STOP", text: "Hello" }; expect((await geminiText("s", [{ role: "assistant", content: "a" }])).text).toBe("Hello"); expect(seen.body.contents[0].role).toBe("model"); });
});
