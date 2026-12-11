import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import type { SecureAuthServices } from "../core/types.js";
import { withApiKeyAuth } from "./api-key-auth.js";

describe("withApiKeyAuth", () => {
  function setup(principal: unknown, scopes?: string[]) {
    const validateKey = vi.fn().mockResolvedValue(principal);
    const services = { apiKeyService: { validateKey } } as unknown as SecureAuthServices;
    const handler = vi.fn(() => new Response(null, { status: 204 }));
    const run = withApiKeyAuth(services, handler, scopes === undefined ? undefined : { scopes });
    return { validateKey, handler, run };
  }

  it.each([undefined, "Basic test"])("rejects authorization header %s before validation", async (authorization) => {
    const { validateKey, run } = setup(null);
    const request = new NextRequest("http://localhost", {
      headers: authorization ? { authorization } : {},
    });
    expect((await run(request)).status).toBe(401);
    expect(validateKey).not.toHaveBeenCalled();
  });

  it("rejects unrecognized keys", async () => {
    const { validateKey, handler, run } = setup(null);
    const request = new NextRequest("http://localhost", { headers: { authorization: "Bearer test-key" } });
    expect((await run(request)).status).toBe(401);
    expect(validateKey).toHaveBeenCalledWith("test-key");
    expect(handler).not.toHaveBeenCalled();
  });

  it("denies missing scopes without calling the handler", async () => {
    const { handler, run } = setup({ scopes: ["read"] }, ["read", "write"]);
    const request = new NextRequest("http://localhost", { headers: { authorization: "Bearer test-key" } });
    const response = await run(request);
    expect(response.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });

  it.each([[undefined], [[]], [["read"]]])("passes the principal through for matching scopes %j", async (scopes) => {
    const principal = { scopes: ["read"] };
    const { handler, run } = setup(principal, scopes);
    const request = new NextRequest("http://localhost", { headers: { authorization: "Bearer test-key" } });
    expect((await run(request)).status).toBe(204);
    expect(handler).toHaveBeenCalledWith(request, principal);
  });
});
