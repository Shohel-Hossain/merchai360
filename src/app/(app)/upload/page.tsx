import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { aiConfigured, aiLabel, aiName } from "@/lib/ai/provider";
import { maxUploadBytes } from "@/lib/files";
import { Flash } from "@/components/ui";
import { uploadTechPack } from "../../actions";

export default async function Upload({ searchParams }: { searchParams: Promise<{ techPack?: string; error?: string }> }) {
  const u = await requireUser("upload");
  const sp = await searchParams;
  const pack = sp.techPack ? await db.techPack.findFirst({ where: { id: sp.techPack, orgId: u.orgId } }) : null;
  const ai = aiConfigured();
  return (
    <div className="max-w-xl">
      <h1 className="mb-4 page-title text-2xl font-semibold">{pack ? `New version of ${pack.styleNumber}` : "Upload tech pack"}</h1>
      <Flash error={sp.error} />
      <form action={uploadTechPack} className="card space-y-3 p-5">
        {pack ? <input type="hidden" name="techPackId" value={pack.id} /> : <>
          <label className="block"><span className="label">Buyer</span><input className="input" name="buyerName" required /></label>
          <label className="block"><span className="label">Style number</span><input className="input" name="styleNumber" required /></label>
          <label className="block"><span className="label">Title</span><input className="input" name="title" required placeholder="Men's pique polo" /></label>
        </>}
        <label className="block"><span className="label">File: PDF (including scans), DOCX, XLSX, JPG or PNG, up to {maxUploadBytes() / 1048576} MB</span>
          <input className="input" type="file" name="file" required accept=".pdf,.docx,.xlsx,.jpg,.jpeg,.png" /></label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="analyze" defaultChecked={ai} disabled={!ai} className="mt-1" />
          <span>Analyze with {aiLabel()}. The file is sent to the {aiName() === "gemini" ? "Google Gemini API. On Google's free tier it may be used to improve Google products and read by reviewers, so do not send confidential buyer files" : "Anthropic API"}.{!ai && <span className="block text-amber-700">Unavailable: no API key is configured. You can still upload and enter specifications by hand.</span>}</span></label>
        <button className="btn-primary">Upload</button>
      </form>
    </div>
  );
}
