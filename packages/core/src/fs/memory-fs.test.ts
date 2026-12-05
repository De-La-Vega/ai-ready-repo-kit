import { describe, expect, it } from "vitest";

import { createMemoryFs } from "./memory-fs.js";
import type { DirResult } from "./repo-fs.js";

const sortedEntries = (result: DirResult) =>
  result.status === "ok"
    ? [...result.entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    : result;

describe("createMemoryFs files", () => {
  const fs = createMemoryFs({
    "CLAUDE.md": "# Project",
    "docs/guide.md": "Guide",
    "secret.txt": { kind: "unreadable" },
  });

  it("reads a file at the root and in a directory", async () => {
    await expect(fs.readText("CLAUDE.md")).resolves.toEqual({ status: "ok", text: "# Project" });
    await expect(fs.readText("docs/guide.md")).resolves.toEqual({ status: "ok", text: "Guide" });
  });

  it("normalizes . and .. segments inside the root", async () => {
    await expect(fs.readText("./docs/../docs/guide.md")).resolves.toEqual({
      status: "ok",
      text: "Guide",
    });
  });

  it("reports a missing file and a path through a file as missing", async () => {
    await expect(fs.readText("AGENTS.md")).resolves.toEqual({ status: "missing" });
    await expect(fs.readText("CLAUDE.md/nested")).resolves.toEqual({ status: "missing" });
  });

  it("reports an unreadable file and a directory as unreadable", async () => {
    await expect(fs.readText("secret.txt")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readText("docs")).resolves.toEqual({ status: "unreadable" });
  });

  it("never reads above the root", async () => {
    await expect(fs.readText("../CLAUDE.md")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readDir("..")).resolves.toEqual({ status: "unreadable" });
  });
});

describe("createMemoryFs directories", () => {
  it("lists the root with implicit and explicit directories", async () => {
    const fs = createMemoryFs({
      "README.md": "Readme",
      "src/index.ts": "",
      empty: { kind: "directory" },
      socket: { kind: "other" },
    });

    expect(sortedEntries(await fs.readDir(""))).toEqual([
      { name: "README.md", kind: "file", isLink: false },
      { name: "empty", kind: "directory", isLink: false },
      { name: "socket", kind: "other", isLink: false },
      { name: "src", kind: "directory", isLink: false },
    ]);
    await expect(fs.readDir("empty")).resolves.toEqual({ status: "ok", entries: [] });
  });

  it("reports a missing directory and a file as missing", async () => {
    const fs = createMemoryFs({ "README.md": "Readme" });

    await expect(fs.readDir("src")).resolves.toEqual({ status: "missing" });
    await expect(fs.readDir("README.md")).resolves.toEqual({ status: "missing" });
  });

  it("lists an unreadable directory as a directory but cannot read it", async () => {
    const fs = createMemoryFs({ locked: { kind: "directory", unreadable: true } });

    expect(sortedEntries(await fs.readDir(""))).toEqual([
      { name: "locked", kind: "directory", isLink: false },
    ]);
    await expect(fs.readDir("locked")).resolves.toEqual({ status: "unreadable" });
  });

  it("cannot read anything below an unreadable directory", async () => {
    const fs = createMemoryFs({
      locked: { kind: "directory", unreadable: true },
      "locked/a.md": "A",
      "locked/sub/b.md": "B",
    });

    await expect(fs.readText("locked/a.md")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readDir("locked/sub")).resolves.toEqual({ status: "unreadable" });
  });

  it("lists an unreadable file as a file", async () => {
    const fs = createMemoryFs({ "secret.txt": { kind: "unreadable" } });

    expect(sortedEntries(await fs.readDir(""))).toEqual([
      { name: "secret.txt", kind: "file", isLink: false },
    ]);
  });
});

describe("createMemoryFs links", () => {
  const fs = createMemoryFs({
    "AGENTS.md": "# Agents",
    "CLAUDE.md": { kind: "link", target: "AGENTS.md" },
    "shared/review/SKILL.md": "Skill",
    ".claude/skills/review": { kind: "link", target: "shared/review" },
    outside: { kind: "link", target: "../secret" },
    broken: { kind: "link", target: "missing.md" },
    "loop-a": { kind: "link", target: "loop-b" },
    "loop-b": { kind: "link", target: "loop-a" },
  });

  it("reports links with the kind of their target", async () => {
    expect(sortedEntries(await fs.readDir(""))).toEqual([
      { name: ".claude", kind: "directory", isLink: false },
      { name: "AGENTS.md", kind: "file", isLink: false },
      { name: "CLAUDE.md", kind: "file", isLink: true },
      { name: "broken", kind: "other", isLink: true },
      { name: "loop-a", kind: "other", isLink: true },
      { name: "loop-b", kind: "other", isLink: true },
      { name: "outside", kind: "other", isLink: true },
      { name: "shared", kind: "directory", isLink: false },
    ]);
    expect(sortedEntries(await fs.readDir(".claude/skills"))).toEqual([
      { name: "review", kind: "directory", isLink: true },
    ]);
  });

  it("reads through links to files and directories inside the root", async () => {
    await expect(fs.readText("CLAUDE.md")).resolves.toEqual({ status: "ok", text: "# Agents" });
    await expect(fs.readText(".claude/skills/review/SKILL.md")).resolves.toEqual({
      status: "ok",
      text: "Skill",
    });
    expect(sortedEntries(await fs.readDir(".claude/skills/review"))).toEqual([
      { name: "SKILL.md", kind: "file", isLink: false },
    ]);
  });

  it("resolves real paths through links inside the root", async () => {
    await expect(fs.realPath("CLAUDE.md")).resolves.toBe("AGENTS.md");
    await expect(fs.realPath(".claude/skills/review/SKILL.md")).resolves.toBe(
      "shared/review/SKILL.md",
    );
    await expect(fs.realPath("./AGENTS.md")).resolves.toBe("AGENTS.md");
    await expect(fs.realPath("")).resolves.toBe("");
  });

  it("has no real path for missing, outside, and cyclic entries", async () => {
    await expect(fs.realPath("missing.md")).resolves.toBeUndefined();
    await expect(fs.realPath("broken")).resolves.toBeUndefined();
    await expect(fs.realPath("outside")).resolves.toBeUndefined();
    await expect(fs.realPath("loop-a")).resolves.toBeUndefined();
    await expect(fs.realPath("../AGENTS.md")).resolves.toBeUndefined();
  });

  it("treats an outside link as unreadable", async () => {
    await expect(fs.readText("outside")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readDir("outside")).resolves.toEqual({ status: "unreadable" });
  });

  it("treats a broken link as missing", async () => {
    await expect(fs.readText("broken")).resolves.toEqual({ status: "missing" });
  });

  it("limits links followed across one whole path, like the operating system", async () => {
    const fs = createMemoryFs({ "a.md": "A", self: { kind: "link", target: "" } });

    await expect(fs.readText(`${"self/".repeat(40)}a.md`)).resolves.toEqual({
      status: "ok",
      text: "A",
    });
    await expect(fs.readText(`${"self/".repeat(41)}a.md`)).resolves.toEqual({
      status: "unreadable",
    });
  });

  it("treats a cyclic link as unreadable", async () => {
    await expect(fs.readText("loop-a")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readDir("loop-b")).resolves.toEqual({ status: "unreadable" });
  });
});

describe("createMemoryFs setup", () => {
  it.each(["", "..", "../x", "/"])("rejects the key %j", (key) => {
    expect(() => createMemoryFs({ [key]: "text" })).toThrow("Invalid memory path");
  });

  it("rejects a file that also has children", () => {
    expect(() => createMemoryFs({ docs: "text", "docs/a.md": "A" })).toThrow(
      "both a file and a directory",
    );
  });
});
