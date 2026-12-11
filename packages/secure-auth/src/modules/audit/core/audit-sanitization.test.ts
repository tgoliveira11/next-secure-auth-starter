import { describe, expect, it } from "vitest";
import { sanitizeAuditMetadata } from "./audit-sanitization";

describe("audit metadata sanitization", () => {
  it("returns null for absent metadata and metadata without safe entries", () => {
    expect(sanitizeAuditMetadata()).toBeNull();
    expect(sanitizeAuditMetadata({ unrelated: "value", reason: "password=example" })).toBeNull();
  });

  it("keeps allowlisted metadata with safe values and removes sensitive strings", () => {
    expect(sanitizeAuditMetadata({
      unrelated: "drop-me",
      statusCode: 403,
      method: "POST",
      reason: "secret=example",
    })).toEqual({ statusCode: 403, method: "POST" });
  });
});
