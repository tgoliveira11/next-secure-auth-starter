import { describe, it, expect } from "vitest";
import { buildPreferenceEtag, etagFromPreferenceRow, etagsMatch, normalizeIfMatchHeader } from "../preference-etag.js";

describe("preference-etag", () => {
  it("builds etag from updatedAt timestamp", () => {
    const date = new Date("2026-01-01T00:00:00.000Z");
    expect(buildPreferenceEtag(date)).toBe(`"${date.getTime()}"`);
  });

  it("matches etags including wildcard", () => {
    const etag = '"123"';
    expect(etagsMatch(etag, etag)).toBe(true);
    expect(etagsMatch(etag, "*")).toBe(true);
    expect(etagsMatch(etag, '"456"')).toBe(false);
  });

  it("derives the same ETag from a stored preference row", () => {
    const updatedAt = new Date("2026-01-01T00:00:00.000Z");
    expect(etagFromPreferenceRow({ updatedAt })).toBe(buildPreferenceEtag(updatedAt));
  });

  it.each([
    [undefined, null],
    ["  ", null],
    ['  "123"  ', '"123"'],
  ])("normalizes an optional If-Match header %s", (header, expected) => {
    expect(normalizeIfMatchHeader(header)).toBe(expected);
  });

});
