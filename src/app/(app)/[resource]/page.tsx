import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { RESOURCES, pretty } from "@/lib/resources";
import { refOptions, table } from "@/lib/records";
import { iso } from "@/lib/dates";
import { orderValue } from "@/lib/order";
import { Badge, Flash, Table } from "@/components/ui";
import { SectionTabs } from "@/components/tabs";

export default async function List({ params, searchParams }: { params: Promise<{ resource: string }>; searchParams: Promise<Record<string, string>> }) {
  const key = (await params).resource, r = RESOURCES[key];
  if (!r) notFound();
  const u = await requireUser(), sp = await searchParams, q = sp.q?.trim() ?? "";
  const filters = r.fields.filter((f) => f.type === "select" || (f.type === "ref" && ["buyer", "supplier"].includes(f.ref!)));
  const options = Object.fromEntries(await Promise.all(r.fields.filter((f) => f.type === "ref").map(async (f) => [f.name, await refOptions(f.ref!, u.orgId)])));
  const where: Record<string, unknown> = { orgId: u.orgId };
  if (q) where.OR = r.search.map((s) => ({ [s]: { contains: q, mode: "insensitive" } }));
  for (const f of filters) if (sp[f.name] && (f.type === "ref" || f.options!.includes(sp[f.name]))) where[f.name] = sp[f.name];
  const rows = (await table(r.model).findMany({ where, orderBy: { createdAt: "desc" }, take: 500 })) as Record<string, unknown>[];
  const cols = r.fields.filter((f) => f.list);
  const show = (row: Record<string, unknown>, f: (typeof cols)[number]) => {
    const v = row[f.name];
    if (f.type === "ref") return options[f.name].find((o: { id: string }) => o.id === v)?.label ?? "";
    if (f.type === "date") return iso(v as Date | null);
    if (f.type === "select") return <Badge value={String(v)}>{pretty(String(v))}</Badge>;
    return v == null ? "" : String(v);
  };
  const extra = r.model === "order" ? ["Quantity", "Value"] : r.model === "booking" ? ["Shortage"] : [];
  return (
    <>
      <SectionTabs current={key} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h1 className="page-title text-2xl font-semibold">{r.title}</h1>{can(u.role, "edit") && <Link className="btn-primary" href={`/${key}/new`}>New {r.one}</Link>}</div>
      <Flash error={sp.error} notice={sp.notice} />
      <form className="mb-3 flex flex-wrap gap-2">
        <input className="input max-w-xs" name="q" defaultValue={q} placeholder="Search" />
        {filters.map((f) => <select key={f.name} className="input max-w-48" name={f.name} defaultValue={sp[f.name] ?? ""} aria-label={f.label}><option value="">{f.label}: all</option>{f.type === "ref" ? options[f.name].map((o: { id: string; label: string }) => <option key={o.id} value={o.id}>{o.label}</option>) : f.options!.map((o) => <option key={o} value={o}>{pretty(o)}</option>)}</select>)}
        <button className="btn">Filter</button>
      </form>
      <Table head={[...cols.map((c) => c.label), ...extra]} empty={`No ${r.title.toLowerCase()} found.`}>
        {rows.map((row) => <tr key={String(row.id)}>
          {cols.map((c, i) => <td key={c.name}>{i === 0 ? <Link className="font-medium text-accent hover:underline" href={`/${key}/${row.id}`}>{show(row, c) || "Open"}</Link> : show(row, c)}</td>)}
          {r.model === "order" && <><td>{Number(row.quantity).toLocaleString("en-US")}</td><td className="whitespace-nowrap">{orderValue(row.quantity as number, row.unitPrice as string).toFixed(2)} {String(row.currency)}</td></>}
          {r.model === "booking" && <td>{Math.max(0, Number(row.requiredQty) - Number(row.receivedQty)).toLocaleString("en-US", { maximumFractionDigits: 4 })}</td>}
        </tr>)}
      </Table>
    </>
  );
}
