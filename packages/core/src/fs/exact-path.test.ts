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
    realPath: (path) => fs.realPath(path),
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

    await expect(lookup("CLAUDE.md")).resolves.toEqual("found");
    await expect(lookup(".claude/settings.json")).resolves.toEqual("found");
  });

  it("requires names to match exactly, including case", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("claude.md")).resolves.toEqual("missing");
    await expect(lookup(".Claude/settings.json")).resolves.toEqual("missing");
  });

  it("finds a path through a linked directory inside the root", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("alias/rules.md")).resolves.toEqual("found");
  });

  it("finds a final entry of any kind, leaving reads to the RepoFs", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("alias")).resolves.toEqual("found");
    await expect(lookup("outside")).resolves.toEqual("found");
  });

  it("reports paths below a file as missing", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("CLAUDE.md/x")).resolves.toEqual("missing");
    await expect(lookup("missing/x")).resolves.toEqual("missing");
  });

  it("reports paths below broken links and links to files as missing", async () => {
    const lookup = createPathLookup(
      createMemoryFs({
        "a.md": "A",
        broken: { kind: "link", target: "nowhere" },
        file: { kind: "link", target: "a.md" },
      }),
    );

    await expect(lookup("broken/CLAUDE.md")).resolves.toEqual("missing");
    await expect(lookup("file/CLAUDE.md")).resolves.toEqual("missing");
  });

  it("reports paths below cyclic links as unreadable", async () => {
    const lookup = createPathLookup(
      createMemoryFs({
        "loop-a": { kind: "link", target: "loop-b" },
        "loop-b": { kind: "link", target: "loop-a" },
      }),
    );

    await expect(lookup("loop-a/CLAUDE.md")).resolves.toEqual("unreadable");
  });

  it("reports paths below outside links and unreadable directories as unreadable", async () => {
    const lookup = createPathLookup(createMemoryFs(tree));

    await expect(lookup("outside/x.md")).resolves.toEqual("unreadable");
    await expect(lookup("locked/x.md")).resolves.toEqual("unreadable");
  });

  it("lists each directory at most once", async () => {
    const { fs, listed } = countingFs(tree);
    const lookup = createPathLookup(fs);

    await lookup("CLAUDE.md");
    await lookup(".claude/settings.json");
    await lookup(".claude/missing.json");

    expect(listed).toEqual(["", ".claude"]);
  });

  it("finds names in a wide directory without scanning every entry", async () => {
    const width = 20_000;
    const tree = Object.fromEntries(
      Array.from({ length: width }, (_, index) => [`file-${String(index)}.md`, ""]),
    );
    const lookup = createPathLookup(createMemoryFs(tree));

    const results = await Promise.all(
      Array.from({ length: width }, (_, index) => lookup(`missing-${String(index)}.md`)),
    );

    expect(results.every((result) => result === "missing")).toBe(true);
    await expect(lookup(`file-${String(width - 1)}.md`)).resolves.toBe("found");
  });

  it("lists a directory once for all its aliases through linked directories", async () => {
    const { fs, listed } = countingFs({ "a.md": "A", self: { kind: "link", target: "" } });
    const lookup = createPathLookup(fs);

    await expect(lookup("self/self/self/a.md")).resolves.toBe("found");
    await expect(lookup("self/self/missing.md")).resolves.toBe("missing");

    expect(listed).toEqual([""]);
  });
});
