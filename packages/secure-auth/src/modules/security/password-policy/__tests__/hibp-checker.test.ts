import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { checkPasswordBreached } from "../hibp-checker";
import { buildTestSecureAuthConfig } from "@/test/helpers/create-test-secure-auth";

describe("hibp checker", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const enabledConfig = buildTestSecureAuthConfig({
    passwordPolicy: { checkBreachedPasswords: true },
  });

  it("returns false without calling fetch when checkBreachedPasswords is not set (default off)", async () => {
    await expect(checkPasswordBreached("AnyPassword123!")).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns true when password hash suffix is in mocked response", async () => {
    const password = "PwnedPassword123!";
    const hash = "FAF7008E2839836AAF37D17E05A95083850CB15E";
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => `${hash.slice(5)}:123`,
    });

    await expect(checkPasswordBreached(password, enabledConfig)).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      `https://api.pwnedpasswords.com/range/${hash.slice(0, 5)}`,
      {
        signal: expect.any(AbortSignal),
        redirect: "error",
        headers: { "Add-Padding": "true" },
      }
    );
  });

  it("ignores a matching padded entry with a zero count", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => "08E2839836AAF37D17E05A95083850CB15E:0",
    });
    await expect(checkPasswordBreached("PwnedPassword123!", enabledConfig)).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("returns false when password hash suffix is not in mocked response", async () => {
    const password = "UniquePassword123!";

    fetchMock.mockResolvedValue({
      ok: true,
      text: async () => "000000000000000000000000000000000:1",
    });

    await expect(checkPasswordBreached(password, enabledConfig)).resolves.toBe(false);
  });

  it("returns false when fetch throws network error", async () => {
    fetchMock.mockRejectedValue(new Error("network down"));
    await expect(checkPasswordBreached("AnyPassword123!", enabledConfig)).resolves.toBe(false);
  });

  it("returns false when fetch times out", async () => {
    fetchMock.mockImplementation((_url, init?: { signal?: AbortSignal }) => {
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });
    });

    await expect(checkPasswordBreached("AnyPassword123!", enabledConfig)).resolves.toBe(false);
  }, 10000);

  it("returns false without calling fetch when checkBreachedPasswords is false", async () => {
    const config = buildTestSecureAuthConfig({
      passwordPolicy: { checkBreachedPasswords: false },
    });

    await expect(checkPasswordBreached("AnyPassword123!", config)).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
