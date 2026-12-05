import { describe, expect, it } from "vitest";

import { joinPath } from "./repo-fs.js";

describe("joinPath", () => {
  it("returns the name for the root", () => {
    expect(joinPath("", "CLAUDE.md")).toBe("CLAUDE.md");
  });

  it("joins a nested directory and a name with a slash", () => {
    expect(joinPath(".claude/skills", "review")).toBe(".claude/skills/review");
  });
});
