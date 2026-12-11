import type { SecureAuthConfig } from "@/core/types";
import type { ConfigOverrideRepository, AdminConfigOverride } from "../repositories/config-override-repository";

const OVERRIDABLE_KEYS = new Set([
  "invites.enabled",
  "invites.defaultQuotaPerUser",
  "invites.codeExpiryDays",
  "passwordPolicy.minLength",
  "sessions.maxAgeSeconds",
  "profile.enabled",
  "preferences.enabled",
  "apiKeys.enabled",
  "ui.login.twoStep",
]);

/** Keys that must not be weakened via the admin panel at runtime (env/deployment only). */
export const RESTRICTED_CONFIG_OVERRIDE_KEYS = [
  "auth.magicLink.enabled",
  "auth.securityNotifications.enabled",
  "accountLockout.enabled",
  "invites.requireApproval",
  "invites.requireInviteCode",
  "passwordPolicy.enforcement",
  "passwordPolicy.checkBreachedPasswords",
  "sessions.singleActiveSession",
] as const;

function applyOverride(obj: Record<string, unknown>, key: string, value: unknown): void {
  // Apply the write-time allowlist again to persisted records.
  if (!OVERRIDABLE_KEYS.has(key)) return;

  const parts = key.split(".");
  let current = obj;
  for (const part of parts.slice(0, -1)) {
    if (part === "__proto__" || part === "constructor" || part === "prototype") return;
    const child = Object.hasOwn(current, part) ? current[part] : undefined;
    if (child && typeof child === "object") {
      current = child as Record<string, unknown>;
    } else {
      const branch: Record<string, unknown> = {};
      current[part] = branch;
      current = branch;
    }
  }
  const field = parts[parts.length - 1];
  if (field === "__proto__" || field === "constructor" || field === "prototype") return;
  current[field] = value;
}

type ConfigOverrideServiceDeps = {
  config: SecureAuthConfig;
  configOverrideRepository: ConfigOverrideRepository;
};

export function createConfigOverrideService({ config, configOverrideRepository }: ConfigOverrideServiceDeps) {
  let cache: Map<string, unknown> | null = null;
  let cacheLoadedAt = 0;
  const ttlMs = (config.admin?.configCacheTtlSeconds ?? 60) * 1000;

  async function loadCache(): Promise<Map<string, unknown>> {
    const rows = await configOverrideRepository.getAll();
    cache = new Map(rows.map((r) => [r.key, r.value]));
    cacheLoadedAt = Date.now();
    return cache;
  }

  async function getOverrides(): Promise<Map<string, unknown>> {
    if (cache && (ttlMs === 0 || Date.now() - cacheLoadedAt < ttlMs)) {
      return cache;
    }
    return loadCache();
  }

  function invalidateCache(): void {
    cache = null;
    cacheLoadedAt = 0;
  }

  async function applyOverrides(baseConfig: SecureAuthConfig): Promise<SecureAuthConfig> {
    const overrides = await getOverrides();
    if (overrides.size === 0) return baseConfig;
    const merged = JSON.parse(JSON.stringify(baseConfig)) as Record<string, unknown>;
    // Remove non-serializable fields that will be re-attached
    delete merged.db;
    delete merged.email;

    for (const [key, value] of overrides) {
      applyOverride(merged, key, value);
    }

    return { ...(merged as SecureAuthConfig), db: baseConfig.db, email: baseConfig.email };
  }

  async function setOverride(key: string, value: unknown, adminId: string): Promise<void> {
    if (!OVERRIDABLE_KEYS.has(key)) {
      throw new Error(`Key "${key}" is not overridable via admin panel`);
    }
    await configOverrideRepository.set(key, value, adminId);
    invalidateCache();
  }

  async function deleteOverride(key: string): Promise<void> {
    await configOverrideRepository.delete(key);
    invalidateCache();
  }

  async function listOverrides(): Promise<AdminConfigOverride[]> {
    return configOverrideRepository.getAll();
  }

  async function listAllKeys(baseConfig: SecureAuthConfig): Promise<Array<{ key: string; source: "admin" | "env" | "default"; value: unknown }>> {
    const overrides = await getOverrides();

    function getNestedValue(obj: unknown, path: string): unknown {
      const parts = path.split(".");
      let current: unknown = obj;
      for (const part of parts) {
        if (current === null || current === undefined || typeof current !== "object") return undefined;
        current = (current as Record<string, unknown>)[part];
      }
      return current;
    }

    return Array.from(OVERRIDABLE_KEYS).map((key) => {
      if (overrides.has(key)) {
        return { key, source: "admin" as const, value: overrides.get(key) };
      }
      const envValue = getNestedValue(baseConfig, key);
      return {
        key,
        source: envValue !== undefined ? "env" as const : "default" as const,
        value: envValue,
      };
    });
  }

  return {
    getOverrides,
    applyOverrides,
    setOverride,
    deleteOverride,
    listOverrides,
    listAllKeys,
    invalidateCache,
  };
}

export type ConfigOverrideService = ReturnType<typeof createConfigOverrideService>;
