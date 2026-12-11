import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "./client.js";
import { preferencesApi } from "./preferences.js";

vi.mock("./client.js", () => ({
  apiClient: { get: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));

describe("preferences API client", () => {
  beforeEach(() => vi.clearAllMocks());

  it("encodes namespace and key and omits absent namespaces", async () => {
    await preferencesApi.list();
    await preferencesApi.get("display/theme", "team space");
    await preferencesApi.exportAll();
    expect(apiClient.get).toHaveBeenNthCalledWith(1, "/api/account/preferences");
    expect(apiClient.get).toHaveBeenNthCalledWith(2, "/api/account/preferences/display%2Ftheme?namespace=team%20space");
    expect(apiClient.get).toHaveBeenNthCalledWith(3, "/api/account/preferences/export");
  });

  it("adds optimistic write headers only when provided", async () => {
    const path = "/api/account/preferences/theme";
    await preferencesApi.set("theme", "dark");
    await preferencesApi.set("theme", "light", undefined, { ifMatch: '"old"' });
    await preferencesApi.delete("theme");
    await preferencesApi.delete("theme", undefined, { ifMatch: '"current"' });
    expect(apiClient.put).toHaveBeenNthCalledWith(1, path, { value: "dark" }, undefined);
    expect(apiClient.put).toHaveBeenNthCalledWith(2, path, { value: "light" }, { headers: { "If-Match": '"old"' } });
    expect(apiClient.delete).toHaveBeenNthCalledWith(1, path, undefined, undefined);
    expect(apiClient.delete).toHaveBeenNthCalledWith(2, path, undefined, { headers: { "If-Match": '"current"' } });
  });

  it("includes per-key ETags only for conditional batch updates", async () => {
    const entries = { theme: "dark" };
    const ifMatch = { theme: '"old"' };
    await preferencesApi.patch(entries, "profile");
    await preferencesApi.patch(entries, "profile", { ifMatch });
    expect(apiClient.patch).toHaveBeenNthCalledWith(1, "/api/account/preferences?namespace=profile", { entries });
    expect(apiClient.patch).toHaveBeenNthCalledWith(2, "/api/account/preferences?namespace=profile", { entries, ifMatch });
  });
});
