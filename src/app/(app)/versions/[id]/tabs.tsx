import type { ExtractedItem, ItemKind, TechPackVersion, TechPack, BomLine } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { calcBom, totalsByCurrency } from "@/lib/bom";
import { FIELD_CATALOG } from "@/lib/catalog";
import { OTHER_COSTS, sourceRef } from "@/lib/export/data";
import { Badge, Table } from "@/components/ui";
import { Copy } from "@/components/copy";
import { addItem, confirmVerified, generateBom, resolveIssue, reviewItem, saveBomLine, saveQuestion, setOrderQty } from "../../../actions";

type Ctx = { v: Omit<TechPackVersion, "fileData"> & { techPack: TechPack }; canReview: boolean; canEditBom: boolean; canApprove: boolean };
const CATS = ["FABRIC", "TRIM", "ACCESSORY", "PACKAGING"];
const Hidden = (p: Record<string, string>) => <>{Object.entries(p).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}</>;

function Field({ name, label, value, form, disabled, w = "w-28" }: { name: string; label: string; value: string; form?: string; disabled?: boolean; w?: string }) {
  return <label className={`block ${w}`}><span className="label">{label}</span><input key={value} className="input" name={name} defaultValue={value} form={form} disabled={disabled} /></label>;
}

const QUOTE_TEXT = { VERIFIED: "Quote found in file", OTHER_PAGE: "Quote found on another page", NOT_FOUND: "Quote NOT found in file", UNCHECKABLE: "Check against the file by eye", NONE: "No quote" };

function Source({ i, versionId, pdf }: { i: ExtractedItem; versionId: string; pdf: boolean }) {
  const orig = i.original as Record<string, string> | null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
      {i.origin === "MANUAL" ? <Badge tone="gray">Manual entry</Badge> : <>
        {i.page && pdf ? <a className="text-accent hover:underline" target="_blank" href={`/api/versions/${versionId}/file#page=${i.page}`}>{sourceRef(i)}</a> : <span>{sourceRef(i) || "No location given"}</span>}
        {i.quote && <q className="italic">{i.quote}</q>}
        <Badge value={i.quoteCheck}>{QUOTE_TEXT[i.quoteCheck]}</Badge>
      </>}
      {i.uncertain && <Badge tone="amber">AI marked uncertain</Badge>}
      {orig && <span>Edited. Originally: {Object.entries(orig).filter(([k, v]) => v !== (i as unknown as Record<string, string>)[k]).map(([k, v]) => `${k} “${v}”`).join(", ")}</span>}
    </div>
  );
}

export async function ItemsTab({ v, canReview, kind, tab }: Ctx & { kind: ItemKind; tab: string }) {
  const items = await db.extractedItem.findMany({ where: { versionId: v.id, kind }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  const sections = [...new Set(items.map((i) => i.section))];
  const pdf = v.mimeType === "application/pdf";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-500">Nothing is an approved specification until you confirm it and a manager approves the version.</p>
        {canReview && items.some((i) => i.status === "PENDING") && <form action={confirmVerified}><Hidden versionId={v.id} kind={kind} tab={tab} /><button className="btn">Confirm all with a verified quote and no doubt</button></form>}
      </div>
      {!items.length && <div className="card p-6 text-center text-sm text-slate-500">No entries yet. Analyze the file or add entries by hand below.</div>}
      {sections.map((s) => (
        <section key={s}>
          <h2 className="mb-2 font-semibold">{s}</h2>
          <div className="space-y-2">{items.filter((i) => i.section === s).map((i) => (
            <form key={i.id} action={reviewItem} className={`card p-3 ${i.status === "REJECTED" ? "opacity-60" : ""}`}>
              <Hidden versionId={v.id} id={i.id} tab={tab} />
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-40"><div className="text-sm font-medium">{i.label}</div><div className="text-xs text-slate-500">{kind === "BOM" ? i.key : kind === "MEASUREMENT" ? i.key : i.subject}</div></div>
                {kind === "FIELD" && <><Field name="value" label="Value" value={i.value} disabled={!canReview} w="min-w-52 flex-1" /><Field name="unit" label="Unit" value={i.unit} disabled={!canReview} w="w-20" /></>}
                {kind === "MEASUREMENT" && <><Field name="size" label="Size" value={i.size} disabled={!canReview} w="w-16" /><Field name="value" label="Value" value={i.value} disabled={!canReview} w="w-20" /><Field name="unit" label="Unit" value={i.unit} disabled={!canReview} w="w-16" /><Field name="tolPlus" label="Tol +" value={i.tolPlus} disabled={!canReview} w="w-16" /><Field name="tolMinus" label="Tol −" value={i.tolMinus} disabled={!canReview} w="w-16" /></>}
                {kind === "BOM" && <><Field name="value" label="Description" value={i.value} disabled={!canReview} w="min-w-52 flex-1" /><Field name="placement" label="Placement" value={i.placement} disabled={!canReview} /><Field name="color" label="Color" value={i.color} disabled={!canReview} w="w-24" /><Field name="consumption" label="Consumption" value={i.consumption} disabled={!canReview} w="w-24" /><Field name="unit" label="Unit" value={i.unit} disabled={!canReview} w="w-16" /><Field name="price" label="Price" value={i.price} disabled={!canReview} w="w-20" /><Field name="currency" label="Currency" value={i.currency} disabled={!canReview} w="w-20" /></>}
                <div className="ml-auto flex items-center gap-1"><Badge value={i.status} />
                  {canReview && <><button className="btn-primary" name="action" value="confirm">Confirm</button><button className="btn" name="action" value="save">Save</button><button className="btn" name="action" value="reject">Reject</button></>}</div>
              </div>
              <Source i={i} versionId={v.id} pdf={pdf} />
            </form>
          ))}</div>
        </section>
      ))}
      {canReview && (
        <form action={addItem} className="card flex flex-wrap items-end gap-2 p-3">
          <Hidden versionId={v.id} kind={kind} tab={tab} />
          <div className="w-full text-sm font-semibold">Add by hand</div>
          {kind === "FIELD" && <><label className="w-52"><span className="label">Specification</span><select className="input" name="key">{FIELD_CATALOG.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}</select></label><Field name="subject" label="Applies to" value="" /><Field name="value" label="Value" value="" w="min-w-52 flex-1" /><Field name="unit" label="Unit" value="" w="w-20" /></>}
          {kind === "MEASUREMENT" && <><Field name="code" label="Code" value="" w="w-20" /><Field name="label" label="Point of measure" value="" w="min-w-48 flex-1" /><Field name="size" label="Size" value="" w="w-16" /><Field name="value" label="Value" value="" w="w-20" /><Field name="unit" label="Unit" value="" w="w-16" /><Field name="tolPlus" label="Tol +" value="" w="w-16" /><Field name="tolMinus" label="Tol −" value="" w="w-16" /></>}
          {kind === "BOM" && <><label className="w-36"><span className="label">Category</span><select className="input" name="category">{CATS.map((c) => <option key={c}>{c}</option>)}</select></label><Field name="label" label="Item" value="" w="w-44" /><Field name="value" label="Description" value="" w="min-w-48 flex-1" /><Field name="placement" label="Placement" value="" /><Field name="color" label="Color" value="" w="w-24" /><Field name="unit" label="Unit" value="" w="w-20" /></>}
          <button className="btn-primary">Add</button>
        </form>
      )}
    </div>
  );
}

export async function IssuesTab({ v, canReview }: Ctx) {
  const issues = await db.issue.findMany({ where: { versionId: v.id }, orderBy: [{ resolved: "asc" }, { severity: "asc" }, { type: "asc" }] });
  return (
    <Table head={["Severity", "Type", "Issue", "Found by", "Resolution"]} empty="No missing or conflicting information found.">
      {issues.map((i) => (
        <tr key={i.id} className={i.resolved ? "opacity-60" : ""}>
          <td><Badge value={i.severity} /></td><td>{i.type}</td><td className="min-w-64">{i.message}<div className="text-xs text-slate-500">{i.location}</div></td>
          <td className="whitespace-nowrap text-xs">{{ RULE: "Automatic check", AI: "Claude", DEMO: "Demo data" }[i.source]}</td>
          <td className="min-w-64">{canReview ? <form action={resolveIssue} className="flex gap-1"><Hidden versionId={v.id} id={i.id} />
            {i.resolved ? <><span className="flex-1 text-sm">{i.resolution}</span><button className="btn">Reopen</button></> : <><input className="input" name="resolution" placeholder="How was it resolved?" /><button className="btn">Resolve</button></>}</form> : i.resolution || (i.resolved ? "Resolved" : "Open")}</td>
        </tr>
      ))}
    </Table>
  );
}

function QtyForm({ v, canEditBom, tab }: Ctx & { tab: string }) {
  return <form action={setOrderQty} className="flex items-end gap-2"><Hidden versionId={v.id} tab={tab} /><Field name="orderQty" label="Order quantity (pieces)" value={v.orderQty?.toString() ?? ""} disabled={!canEditBom} w="w-48" />{canEditBom && <button className="btn">Set</button>}</form>;
}

function BomForm({ v, l, canEditBom, canApprove, stale }: Ctx & { l?: BomLine; stale?: boolean }) {
  const s = (x: unknown) => String(x ?? "");
  const calc = l && calcBom(l, v.orderQty);
  const f = (name: keyof BomLine, label: string, w: string) => <Field name={name} label={label} value={s(l?.[name])} disabled={!canEditBom} w={w} />;
  return (
    <form action={saveBomLine} className="card p-3">
      <Hidden versionId={v.id} id={l?.id ?? ""} revision={s(l?.revision)} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="w-36"><span className="label">Category</span><select key={l?.category} className="input" name="category" defaultValue={l?.category} disabled={!canEditBom}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
        {f("item", "Item", "w-44")}{f("description", "Description", "min-w-52 flex-1")}{f("placement", "Placement", "w-28")}{f("color", "Color", "w-24")}{f("supplier", "Supplier", "w-32")}
        {f("consumption", "Consumption / pc", "w-32")}{f("unit", "Unit", "w-16")}{f("wastagePct", "Wastage %", "w-24")}{f("price", "Price / unit", "w-24")}{f("currency", "Currency", "w-20")}
        <div className="ml-auto flex items-center gap-1">{l && <><Badge value={l.status}>{l.status === "CONFIRMED" ? "APPROVED" : l.status}</Badge><span className="text-xs text-slate-500">rev {l.revision}</span></>}
          {canEditBom && <button className={l ? "btn" : "btn-primary"} name="action" value="save">{l ? "Save" : "Add line"}</button>}
          {l && canApprove && <><button className="btn-primary" name="action" value="approve">Approve</button><button className="btn" name="action" value="reject">Reject</button></>}</div>
      </div>
      {calc && <p className="mt-2 text-xs text-slate-600">{calc.formula && <span className="font-mono">{calc.formula}. </span>}{calc.missing.length > 0 && <span className="text-amber-700">Input required: {calc.missing.join(", ")}.</span>}</p>}
      {stale && <p className="mt-1 text-xs text-red-700">The tech pack entry behind this line is no longer confirmed. Check this line.</p>}
    </form>
  );
}

export async function BomTab(ctx: Ctx) {
  const { v, canEditBom } = ctx;
  const lines = await db.bomLine.findMany({ where: { versionId: v.id }, orderBy: [{ category: "asc" }, { item: "asc" }], include: { sourceItem: true, revisions: { orderBy: { revision: "desc" } } } });
  const t = totalsByCurrency(lines, v.orderQty);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3"><QtyForm {...ctx} tab="bom" />
        {canEditBom && <form action={generateBom}><Hidden versionId={v.id} /><button className="btn-primary">Generate BOM from confirmed entries</button></form>}</div>
      <p className="text-sm text-slate-500">Requirement = consumption × order quantity × (1 + wastage%). Value = requirement × price. Price must be per the same unit as consumption. Blank inputs are never assumed; enter 0 for no wastage.</p>
      {lines.map((l) => <div key={l.id}><BomForm {...ctx} l={l} stale={l.sourceItem ? l.sourceItem.status !== "CONFIRMED" : false} />
        {l.revisions.length > 0 && <details className="ml-3 mt-1 text-xs text-slate-500"><summary className="cursor-pointer">Revision history</summary>{l.revisions.map((r) => { const s = r.snapshot as Record<string, string | null>; return <p key={r.id}>rev {r.revision}, replaced {r.createdAt.toISOString().slice(0, 16).replace("T", " ")} UTC: {s.item} | consumption {s.consumption ?? "blank"} {s.unit} | wastage {s.wastagePct ?? "blank"} | price {s.price ?? "blank"} {s.currency} | {s.supplier}</p>; })}</details>}</div>)}
      {!lines.length && <div className="card p-6 text-center text-sm text-slate-500">No BOM lines yet.</div>}
      <div className="card p-4 text-sm"><b>Material value: </b>{t.totals.map((x) => `${x.total.toFixed(2)} ${x.currency}`).join(" + ") || "not available"}{t.incomplete > 0 && <span className="text-amber-700"> · {t.incomplete} incomplete lines are excluded</span>}</div>
      {canEditBom && <><h2 className="pt-2 font-semibold">Add a line</h2><BomForm {...ctx} canApprove={false} /></>}
    </div>
  );
}

export async function CostingTab(ctx: Ctx) {
  const { v } = ctx;
  const [fields, lines] = await Promise.all([
    db.extractedItem.findMany({ where: { versionId: v.id, kind: "FIELD", status: "CONFIRMED" }, orderBy: { sortOrder: "asc" } }),
    db.bomLine.findMany({ where: { versionId: v.id, status: { not: "REJECTED" } }, orderBy: [{ category: "asc" }, { item: "asc" }] }),
  ]);
  const t = totalsByCurrency(lines, v.orderQty);
  const need = <span className="font-medium text-amber-700">Input required</span>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3"><QtyForm {...ctx} tab="costing" /><a className="btn-primary" href={`/api/versions/${v.id}/export?format=xlsx`}>Download Excel with formulas</a></div>
      <p className="text-sm text-slate-500">Preliminary input sheet built from confirmed specifications and the BOM. It is not a costing: fill the blanks in the BOM tab or in Excel.</p>
      <h2 className="font-semibold">Confirmed specifications</h2>
      <Table head={["Specification", "Applies to", "Value"]} empty="Confirm specifications to see them here.">{fields.map((f) => <tr key={f.id}><td>{f.label}</td><td>{f.subject}</td><td>{f.value} {f.unit}</td></tr>)}</Table>
      <h2 className="font-semibold">Materials</h2>
      <Table head={["Item", "Consumption / pc", "Wastage %", "Requirement", "Price", "Value"]} empty="Generate the BOM first.">
        {lines.map((l) => { const c = calcBom(l, v.orderQty); return <tr key={l.id}><td>{l.item}</td><td>{l.consumption ? `${l.consumption} ${l.unit}` : need}</td><td>{l.wastagePct?.toString() ?? need}</td><td>{c.requirement ? `${c.requirement} ${l.unit}` : "—"}</td><td>{l.price ? `${l.price} ${l.currency}` : need}</td><td>{c.value ? `${c.value.toFixed(2)} ${l.currency}` : "—"}</td></tr>; })}
      </Table>
      <p className="text-sm"><b>Material value: </b>{t.totals.map((x) => `${x.total.toFixed(2)} ${x.currency}`).join(" + ") || "not available"} ({t.incomplete} incomplete lines excluded)</p>
      <h2 className="font-semibold">Other cost inputs still to be collected</h2>
      <Table head={["Cost head", "Amount"]} empty="">{OTHER_COSTS.map((c) => <tr key={c}><td>{c}</td><td>{need}</td></tr>)}</Table>
    </div>
  );
}

export async function QuestionsTab({ v, canReview }: Ctx) {
  const qs = await db.question.findMany({ where: { versionId: v.id }, orderBy: [{ source: "asc" }, { id: "asc" }] });
  const open = qs.filter((q) => q.include && !q.answer);
  const email = `Subject: Clarification required - Style ${v.techPack.styleNumber} (tech pack v${v.versionNo})\n\nDear ${v.techPack.buyerName} team,\n\nWhile reviewing the tech pack for style ${v.techPack.styleNumber}, we need your clarification on the following:\n\n${open.map((q, i) => `${i + 1}. ${q.question}`).join("\n")}\n\nKind regards`;
  return (
    <div className="space-y-3">
      {open.length > 0 && <details className="card p-4"><summary className="cursor-pointer text-sm font-semibold">Email draft with {open.length} unanswered questions (review before sending; the app does not send email)</summary><pre className="my-3 whitespace-pre-wrap font-sans text-sm">{email}</pre><Copy text={email} /></details>}
      {qs.map((q) => (
        <form key={q.id} action={saveQuestion} className="card space-y-2 p-3"><Hidden versionId={v.id} id={q.id} />
          <textarea key={q.question} className="input" name="question" rows={2} defaultValue={q.question} disabled={!canReview} />
          <p className="text-xs text-slate-500">{q.reason}</p>
          <div className="flex flex-wrap items-center gap-2"><input key={q.answer} className="input min-w-52 flex-1" name="answer" defaultValue={q.answer} placeholder="Buyer's answer" disabled={!canReview} />
            <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="include" defaultChecked={q.include} disabled={!canReview} />Include</label>{canReview && <button className="btn">Save</button>}</div>
        </form>
      ))}
      {canReview && <form action={saveQuestion} className="card flex gap-2 p-3"><Hidden versionId={v.id} /><input className="input" name="question" placeholder="Add your own question" /><button className="btn-primary">Add</button></form>}
    </div>
  );
}
