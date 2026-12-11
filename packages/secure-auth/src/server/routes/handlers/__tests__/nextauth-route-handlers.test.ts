import { describe, expect, it, vi } from "vitest";
import type { SecureAuthServices } from "@/core/types";
import { buildTestSecureAuthConfig } from "@/test/helpers/create-test-secure-auth";
import { createNextAuthRouteHandlers } from "../auth/create-nextauth-route-handlers";

describe("NextAuth route handlers", () => {
  it("lazily builds and reuses the injected handler for GET and POST", async () => {
    const getAuthOptions = vi.fn().mockReturnValue({});
    const handler = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    const nextAuth = vi.fn().mockReturnValue(handler);
    const getServices = vi.fn().mockResolvedValue({
      config: buildTestSecureAuthConfig(),
      getAuthOptions,
    } as unknown as SecureAuthServices);

    const routes = createNextAuthRouteHandlers(nextAuth, getServices);
    expect(nextAuth).not.toHaveBeenCalled();

    const get = new Request("http://localhost/api/auth/session");
    const post = new Request("http://localhost/api/auth/signout", { method: "POST" });
    const context = { params: Promise.resolve({}) };
    expect((await routes.GET(get, context)).status).toBe(204);
    expect((await routes.POST(post, context)).status).toBe(204);
    expect(nextAuth).toHaveBeenCalledOnce();
    expect(nextAuth).toHaveBeenCalledWith(getAuthOptions.mock.results[0].value);
    expect(handler.mock.calls).toEqual([[get, context], [post, context]]);
  });
});
