import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Table } from "@/components/ui";
export default async function Audit() {
  const u = await requireUser("viewAudit");
  const logs = await db.auditLog.findMany({ where: { orgId: u.orgId }, orderBy: { createdAt: "desc" }, take: 200 });
  return (<><h1 className="mb-1 page-title text-2xl font-semibold">Audit log</h1><p className="mb-4 text-sm text-slate-500">Latest 200 events. Times are Asia/Dhaka.</p>
    <Table head={["Time", "User", "Action", "Record", "Change"]} empty="No activity yet.">
      {logs.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{l.createdAt.toLocaleString("en-GB", { timeZone: "Asia/Dhaka" })}</td><td>{l.userName}</td><td>{l.action}</td><td className="text-xs">{l.entity}</td>
        <td className="max-w-md text-xs">{(l.before || l.after) && <details><summary className="cursor-pointer">Show</summary><pre className="whitespace-pre-wrap break-all">{JSON.stringify({ before: l.before, after: l.after }, null, 1)}</pre></details>}</td></tr>)}
    </Table></>);
}
