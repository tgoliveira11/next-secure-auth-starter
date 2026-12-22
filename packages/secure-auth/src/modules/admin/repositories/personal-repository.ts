import { and, eq, isNull, sql } from "drizzle-orm";
import { apiKeys, users } from "@/lib/db/schema";
import type { DbClient } from "@/lib/db/types";

export type PersonalPolicy = { audience: string; scope: string };
export function personalRepository(db: DbClient, policy: PersonalPolicy) {
  const scopes = [policy.audience, policy.scope];
  const valid = and(
    sql`left(${apiKeys.keyPrefix},3) = 'sp_'`,
    eq(apiKeys.scopes, scopes), isNull(apiKeys.revokedAt),
    sql`${apiKeys.expiresAt} > clock_timestamp()`,
    eq(users.status, "active")
  );
  const fields = { keyId: apiKeys.id, ownerId: users.id, expiresAt: apiKeys.expiresAt };
  const join = eq(users.id, apiKeys.createdBy);
  return {
    async owner(ownerId: string) {
      return db.select({ id: users.id }).from(users)
        .where(and(eq(users.id, ownerId), eq(users.status, "active"))).for("update");
    },
    async insert(ownerId: string, keyHash: string, keyPrefix: string) {
      return db.insert(apiKeys).values({
        createdBy: ownerId, name: policy.audience, scopes, keyHash, keyPrefix,
        expiresAt: sql`clock_timestamp() + interval '90 days'`,
      }).returning({ keyId: apiKeys.id });
    },
    candidates(prefix: string) {
      return db.select({ ...fields, hash: apiKeys.keyHash }).from(apiKeys).innerJoin(users, join)
        .where(and(valid, eq(apiKeys.keyPrefix, prefix)));
    },
    list(ownerId: string) {
      return db.select(fields).from(apiKeys).innerJoin(users, join)
        .where(and(valid, eq(users.id, ownerId)));
    },
    lock(ownerId: string, keyId: string) {
      return db.select(fields).from(apiKeys).innerJoin(users, join)
        .where(and(valid, eq(users.id, ownerId), eq(apiKeys.id, keyId))).for("update");
    },
    touch(keyId: string) {
      return db.update(apiKeys).set({ lastUsedAt: new Date() })
        .where(and(eq(apiKeys.id,keyId),sql`(${apiKeys.lastUsedAt} is null or ${apiKeys.lastUsedAt} < now() - interval '1 hour')`));
    },
    revoke(ownerId: string, keyId: string) {
      return db.update(apiKeys).set({ revokedAt: new Date() }).where(and(
        eq(apiKeys.id,keyId), eq(apiKeys.createdBy,ownerId), eq(apiKeys.scopes,scopes),
        sql`left(${apiKeys.keyPrefix},3) = 'sp_'`, isNull(apiKeys.revokedAt)
      )).returning({ keyId: apiKeys.id });
    },
  };
}
