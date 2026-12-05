import { describe, expect, it } from "vitest";

import { createMemoryFs } from "../fs/memory-fs.js";
import type { DirEntry, RepoFs } from "../fs/repo-fs.js";
import { ignoredDirectories, walk } from "./walk.js";

describe("walk", () => {
  it("lists files at every depth, sorted by code units", async () => {
    const fs = createMemoryFs({
      "src/z.ts": "",
      "README.md": "",
      "src/a/b.ts": "",
      Makefile: "",
      "a.txt": "",
      "a/b.txt": "",
    });

    await expect(walk(fs)).resolves.toEqual([
      "Makefile",
      "README.md",
      "a.txt",
      "a/b.txt",
      "src/a/b.ts",
      "src/z.ts",
    ]);
  });

  it("returns the same order whatever order the directory lists entries in", async () => {
    const entries: DirEntry[] = [
      { name: "b.md", kind: "file", isLink: false },
      { name: "a.md", kind: "file", isLink: false },
    ];
    const reversed: RepoFs = {
      readDir: (path) =>
        Promise.resolve(path === "" ? { status: "ok", entries } : { status: "missing" }),
      readText: () => Promise.resolve({ status: "missing" }),
      realPath: () => Promise.resolve(undefined),
    };

    await expect(walk(reversed)).resolves.toEqual(["a.md", "b.md"]);
  });

  it.each([...ignoredDirectories])("skips the ignored directory %s at any depth", async (name) => {
    const fs = createMemoryFs({
      [`${name}/top.test.ts`]: "",
      [`packages/core/${name}/nested.test.ts`]: "",
      "packages/core/index.ts": "",
    });

    await expect(walk(fs)).resolves.toEqual(["packages/core/index.ts"]);
  });

  it("lists a file whose name matches an ignored directory", async () => {
    const fs = createMemoryFs({ build: "", "dist.md": "" });

    await expect(walk(fs)).resolves.toEqual(["build", "dist.md"]);
  });

  it("does not ignore a directory whose name only differs in case", async () => {
    const fs = createMemoryFs({ "Build/a.ts": "" });

    await expect(walk(fs)).resolves.toEqual(["Build/a.ts"]);
  });

  it("does not enter linked directories", async () => {
    const fs = createMemoryFs({
      "src/index.ts": "",
      alias: { kind: "link", target: "src" },
      self: { kind: "link", target: "" },
    });

    await expect(walk(fs)).resolves.toEqual(["src/index.ts"]);
  });

  it("lists links to files inside the root but not broken or outside links", async () => {
    const fs = createMemoryFs({
      "AGENTS.md": "",
      "CLAUDE.md": { kind: "link", target: "AGENTS.md" },
      broken: { kind: "link", target: "missing.md" },
      outside: { kind: "link", target: "../secret.md" },
    });

    await expect(walk(fs)).resolves.toEqual(["AGENTS.md", "CLAUDE.md"]);
  });

  it("skips unreadable directories and lists unreadable files", async () => {
    const fs = createMemoryFs({
      locked: { kind: "directory", unreadable: true },
      "secret.txt": { kind: "unreadable" },
      "src/index.ts": "",
    });

    await expect(walk(fs)).resolves.toEqual(["secret.txt", "src/index.ts"]);
  });

  it("skips entries that are neither files nor directories", async () => {
    const fs = createMemoryFs({ socket: { kind: "other" }, "a.md": "" });

    await expect(walk(fs)).resolves.toEqual(["a.md"]);
  });

  it("walks a directory with more subdirectories than the runtime's argument limit", async () => {
    const width = 200_000;
    const tree = Object.fromEntries(
      Array.from({ length: width }, (_, index) => [`d${String(index)}/f`, ""]),
    );

    const files = await walk(createMemoryFs(tree));

    expect(files).toHaveLength(width);
  }, 30_000);

  it("returns no files for an empty or unreadable root", async () => {
    const unreadable: RepoFs = {
      readDir: () => Promise.resolve({ status: "unreadable" }),
      readText: () => Promise.resolve({ status: "unreadable" }),
      realPath: () => Promise.resolve(undefined),
    };

    await expect(walk(createMemoryFs({}))).resolves.toEqual([]);
    await expect(walk(unreadable)).resolves.toEqual([]);
  });
});
