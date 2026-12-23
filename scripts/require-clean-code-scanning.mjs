import { pathToFileURL } from "node:url";

export async function requireCleanScanning(env = process.env, request = fetch) {
  const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GH_TOKEN: token } = env;
  if (!token || !repo || !/^[\w.-]+\/[\w.-]+$/.test(repo) ||
      !/^[a-f0-9]{40}$/.test(sha ?? "") || env.GITHUB_REF !== "refs/heads/main") {
    throw new Error("Release requires an authenticated main commit");
  }
  async function get(path) {
    const response = await request("https://api.github.com/repos/" + repo + "/" + path, {
      headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(15000), redirect: "error", cache: "no-store",
    });
    if (response.status !== 200) throw new Error("GitHub verification failed, HTTP " + response.status);
    return response.json();
  }
  const main = await get("git/ref/heads/main");
  if (main?.object?.sha !== sha) throw new Error("The release commit is no longer the main tip");
  const reports = await get("code-scanning/analyses?ref=refs%2Fheads%2Fmain&tool_name=CodeQL&per_page=100");
  const report = Array.isArray(reports) && reports.find(r =>
    r?.category === ".github/workflows/codeql.yml:analyze" && r.tool?.name === "CodeQL");
  if (!report || report.ref !== env.GITHUB_REF || report.commit_sha !== sha || report.error !== "" || report.warning !== "") {
    throw new Error("Require a complete, clean CodeQL analysis of this exact main commit");
  }
  // A single open result from any tool or severity blocks publication.
  const alerts = await get("code-scanning/alerts?state=open&per_page=1");
  if (!Array.isArray(alerts) || alerts.length !== 0) {
    throw new Error("Release blocked: GitHub Code Scanning must return zero open alerts");
  }
  console.log("CodeQL analysis verified for " + sha + ". Zero open Code Scanning alerts.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await requireCleanScanning();
}
