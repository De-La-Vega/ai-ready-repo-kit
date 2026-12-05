import { describe, expect, it } from "vitest";

import { createPathLookup } from "./exact-path.js";
import { createMemoryFs, type MemoryNode } from "./memory-fs.js";
import type { RepoFs } from "./repo-fs.js";

const countingFs = (tree: Record<string, MemoryNode>) => {
  const fs = createMemoryFs(tree);
  const listed: string[] = [];
  const counted: RepoFs = {
    readDir: (path) => {
      listed.push(path);
      return fs.readDir(path);
    },
    readText: (path) => fs.readText(path),
  };
  return { fs: counted, listed };
};

describe("createPathLookup", () => {
  const tree: Record<string, MemoryNode> = {
    "CLAUDE.md": "# Project",
    ".claude/settings.json": "{}",
    "shared/rules.md": "Rules",
    alias: { kind: "link", target: "shared" },
    outside: { kind: "link", target: "../elsewhere" },
    locked: { kind: "directory", unreadable: true },
  };

  it("finds files at the root and in directories", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("CLAUDE.md")).resolves.toEqual({
      status: "found",
      throughLinkedDirectory: false,
    });
    await expect(lookup(".claude/settings.json")).resolves.toEqual({
      status: "found",
      throughLinkedDirectory: false,
    });
  });

  it("requires names to match exactly, including case", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("claude.md")).resolves.toEqual({ status: "missing" });
    await expect(lookup(".Claude/settings.json")).resolves.toEqual({ status: "missing" });
  });

  it("reports a path through a linked directory", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("alias/rules.md")).resolves.toEqual({
      status: "found",
      throughLinkedDirectory: true,
    });
  });

  it("finds a final entry of any kind, leaving reads to the RepoFs", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("alias")).resolves.toEqual({
      status: "found",
      throughLinkedDirectory: false,
    });
    await expect(lookup("outside")).resolves.toEqual({
      status: "found",
      throughLinkedDirectory: false,
    });
  });

  it("reports paths below a file as missing", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("CLAUDE.md/x")).resolves.toEqual({ status: "missing" });
    await expect(lookup("missing/x")).resolves.toEqual({ status: "missing" });
  });

  it("reports paths below outside links and unreadable directories as unreadable", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("outside/x.md")).resolves.toEqual({ status: "unreadable" });
    await expect(lookup("locked/x.md")).resolves.toEqual({ status: "unreadable" });
  });

  it("lists each directory at most once", async () => {
    const { fs, listed } = countingFs(tree);
    const lookup = createPathLookup(fs);

    await lookup("CLAUDE.md");
    await lookup(".claude/settings.json");
    await lookup(".claude/missing.json");

    expect(listed).toEqual(["", ".claude"]);
  });
});
