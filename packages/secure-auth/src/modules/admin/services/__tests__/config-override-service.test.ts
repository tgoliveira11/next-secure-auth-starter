import { describe, it, expect, vi, beforeEach } from "vitest";
import { createConfigOverrideService } from "../config-override-service";

describe("config override service", () => {
  const configOverrideRepository = {
    getAll: vi.fn().mockResolvedValue([]),
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn(),
    delete: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects restricted security override keys", async () => {
    const service = createConfigOverrideService({
      config: { admin: { configCacheTtlSeconds: 0 } } as never,
      configOverrideRepository,
    });

    await expect(
      service.setOverride("passwordPolicy.checkBreachedPasswords", false, "admin-1")
    ).rejects.toThrow(/not overridable/);
    expect(configOverrideRepository.set).not.toHaveBeenCalled();
  });

  it("ignores restricted overrides loaded from storage while applying allowed keys", async () => {
    const base = {
      passwordPolicy: { checkBreachedPasswords: true },
      profile: { enabled: true },
    } as never;
    configOverrideRepository.getAll.mockResolvedValueOnce([
      { key: "passwordPolicy.checkBreachedPasswords", value: false },
      { key: "profile.enabled", value: false },
    ]);
    const service = createConfigOverrideService({ config: base, configOverrideRepository });

    await expect(service.applyOverrides(base)).resolves.toMatchObject({
      passwordPolicy: { checkBreachedPasswords: true },
      profile: { enabled: false },
    });
    expect(base).toMatchObject({ profile: { enabled: true } });
  });

  it("allows operational override keys", async () => {
    const service = createConfigOverrideService({
      config: { admin: { configCacheTtlSeconds: 0 } } as never,
      configOverrideRepository,
    });

    await service.setOverride("profile.enabled", true, "admin-1");
    expect(configOverrideRepository.set).toHaveBeenCalledWith("profile.enabled", true, "admin-1");
  });

  it("allows toggling the two-step login layout", async () => {
    const service = createConfigOverrideService({
      config: { admin: { configCacheTtlSeconds: 0 } } as never,
      configOverrideRepository,
    });

    await service.setOverride("ui.login.twoStep", true, "admin-1");
    expect(configOverrideRepository.set).toHaveBeenCalledWith("ui.login.twoStep", true, "admin-1");
  });
});
