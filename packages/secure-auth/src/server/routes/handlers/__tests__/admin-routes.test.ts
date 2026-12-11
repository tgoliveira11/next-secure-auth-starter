import { describe, it, expect, vi, beforeEach } from "vitest";
import { getTestServices } from "@/test/helpers/mock-services";
import type { SecureAuthServices } from "@/core/types";

const mocks = vi.hoisted(() => ({
  requireAdminUser: vi.fn(),
  requireMutatingAdminUser: vi.fn(),
  listUsers: vi.fn(),
  approveUser: vi.fn(),
  setUserStatus: vi.fn(),
  listLockedAccounts: vi.fn(),
  listFrozenAccounts: vi.fn(),
  unlockByUserId: vi.fn(),
  listCodes: vi.fn(),
  generateCode: vi.fn(),
  revokeCode: vi.fn(),
  listKeys: vi.fn(),
  createKey: vi.fn(),
  revokeKey: vi.fn(),
  listAllKeys: vi.fn(),
  setOverride: vi.fn(),
  deleteOverride: vi.fn(),
}));

vi.mock("@/modules/admin/lib/require-admin", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/modules/admin/lib/require-admin")>();
  return { ...actual, requireAdminUser: mocks.requireAdminUser, requireMutatingAdminUser: mocks.requireMutatingAdminUser };
});

import {
  AdminDisabledError,
  ForbiddenError,
} from "@/modules/admin/lib/require-admin";
import { UnauthorizedError } from "@/modules/auth/lib/session";

const ADMIN_ID = "00000000-0000-4000-8000-000000000001";
const USER_ID = "00000000-0000-4000-8000-000000000002";
const INVITE_ID = "00000000-0000-4000-8000-000000000003";
const KEY_ID = "00000000-0000-4000-8000-000000000004";

let services: SecureAuthServices;

const adminSession = {
  session: { id: ADMIN_ID, email: "admin@example.com" },
  user: { id: ADMIN_ID, role: "admin" as const },
};

async function buildServices() {
  return getTestServices({ admin: { enabled: true, path: "/admin" } }, (base) => ({
    adminService: {
      ...base.adminService,
      listUsers: mocks.listUsers,
      approveUser: mocks.approveUser,
      setUserStatus: mocks.setUserStatus,
    },
    lockoutService: {
      ...base.lockoutService,
      listLockedAccounts: mocks.listLockedAccounts,
      listFrozenAccounts: mocks.listFrozenAccounts,
      unlockByUserId: mocks.unlockByUserId,
    },
    inviteService: {
      ...base.inviteService,
      listCodes: mocks.listCodes,
      generateCode: mocks.generateCode,
      revokeCode: mocks.revokeCode,
    },
    apiKeyService: {
      ...base.apiKeyService,
      listKeys: mocks.listKeys,
      createKey: mocks.createKey,
      revokeKey: mocks.revokeKey,
    },
    configOverrideService: {
      ...base.configOverrideService,
      listAllKeys: mocks.listAllKeys,
      setOverride: mocks.setOverride,
      deleteOverride: mocks.deleteOverride,
    },
  }));
}

describe("admin API routes", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    mocks.requireAdminUser.mockResolvedValue(adminSession);
    mocks.requireMutatingAdminUser.mockImplementation(async (_request, svc) => mocks.requireAdminUser(svc));
    mocks.listUsers.mockResolvedValue({ users: [], total: 0 });
    mocks.listLockedAccounts.mockResolvedValue([]);
    mocks.listFrozenAccounts.mockResolvedValue([]);
    mocks.unlockByUserId.mockResolvedValue(undefined);
    mocks.approveUser.mockResolvedValue(null);
    mocks.setUserStatus.mockResolvedValue(null);
    mocks.listCodes.mockResolvedValue([]);
    mocks.generateCode.mockResolvedValue({ code: "ABC123" });
    mocks.revokeCode.mockResolvedValue(undefined);
    mocks.listKeys.mockResolvedValue([]);
    mocks.createKey.mockResolvedValue({
      rawKey: "secret",
      apiKey: { id: KEY_ID, name: "CI key", keyHash: "hash" },
    });
    mocks.revokeKey.mockResolvedValue(undefined);
    mocks.listAllKeys.mockResolvedValue([]);
    mocks.setOverride.mockResolvedValue(undefined);
    mocks.deleteOverride.mockResolvedValue(undefined);
    services = await buildServices();
  });

  it("GET /admin/users returns list", async () => {
    const { createGetHandler } = await import("../admin/admin-users.js");
    const res = await createGetHandler(services)(
      new Request("http://localhost/api/auth/admin/users?role=admin&limit=10")
    );
    expect(res.status).toBe(200);
    expect(mocks.listUsers).toHaveBeenCalled();
  });

  it("PATCH /admin/users returns 400 without id", async () => {
    const { createPostHandler } = await import("../admin/admin-users.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ role: "admin" }),
      }),
      { params: Promise.resolve({}) }
    );
    expect(res.status).toBe(400);
  });

  it("PATCH /admin/users updates role", async () => {
    const setUserRole = vi.fn().mockResolvedValue({ id: USER_ID, role: "admin" });
    services = await getTestServices({ admin: { enabled: true, path: "/admin" } }, (base) => ({
      adminService: { ...base.adminService, setUserRole },
    }));
    const { createPostHandler } = await import("../admin/admin-users.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ role: "admin" }),
      }),
      { params: Promise.resolve({ id: USER_ID }) }
    );
    expect(res.status).toBe(200);
    expect(setUserRole).toHaveBeenCalledWith(USER_ID, "admin", ADMIN_ID);
  });

  it("PATCH /admin/users returns 422 for policy errors", async () => {
    const setUserRole = vi.fn().mockResolvedValue({ error: "Cannot demote last admin" });
    services = await getTestServices({ admin: { enabled: true, path: "/admin" } }, (base) => ({
      adminService: { ...base.adminService, setUserRole },
    }));
    const { createPostHandler } = await import("../admin/admin-users.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ role: "user" }),
      }),
      { params: Promise.resolve({ id: USER_ID }) }
    );
    expect(res.status).toBe(422);
  });

  it("PATCH /admin/users rejects pending status changes", async () => {
    const { createPostHandler } = await import("../admin/admin-users.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ status: "pending" }),
      }),
      { params: Promise.resolve({ id: USER_ID }) }
    );
    expect(res.status).toBe(422);
  });

  it("POST /admin/config returns 422 for non-overridable keys", async () => {
    mocks.setOverride.mockRejectedValue(new Error("Key is not overridable"));
    const { createPostHandler } = await import("../admin/admin-config.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ key: "invalid.key", value: true }),
      })
    );
    expect(res.status).toBe(422);
  });

  it("admin routes return 404 when admin disabled", async () => {
    mocks.requireAdminUser.mockRejectedValue(new AdminDisabledError());
    const { createGetHandler } = await import("../admin/admin-users.js");
    const res = await createGetHandler(services)(new Request("http://localhost"));
    expect(res.status).toBe(404);
  });

  it("admin routes return 403 for non-admin", async () => {
    mocks.requireAdminUser.mockRejectedValue(new ForbiddenError());
    const { createGetHandler } = await import("../admin/admin-locks.js");
    const res = await createGetHandler(services)(new Request("http://localhost"));
    expect(res.status).toBe(403);
  });

  it("GET /admin/locks returns locked and frozen lists", async () => {
    const { createGetHandler } = await import("../admin/admin-locks.js");
    const res = await createGetHandler(services)(new Request("http://localhost"));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ locked: [], frozen: [] });
  });

  it("POST /admin/locks unlocks account with valid userId", async () => {
    const { createPostHandler } = await import("../admin/admin-locks.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ userId: USER_ID }),
      })
    );
    expect(res.status).toBe(200);
    expect(mocks.unlockByUserId).toHaveBeenCalledWith(USER_ID, ADMIN_ID);
  });

  it("POST /admin/locks returns 400 without userId", async () => {
    const { createPostHandler } = await import("../admin/admin-locks.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", { method: "POST", body: JSON.stringify({}) })
    );
    expect(res.status).toBe(400);
  });

  it("GET /admin/waitlist returns pending users", async () => {
    const { createGetHandler } = await import("../admin/admin-waitlist.js");
    const res = await createGetHandler(services)(new Request("http://localhost"));
    expect(res.status).toBe(200);
    expect(mocks.listUsers).toHaveBeenCalledWith(
      expect.objectContaining({ status: "pending" })
    );
  });

  it("POST /admin/waitlist returns 404 for unknown user", async () => {
    const { createPostHandler } = await import("../admin/admin-waitlist.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ userId: USER_ID }),
      })
    );
    expect(res.status).toBe(404);
  });

  it("GET /admin/invites returns invite codes", async () => {
    const { createGetHandler } = await import("../admin/admin-invites.js");
    const res = await createGetHandler(services)(new Request("http://localhost"));
    expect(res.status).toBe(200);
  });

  it("POST /admin/invites creates invite", async () => {
    const { createPostHandler } = await import("../admin/admin-invites.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ maxUses: 1 }),
      })
    );
    expect(res.status).toBe(201);
  });

  it("DELETE /admin/invites revokes invite", async () => {
    const { createDeleteHandler } = await import("../admin/admin-invites.js");
    const res = await createDeleteHandler(services)(
      new Request("http://localhost", {
        method: "DELETE",
        body: JSON.stringify({ codeId: INVITE_ID }),
      })
    );
    expect(res.status).toBe(200);
  });

  it("GET /admin/api-keys returns keys", async () => {
    const { createGetHandler } = await import("../admin/admin-api-keys.js");
    const res = await createGetHandler(services)(new Request("http://localhost"));
    expect(res.status).toBe(200);
  });

  it("POST /admin/api-keys creates key", async () => {
    const { createPostHandler } = await import("../admin/admin-api-keys.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ name: "CI key" }),
      })
    );
    expect(res.status).toBe(201);
  });

  it("DELETE /admin/api-keys revokes key", async () => {
    const { createDeleteHandler } = await import("../admin/admin-api-keys.js");
    const res = await createDeleteHandler(services)(
      new Request("http://localhost", {
        method: "DELETE",
        body: JSON.stringify({ keyId: KEY_ID }),
      })
    );
    expect(res.status).toBe(200);
  });

  it("GET /admin/config returns override keys", async () => {
    const { createGetHandler } = await import("../admin/admin-config.js");
    const res = await createGetHandler(services)(new Request("http://localhost"));
    expect(res.status).toBe(200);
  });

  it("POST /admin/config sets override", async () => {
    const { createPostHandler } = await import("../admin/admin-config.js");
    const res = await createPostHandler(services)(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ key: "auth.magicLink.enabled", value: true }),
      })
    );
    expect(res.status).toBe(200);
  });

  it("DELETE /admin/config removes override", async () => {
    const { createDeleteHandler } = await import("../admin/admin-config.js");
    const res = await createDeleteHandler(services)(
      new Request("http://localhost", {
        method: "DELETE",
        body: JSON.stringify({ key: "auth.magicLink.enabled" }),
      })
    );
    expect(res.status).toBe(200);
  });

  it("admin routes return 401 when unauthenticated", async () => {
    mocks.requireAdminUser.mockRejectedValue(new UnauthorizedError("Authentication required"));
    const { createGetHandler } = await import("../admin/admin-api-keys.js");
    const res = await createGetHandler(services)(new Request("http://localhost"));
    expect(res.status).toBe(401);
  });

  it.each([
    ["config", () => import("../admin/admin-config.js")],
    ["invites", () => import("../admin/admin-invites.js")],
    ["waitlist", () => import("../admin/admin-waitlist.js")],
    ["API keys", () => import("../admin/admin-api-keys.js")],
    ["users", () => import("../admin/admin-users.js")],
  ] as const)("protects the %s listing when admin access is unavailable", async (_, load) => {
    const { createGetHandler } = await load();
    const handler = createGetHandler(services);
    mocks.requireAdminUser.mockRejectedValueOnce(new AdminDisabledError());
    expect((await handler(new Request("http://localhost"))).status).toBe(404);
    mocks.requireAdminUser.mockRejectedValueOnce(new ForbiddenError());
    expect((await handler(new Request("http://localhost"))).status).toBe(403);
  });

  it.each([
    ["config update", "POST", async () => (await import("../admin/admin-config.js")).createPostHandler],
    ["config delete", "DELETE", async () => (await import("../admin/admin-config.js")).createDeleteHandler],
    ["invite create", "POST", async () => (await import("../admin/admin-invites.js")).createPostHandler],
    ["invite revoke", "DELETE", async () => (await import("../admin/admin-invites.js")).createDeleteHandler],
    ["waitlist approve", "POST", async () => (await import("../admin/admin-waitlist.js")).createPostHandler],
    ["API key create", "POST", async () => (await import("../admin/admin-api-keys.js")).createPostHandler],
    ["API key revoke", "DELETE", async () => (await import("../admin/admin-api-keys.js")).createDeleteHandler],
  ] as const)("rejects invalid input and forbidden access for %s", async (_, method, load) => {
    const createHandler = await load();
    const handler = createHandler(services);
    expect((await handler(new Request("http://localhost", { method, body: "[]" }))).status).toBe(400);

    mocks.requireMutatingAdminUser.mockRejectedValueOnce(new ForbiddenError());
    expect((await handler(new Request("http://localhost", { method, body: "{}" }))).status).toBe(403);
  });

  it("passes list filters and their defaults to the user service", async () => {
    const { createGetHandler } = await import("../admin/admin-users.js");
    const handler = createGetHandler(services);
    await handler(new Request("http://localhost"));
    expect(mocks.listUsers).toHaveBeenLastCalledWith({
      role: undefined, status: undefined, search: undefined, limit: 50, offset: 0,
    });
    await handler(new Request("http://localhost?role=user&status=active&search=Alex&limit=500&offset=9"));
    expect(mocks.listUsers).toHaveBeenLastCalledWith({
      role: "user", status: "active", search: "Alex", limit: 200, offset: 9,
    });
  });

  it.each([
    ["active", { id: USER_ID, status: "active" }, 200],
    ["suspended", { error: "Cannot suspend this account" }, 422],
    ["active", null, 404],
  ] as const)("maps the result of setting user status to %s", async (status, result, code) => {
    mocks.setUserStatus.mockResolvedValueOnce(result);
    const { createPostHandler } = await import("../admin/admin-users.js");
    const response = await createPostHandler(services)(
      new Request("http://localhost", { method: "POST", body: JSON.stringify({ status }) }),
      { params: Promise.resolve({ id: USER_ID }) }
    );
    expect(response.status).toBe(code);
    expect(mocks.setUserStatus).toHaveBeenCalledWith(USER_ID, status, ADMIN_ID);
  });

  it("rejects an invalid user update before calling the user service", async () => {
    const { createPostHandler } = await import("../admin/admin-users.js");
    const response = await createPostHandler(services)(
      new Request("http://localhost", { method: "POST", body: JSON.stringify({ status: "unknown" }) }),
      { params: Promise.resolve({ id: USER_ID }) }
    );
    expect(response.status).toBe(400);
    expect(mocks.setUserStatus).not.toHaveBeenCalled();
  });

  it("returns the approved waitlist user", async () => {
    const approved = { id: USER_ID, status: "active" };
    mocks.approveUser.mockResolvedValueOnce(approved);
    const { createPostHandler } = await import("../admin/admin-waitlist.js");
    const response = await createPostHandler(services)(
      new Request("http://localhost", { method: "POST", body: JSON.stringify({ userId: USER_ID }) })
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(approved);
    expect(mocks.approveUser).toHaveBeenCalledWith(USER_ID, ADMIN_ID);
  });

});
