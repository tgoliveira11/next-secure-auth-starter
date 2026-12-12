import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { lookupVersion, verifyVersion } from "./verify-npm-release.mjs";

const artifact = Buffer.from("synthetic release artifact");
const dist = {
  integrity: "sha512-" + createHash("sha512").update(artifact).digest("base64"),
  tarball: "https://registry.npmjs.org/@tgoliveira/secure-auth/-/secure-auth-0.14.0.tgz",
};
const metadata = (overrides = {}) => Response.json({
  name: "@tgoliveira/secure-auth",
  version: "0.14.0",
  dist,
  ...overrides,
});

test("only an explicit 404 means a version is absent", async () => {
  assert.equal(await lookupVersion("0.14.0", async () => new Response(null, { status: 404 })), null);
  await assert.rejects(lookupVersion("0.14.0", async () => new Response(null, { status: 503 })), /HTTP 503/);
  await assert.rejects(lookupVersion("0.14.0", async () => metadata({ version: "0.13.2" })), /does not match/);
});

test("a release is verified only when the metadata and public bytes match", async () => {
  const request = (body) => async (url, options) => {
    assert.equal(options.redirect, "error");
    return url === dist.tarball ? body() : metadata();
  };
  assert.equal(await verifyVersion("0.14.0", artifact, request(() => new Response(artifact))), true);
  assert.equal(await verifyVersion("0.14.0", artifact, request(() => new Response(null, { status: 404 }))), false);
  await assert.rejects(verifyVersion("0.14.0", artifact, request(() => new Response("other"))), /Downloaded npm tarball/);
});

test("incorrect integrity or tarball origin stops verification", async () => {
  await assert.rejects(verifyVersion("0.14.0", artifact,
    async () => metadata({ dist: { ...dist, integrity: "sha512-invalid" } })), /integrity differs/);
  await assert.rejects(verifyVersion("0.14.0", artifact,
    async () => metadata({ dist: { ...dist, tarball: "https://example.test/file.tgz" } })), /unexpected tarball URL/);
});
