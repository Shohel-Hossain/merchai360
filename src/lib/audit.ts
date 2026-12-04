import type { Prisma } from "../generated/prisma/client";
import { db } from "./db";
type Actor = { id: string; name: string; orgId: string };
export function audit(
  actor: Actor, action: string, entity: string, entityId: string,
  before?: unknown, after?: unknown, tx: Prisma.TransactionClient = db,
) {
  const json = (v: unknown) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  return tx.auditLog.create({
    data: { orgId: actor.orgId, userId: actor.id, userName: actor.name, action, entity, entityId, before: json(before), after: json(after) },
  });
}
