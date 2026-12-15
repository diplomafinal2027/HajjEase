import { db, type Db } from "./db.server";
import { clientIp, type SessionUser } from "./session.server";

export async function audit(
  actor: Pick<SessionUser, "id" | "role"> | null,
  action: string,
  entity?: string,
  entityId?: string,
  meta: Record<string, unknown> = {},
  client: Db = db,
) {
  await client.query(
    `insert into audit_logs (actor_id, actor_role, action, entity, entity_id, meta, ip)
     values ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [actor?.id ?? null, actor?.role ?? null, action, entity ?? null, entityId ?? null, JSON.stringify(meta), clientIp()],
  );
}
