import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { DbClient } from "@/lib/db/types";
import { personalRepository, type PersonalPolicy } from "../repositories/personal-repository";

/** Bind policy in server code, never from request parameters. */
export function personalKeys(enabled: () => boolean) {
  return (db: DbClient, policy: PersonalPolicy) => {
    if (!enabled() || !policy.audience || !policy.scope) throw new Error("Personal API keys disabled");
    const repo = personalRepository(db, policy);
    return {
      async issue(ownerId: string) {
        if (!(await repo.owner(ownerId)).length) throw new Error("Inactive owner");
        const rawKey = "sp_" + randomBytes(32).toString("base64url");
        const [key] = await repo.insert(ownerId, await bcrypt.hash(rawKey, 10), rawKey.slice(0, 12));
        return { rawKey, keyId: key.keyId };
      },
      async verify(rawKey: string) {
        if (!/^sp_[A-Za-z0-9_-]{43}$/.test(rawKey)) return null;
        for (const key of await repo.candidates(rawKey.slice(0,12))) {
          if (await bcrypt.compare(rawKey, key.hash)) return { ownerId: key.ownerId, keyId: key.keyId };
        }
        return null;
      },
      async lock(ownerId: string, keyId: string) {
        const [key] = await repo.lock(ownerId, keyId);
        if (!key || !key.expiresAt || key.expiresAt.getTime() <= Date.now()) throw new Error("Inactive key");
        await repo.touch(keyId);
      },
      list: repo.list,
      revoke: repo.revoke,
    };
  };
}
