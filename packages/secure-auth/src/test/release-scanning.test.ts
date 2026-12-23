import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
// @ts-expect-error Release scripts run directly on Node and are not bundled.
import { requireCleanScanning } from "../../../../scripts/require-clean-code-scanning.mjs";

const sha = "a".repeat(40);
const env = { GH_TOKEN: "mock", GITHUB_REPOSITORY: "owner/project", GITHUB_SHA: sha, GITHUB_REF: "refs/heads/main" };
const report = {
  category: ".github/workflows/codeql.yml:analyze", ref: env.GITHUB_REF, commit_sha: sha,
  tool: { name: "CodeQL" }, error: "", warning: "",
};
const responses = (alerts: unknown, analyses: unknown = [report], head = sha) => vi.fn()
  .mockResolvedValueOnce(Response.json({ object: { sha: head } }))
  .mockResolvedValueOnce(Response.json(analyses))
  .mockResolvedValueOnce(Response.json(alerts));

describe("release Code Scanning gate", () => {
  it("accepts only a clean main scan and queries all open alerts without severity filters", async () => {
    const request = responses([]);
    await requireCleanScanning(env, request);
    expect(request.mock.calls[2]?.[0]).toBe("https://api.github.com/repos/owner/project/code-scanning/alerts?state=open&per_page=1");
  });

  it("blocks even informational alerts, unknown responses and API failures", async () => {
    for (const alerts of [[{ rule: { severity: "note" } }], [{ number: 5 }], {}]) {
      await expect(requireCleanScanning(env, responses(alerts))).rejects.toThrow(/zero open/);
    }
    await expect(requireCleanScanning(env, async () => new Response(null, { status: 403 }))).rejects.toThrow(/403/);
    await expect(requireCleanScanning(env, responses([], [report], "b".repeat(40)))).rejects.toThrow(/tip/);
    await expect(requireCleanScanning({ ...env, GH_TOKEN: "" }, responses([]))).rejects.toThrow(/authenticated/);
  });

  it("blocks missing, outdated, incomplete and failed analyses", async () => {
    for (const analyses of [[], [{}], [{ ...report, commit_sha: "stale" }], [{ ...report, error: "failed" }],
      [{ ...report, warning: "partial" }], [{ ...report, ref: "refs/heads/other" }]]) {
      await expect(requireCleanScanning(env, responses([], analyses))).rejects.toThrow(/CodeQL/);
    }
  });

  it("checks before installing and before every publication step, including recovery", () => {
    const steps = readFileSync(new URL("../../../../.github/workflows/publish-secure-auth.yml", import.meta.url), "utf8").split("      - name: ");
    for (const command of ["npm ci", "npm publish ", "git push origin", "gh release create"]) {
      const index = steps.findIndex(s => s.includes(command));
      expect(steps[index - 1]).toContain("node scripts/require-clean-code-scanning.mjs");
      expect(steps[index - 1]).not.toContain("if:");
    }
  });
});
