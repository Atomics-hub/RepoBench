import { describe, expect, it } from "vitest";
import { parseShortstat } from "../src/core/git.js";

describe("git helpers", () => {
  it("parses git shortstat output", () => {
    expect(parseShortstat(" 2 files changed, 10 insertions(+), 3 deletions(-)")).toEqual({
      filesChanged: 2,
      insertions: 10,
      deletions: 3
    });
    expect(parseShortstat(" 1 file changed, 1 insertion(+)")).toEqual({
      filesChanged: 1,
      insertions: 1,
      deletions: 0
    });
  });
});
