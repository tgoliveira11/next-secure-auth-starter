import { describe, expect, it, vi } from "vitest";
import type { SecureAuthServices } from "@/core/types";
import { buildTestSecureAuthConfig } from "@/test/helpers/create-test-secure-auth";
import { createGetHandler } from "../auth/login-trace";

describe("login trace route", () => {
  it.each([
    { authTrace: false, exposeTraceRoute: true },
    { authTrace: true, exposeTraceRoute: false },
  ])("keeps trace events private unless both flags are enabled (%j)", async (debug) => {
    const getAuthTraceEvents = vi.fn();
    const services = {
      config: buildTestSecureAuthConfig({ debug }),
      ctx: { authTrace: { getAuthTraceEvents } },
    } as unknown as SecureAuthServices;
    expect((await createGetHandler(services)()).status).toBe(404);
    expect(getAuthTraceEvents).not.toHaveBeenCalled();
  });

  it("returns trace events on explicit opt-in", async () => {
    const events = [{ step: "login.complete" }];
    const services = {
      config: buildTestSecureAuthConfig({ debug: { authTrace: true, exposeTraceRoute: true } }),
      ctx: { authTrace: { getAuthTraceEvents: () => events } },
    } as unknown as SecureAuthServices;
    const response = await createGetHandler(services)();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ events });
  });
});
