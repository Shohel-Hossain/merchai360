import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { versionForOrg } from "@/lib/scope";
import { aiConfigured, aiLabel } from "@/lib/ai/provider";
import { Badge, Flash } from "@/components/ui";
import { Poll } from "@/components/poll";
import { analyzeVersion, setApproval } from "../../../actions";
import { BomTab, CostingTab, ItemsTab, IssuesTab, QuestionsTab } from "./tabs";

const TABS = [["specs", "Specifications"], ["measurements", "Measurements"], ["entries", "BOM entries"], ["issues", "Missing & conflicts"], ["bom", "BOM"], ["costing", "Costing input"], ["questions", "Buyer questions"]] as const;

export default async function VersionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; error?: string; notice?: string }> }) {
  const u = await requireUser();
  const v = await versionForOrg((await params).id, u.orgId);
  const sp = await searchParams;
  const tab = TABS.find((t) => t[0] === sp.tab)?.[0] ?? "specs";
  const [versions, pending, open] = await Promise.all([
    db.techPackVersion.findMany({ where: { techPackId: v.techPackId }, orderBy: { versionNo: "asc" }, select: { id: true, versionNo: true } }),
    db.extractedItem.count({ where: { versionId: v.id, status: "PENDING" } }),
    db.issue.count({ where: { versionId: v.id, resolved: false } }),
  ]);
  const locked = v.status === "APPROVED" || v.status === "EXTRACTING";
  const ctx = { v, canReview: can(u.role, "review") && !locked, canEditBom: can(u.role, "editBom"), canApprove: can(u.role, "approve") };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{v.techPack.buyerName} · {v.techPack.title}</p>
          <h1 className="page-title text-2xl font-semibold">{v.techPack.styleNumber} <span className="text-slate-400">v{v.versionNo}</span> <Badge value={v.status} /> {v.isDemo && <Badge tone="amber">Demo data, not live AI output</Badge>}</h1>
          <p className="mt-1 text-sm"><a className="text-accent hover:underline" href={`/api/versions/${v.id}/file`} target="_blank">{v.fileName}</a> · {pending} awaiting review · {open} open issues</p>
          <p className="mt-1 flex gap-1 text-sm">Versions: {versions.map((x) => <Link key={x.id} href={`/versions/${x.id}?tab=${tab}`} className={`rounded px-2 ${x.id === v.id ? "bg-navy text-white" : "bg-slate-200"}`}>v{x.versionNo}</Link>)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(u.role, "upload") && <Link className="btn" href={`/upload?techPack=${v.techPackId}`}>Upload new version</Link>}
          {versions.length > 1 && <Link className="btn" href={`/versions/${v.id}/compare`}>Compare versions</Link>}
          <a className="btn" href={`/api/versions/${v.id}/export?format=xlsx&view=measurements`} title="Size-wise measurement table with tolerances">Measurement sheet</a>
          <a className="btn" href={`/api/versions/${v.id}/export?format=xlsx`}>Export Excel</a>
          <a className="btn" href={`/api/versions/${v.id}/export?format=pdf`}>Export PDF</a>
          {can(u.role, "upload") && aiConfigured() && !locked && <form action={analyzeVersion}><input type="hidden" name="versionId" value={v.id} /><button className="btn" title="Only possible before any AI entry has been reviewed. Manual entries are kept.">{v.model ? "Re-analyze" : `Analyze with ${aiLabel()}`}</button></form>}
          {ctx.canApprove && v.status !== "EXTRACTING" && <form action={setApproval}><input type="hidden" name="versionId" value={v.id} />
            {v.status === "APPROVED" ? <button className="btn" name="action" value="reopen">Reopen</button> : <button className="btn-primary" name="action" value="approve">Approve specifications</button>}</form>}
        </div>
      </div>
      <Flash error={sp.error} notice={sp.notice} />
      {v.status === "EXTRACTING" && <div className="card mb-4 p-4 text-sm"><Poll versionId={v.id} />{aiLabel()} is reading the tech pack. Large files can take a few minutes; this page updates by itself.</div>}
      {v.status === "FAILED" && <Flash error={`Analysis failed: ${v.error}`} />}
      {v.summary && <div className="card mb-4 p-4 text-sm leading-relaxed">{v.summary}</div>}
      <nav className="mb-4 flex gap-1 overflow-x-auto border-b border-edge">{TABS.map(([k, l]) => <Link key={k} href={`/versions/${v.id}?tab=${k}`} className={`whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${k === tab ? "border-accent text-accent" : "border-transparent text-slate-500"}`}>{l}</Link>)}</nav>
      {tab === "specs" && <ItemsTab {...ctx} kind="FIELD" tab={tab} />}
      {tab === "measurements" && <ItemsTab {...ctx} kind="MEASUREMENT" tab={tab} />}
      {tab === "entries" && <ItemsTab {...ctx} kind="BOM" tab={tab} />}
      {tab === "issues" && <IssuesTab {...ctx} />}
      {tab === "bom" && <BomTab {...ctx} />}
      {tab === "costing" && <CostingTab {...ctx} />}
      {tab === "questions" && <QuestionsTab {...ctx} canReview={can(u.role, "review")} />}
    </>
  );
}
