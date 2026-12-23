import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const registry = "https://registry.npmjs.org";
const name = "@tgoliveira/secure-auth";
const maxTarballBytes = 16 * 1024 * 1024;

export async function lookupVersion(version, request = fetch) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Invalid release version");
  const response = await request(`${registry}/${encodeURIComponent(name)}/${version}`, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`npm metadata returned HTTP ${response.status}`);
  const metadata = await response.json();
  if (metadata.name !== name || metadata.version !== version) {
    throw new Error("npm metadata does not match the requested release");
  }
  return metadata;
}

const integrityOf = (bytes) => "sha512-" + createHash("sha512").update(bytes).digest("base64");

export async function verifyVersion(version, artifact, request = fetch) {
  const metadata = await lookupVersion(version, request);
  if (!metadata) return false;
  const expected = integrityOf(artifact);
  if (metadata.dist?.integrity !== expected) {
    throw new Error("npm integrity differs from the validated tarball");
  }
  const tarball = `${registry}/@tgoliveira/secure-auth/-/secure-auth-${version}.tgz`;
  if (metadata.dist.tarball !== tarball) {
    throw new Error("npm metadata advertises an unexpected tarball URL");
  }
  const response = await request(tarball, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`npm tarball returned HTTP ${response.status}`);
  const length = Number(response.headers.get("content-length"));
  if (length > maxTarballBytes) throw new Error("npm tarball exceeds the verification limit");
  let total = 0;
  const hash = createHash("sha512");
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > maxTarballBytes) throw new Error("npm tarball exceeds the verification limit");
    hash.update(chunk);
  }
  if ("sha512-" + hash.digest("base64") !== expected) {
    throw new Error("Downloaded npm tarball differs from the validated artifact");
  }
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, version, path] = process.argv.slice(2);
  if (mode === "exists") {
    console.log((await lookupVersion(version)) ? "true" : "false");
  } else if (mode === "verify") {
    const artifact = await readFile(path);
    const attempts = 91; // Allow 15 minutes for CDN propagation. Only retry explicit 404s.
    for (let attempt = 1; attempt <= attempts; attempt++) {
      if (await verifyVersion(version, artifact)) {
        console.log(`Verified public npm tarball integrity for ${name}@${version}`);
        break;
      }
      if (attempt === attempts) throw new Error(`npm has not exposed ${name}@${version} and its tarball`);
      console.log(`Waiting for npm distribution (attempt ${attempt}/${attempts})`);
      await new Promise((resolve) => setTimeout(resolve, 10_000));
    }
  } else {
    throw new Error("Expected exists or verify");
  }
}
