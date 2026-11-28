import { eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { roles, staffMembers } from "../db/schema";
import { getEffectivePermissions } from "./permissions";
import { levelOfActor } from "./hierarchy";

export interface ActorFacts {
  staffMemberId: string | null;
  isSuperadmin: boolean;
  level: number;
  permissions: Map<string, number | null>;
}

/** Nivel y permisos de quien actúa, para aplicar la jerarquía. El superadmin vale 100 y tiene todos los permisos. */
export async function loadActorFacts(
  db: Database,
  actor: { staffMemberId: string | null },
): Promise<ActorFacts> {
  if (!actor.staffMemberId) {
    return {
      staffMemberId: null,
      isSuperadmin: true,
      level: levelOfActor({ isSuperadmin: true, roleLevel: null }),
      permissions: new Map(),
    };
  }
  const [row] = await db
    .select({ level: roles.level })
    .from(staffMembers)
    .innerJoin(roles, eq(roles.id, staffMembers.roleId))
    .where(eq(staffMembers.id, actor.staffMemberId))
    .limit(1);
  return {
    staffMemberId: actor.staffMemberId,
    isSuperadmin: false,
    level: levelOfActor({ isSuperadmin: false, roleLevel: row?.level ?? null }),
    permissions: await getEffectivePermissions(db, actor.staffMemberId),
  };
}
