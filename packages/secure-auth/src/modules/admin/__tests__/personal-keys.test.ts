import { it, expect, vi } from "vitest";
import { personalKeys } from "../services/personal-keys";
import type { DbClient } from "@/lib/db/types";
const repo = vi.hoisted(() => ({
  owner: vi.fn(), insert: vi.fn(), lock: vi.fn(), candidates: vi.fn(), touch: vi.fn(),
  list: vi.fn(), revoke: vi.fn(),
}));
vi.mock("../repositories/personal-repository", () => ({ personalRepository: () => repo }));
const db = {} as DbClient;
const policy = { audience: "test", scope: "submit" };
it("refuses disabled and missing policies", () => {
  expect(() => personalKeys(() => false)(db,policy)).toThrow();
  for (const field of ["audience","scope"]) {
    expect(() => personalKeys(() => true)(db,{...policy,[field]:""})).toThrow();
  }
});
it("binds an active owner, rejects generic bearer tokens and verifies with a fresh row lock", async () => {
  const api = personalKeys(()=>true)(db,policy);
  repo.owner.mockResolvedValueOnce([]);
  await expect(api.issue("inactive")).rejects.toThrow();
  repo.owner.mockResolvedValueOnce([{id:"a"}]);
  repo.insert.mockResolvedValueOnce([{keyId:"k"}]);
  const {rawKey} = await api.issue("a");
  expect(await api.verify("sa_invalid")).toBeNull();
  expect(repo.candidates).not.toHaveBeenCalled();
  const hash = repo.insert.mock.calls[0][1];
  expect(hash).not.toEqual(rawKey);
  repo.candidates.mockResolvedValue([{hash,keyId:"k",ownerId:"a"}]);
  expect(await api.verify(rawKey)).toEqual({keyId:"k",ownerId:"a"});
  expect(await api.verify(rawKey.slice(0,-1)+(rawKey.endsWith("a")?"b":"a"))).toBeNull();
  for (const row of [[],[{}],[{expiresAt:new Date(0)}]]) {
    repo.lock.mockResolvedValueOnce(row);
    await expect(api.lock("a","k")).rejects.toThrow();
  }
  expect(repo.touch).not.toHaveBeenCalled();
  repo.lock.mockResolvedValueOnce([{expiresAt:new Date(Date.now()+60000)}]);
  await api.lock("a","k");
  expect(repo.touch).toHaveBeenCalledWith("k");
});
