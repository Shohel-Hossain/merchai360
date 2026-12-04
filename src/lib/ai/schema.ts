import { z } from "zod";
import { FIELD_KEYS } from "../catalog";

// Every property is required and "" means "not stated": this keeps the schema inside the structured-output limits
// and gives the model an explicit way to leave something blank instead of inventing it.
const source = {
  page: z.number().int().describe("1-based page number in the PDF; 0 if the document has no pages"),
  location: z.string().describe("Where on the page, or sheet and cell, or table/heading name"),
  quote: z.string().describe("Short text copied exactly from the document that supports this entry"),
  uncertain: z.boolean().describe("true if the text is unclear, handwritten, partly legible or needs interpretation"),
};

export const ExtractionSchema = z.object({
  summary: z.string().describe("Structured tech pack summary, 4 to 8 sentences, using only stated facts"),
  fields: z.array(z.object({
    key: z.enum(FIELD_KEYS),
    subject: z.string().describe('What it applies to, e.g. "Body fabric", "Collar", "Main label"; "" if the whole garment'),
    label: z.string(), value: z.string(), unit: z.string(), ...source,
  })),
  measurements: z.array(z.object({
    code: z.string().describe('Point of measure code as printed, "" if none'),
    name: z.string(), size: z.string(), value: z.string().describe("Exactly as written"),
    unit: z.string(), tolPlus: z.string(), tolMinus: z.string(), ...source,
  })),
  bom: z.array(z.object({
    category: z.enum(["FABRIC", "TRIM", "ACCESSORY", "PACKAGING"]),
    item: z.string(), description: z.string(), placement: z.string(), color: z.string(), supplier: z.string(),
    consumption: z.string(), unit: z.string(), price: z.string(), currency: z.string(), ...source,
  })),
  issues: z.array(z.object({
    type: z.enum(["MISSING", "CONFLICT", "UNCLEAR"]), severity: z.enum(["HIGH", "MEDIUM", "LOW"]),
    message: z.string(), location: z.string(),
  })),
  questions: z.array(z.object({ question: z.string().describe("Polite, specific question to the buyer, in English"), reason: z.string() })),
});
export type Extraction = z.infer<typeof ExtractionSchema>;
