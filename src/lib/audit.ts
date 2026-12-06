import "server-only";
import { sql } from "./db";

export async function audit(actor: string, action: string, entity: string, entityId: string | null, details: Record<string, unknown> = {}) {
  try {
    await sql()`INSERT INTO audit_log (actor, action, entity, entity_id, details)
      VALUES (${actor}, ${action}, ${entity}, ${entityId}, ${sql().json(JSON.parse(JSON.stringify(details)))})`;
  } catch (err) {
    console.error("[audit] failed to write entry:", err);
  }
}
