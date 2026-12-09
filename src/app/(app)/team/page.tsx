import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Flash, Table } from "@/components/ui";
import { addUser, toggleUser } from "../../actions";
export default async function Team({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const u = await requireUser("manageUsers");
  const users = await db.user.findMany({ where: { orgId: u.orgId }, orderBy: { createdAt: "asc" } });
  return (<><h1 className="mb-4 page-title text-2xl font-semibold">Team</h1><Flash error={(await searchParams).error} />
    <Table head={["Name", "Email", "Role", "Status", ""]} empty="">
      {users.map((x) => <tr key={x.id}><td>{x.name}</td><td>{x.email}</td><td>{x.role}</td><td><Badge tone={x.active ? "green" : "gray"}>{x.active ? "Active" : "Disabled"}</Badge></td>
        <td>{x.id !== u.id && <form action={toggleUser}><input type="hidden" name="id" value={x.id} /><button className="btn">{x.active ? "Disable" : "Enable"}</button></form>}</td></tr>)}
    </Table>
    <form action={addUser} className="card mt-4 flex flex-wrap items-end gap-2 p-4">
      <label><span className="label">Name</span><input className="input" name="name" required /></label>
      <label><span className="label">Email</span><input className="input" name="email" type="email" required /></label>
      <label><span className="label">Temporary password (10+)</span><input className="input" name="password" type="password" minLength={10} required autoComplete="new-password" /></label>
      <label><span className="label">Role</span><select className="input" name="role" defaultValue="MERCHANDISER">{["MERCHANDISER", "MANAGER", "VIEWER", "ADMIN"].map((r) => <option key={r}>{r}</option>)}</select></label>
      <button className="btn-primary">Add user</button>
    </form></>);
}
