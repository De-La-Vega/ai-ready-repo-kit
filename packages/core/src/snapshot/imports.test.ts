import { describe, expect, it } from "vitest";

import { createMemoryFs, type MemoryNode } from "../fs/memory-fs.js";
import type { RepoFs } from "../fs/repo-fs.js";
import { createImportReader, extractImportPaths, resolveImportPath } from "./imports.js";

describe("extractImportPaths", () => {
  it("finds imports at the start of a line and after whitespace", () => {
    expect(extractImportPaths("@a.md\nSee @b.md and\t@c.md")).toEqual(["a.md", "b.md", "c.md"]);
  });

  it("ignores @ inside words, such as email addresses", () => {
    expect(extractImportPaths("mail me@example.com or (@x.md)")).toEqual([]);
  });

  it("unescapes spaces in paths", () => {
    expect(extractImportPaths("@docs/my\\ notes.md here")).toEqual(["docs/my notes.md"]);
  });

  it.each(["@a.md.", "@a.md,", "@a.md;", "@a.md:", "@a.md!", "@a.md?", "@a.md)", "@a.md)."])(
    "ignores trailing punctuation in %s",
    (text) => {
      expect(extractImportPaths(`(see ${text}`)).toEqual(["a.md"]);
    },
  );

  it("ignores imports in inline code, fenced code, and HTML comments", () => {
    const text = ["`@inline.md`", "```", "@fenced.md", "```", "<!-- @comment.md -->"].join("\n");

    expect(extractImportPaths(text)).toEqual([]);
  });

  it("ignores @ right after inline code and ends a path at inline code", () => {
    expect(extractImportPaths("`x`@docs/a.md and @b.md`x`")).toEqual(["b.md"]);
  });

  it("does not follow ordinary Markdown links", () => {
    expect(extractImportPaths("[guide](docs/guide.md)")).toEqual([]);
  });

  it("ignores a lone @ and one that is only punctuation", () => {
    expect(extractImportPaths("@ and @.")).toEqual([]);
  });
});

describe("resolveImportPath", () => {
  it("resolves relative to the importing file", () => {
    expect(resolveImportPath(".claude/CLAUDE.md", "rules.md")).toBe(".claude/rules.md");
    expect(resolveImportPath(".claude/CLAUDE.md", "../AGENTS.md")).toBe("AGENTS.md");
    expect(resolveImportPath("CLAUDE.md", "./docs//guide.md")).toBe("docs/guide.md");
  });

  it.each(["/etc/passwd", "~/.claude/notes.md", "~", "C:\\notes.md", "c:/notes.md"])(
    "skips the absolute or home path %s",
    (path) => {
      expect(resolveImportPath("CLAUDE.md", path)).toBeUndefined();
    },
  );

  it("skips paths that leave the root or name the root", () => {
    expect(resolveImportPath("CLAUDE.md", "../outside.md")).toBeUndefined();
    expect(resolveImportPath(".claude/CLAUDE.md", "../../outside.md")).toBeUndefined();
    expect(resolveImportPath("docs/a.md", "..")).toBeUndefined();
  });
});

const countingFs = (tree: Record<string, MemoryNode>) => {
  const fs = createMemoryFs(tree);
  const reads: string[] = [];
  const counted: RepoFs = {
    readDir: (path) => fs.readDir(path),
    readText: (path) => {
      reads.push(path);
      return fs.readText(path);
    },
    realPath: (path) => fs.realPath(path),
  };
  return { fs: counted, reads };
};

describe("createImportReader", () => {
  it("follows nested imports depth first, relative to each file", async () => {
    const fs = createMemoryFs({
      "docs/a.md": "@b.md\n@../c.md",
      "docs/b.md": "@deep/d.md",
      "docs/deep/d.md": "D",
      "c.md": "C",
    });

    const imports = await createImportReader(fs).importsOf("CLAUDE.md", "@docs/a.md");

    expect(imports).toEqual([
      { path: "docs/a.md", text: "@b.md\n@../c.md" },
      { path: "docs/b.md", text: "@deep/d.md" },
      { path: "docs/deep/d.md", text: "D" },
      { path: "c.md", text: "C" },
    ]);
  });

  it("stops at cycles and self-imports", async () => {
    const fs = createMemoryFs({ "a.md": "@b.md\n@a.md", "b.md": "@a.md\n@CLAUDE.md" });

    const imports = await createImportReader(fs).importsOf("CLAUDE.md", "@CLAUDE.md\n@a.md");

    expect(imports.map((document) => document.path)).toEqual(["a.md", "b.md"]);
  });

  it("follows files with equal text separately, relative to each file", async () => {
    const fs = createMemoryFs({
      "a.md": "Same\n@c.md",
      "c.md": "C",
      "sub/a.md": "Same\n@c.md",
      "sub/c.md": "Sub C",
    });

    const imports = await createImportReader(fs).importsOf("CLAUDE.md", "@a.md\n@sub/a.md");

    expect(imports.map((document) => document.path)).toEqual([
      "a.md",
      "c.md",
      "sub/a.md",
      "sub/c.md",
    ]);
  });

  it("skips a file already reached through another path, with its imports", async () => {
    const fs = createMemoryFs({
      "docs/a.md": "A\n@b.md",
      "docs/b.md": "B",
      alias: { kind: "link", target: "docs" },
      "CLAUDE.md": "@docs/a.md\n@alias/a.md",
      self: { kind: "link", target: "" },
    });

    const imports = await createImportReader(fs).importsOf(
      "CLAUDE.md",
      "@docs/a.md\n@alias/a.md\n@self/CLAUDE.md\n@self/self/docs/b.md",
    );

    expect(imports.map((document) => document.path)).toEqual(["docs/a.md", "docs/b.md"]);
  });

  it("follows a path with an escaped space", async () => {
    const fs = createMemoryFs({ "my notes.md": "Notes" });

    const imports = await createImportReader(fs).importsOf("CLAUDE.md", "@my\\ notes.md");

    expect(imports).toEqual([{ path: "my notes.md", text: "Notes" }]);
  });

  it("does not follow imports inside code", async () => {
    const fs = createMemoryFs({ "a.md": "A" });

    const imports = await createImportReader(fs).importsOf("CLAUDE.md", "Run `@a.md`.");

    expect(imports).toEqual([]);
  });

  it("follows an import followed by punctuation", async () => {
    const fs = createMemoryFs({ "a.md": "A" });

    const imports = await createImportReader(fs).importsOf("CLAUDE.md", "Read (see @a.md).");

    expect(imports).toEqual([{ path: "a.md", text: "A" }]);
  });

  it("skips missing, directory, unreadable, outside, and absolute targets", async () => {
    const fs = createMemoryFs({
      "docs/guide.md": "Guide",
      "secret.md": { kind: "unreadable" },
      "outside.md": { kind: "link", target: "../secret.md" },
      "ok.md": "OK",
    });
    const text = [
      "@missing.md",
      "@docs",
      "@secret.md",
      "@outside.md",
      "@../escape.md",
      "@/etc/passwd",
      "@~/notes.md",
      "@ok.md",
    ].join("\n");

    const imports = await createImportReader(fs).importsOf("CLAUDE.md", text);

    expect(imports).toEqual([{ path: "ok.md", text: "OK" }]);
  });

  it("reads a file once for all its aliases through linked directories", async () => {
    const { fs, reads } = countingFs({
      "big.md": "Big",
      l1: { kind: "link", target: "" },
      l2: { kind: "link", target: "" },
      l3: { kind: "link", target: "" },
    });

    const imports = await createImportReader(fs).importsOf(
      "CLAUDE.md",
      "@l1/big.md\n@l2/big.md\n@l3/l1/big.md\n@big.md",
    );

    expect(imports).toEqual([{ path: "l1/big.md", text: "Big" }]);
    expect(reads).toEqual(["big.md"]);
  });

  it("reads each file at most once across instruction files", async () => {
    const { fs, reads } = countingFs({ "shared.md": "@CLAUDE.md", "CLAUDE.md": "@shared.md" });
    const reader = createImportReader(fs);

    await reader.read("CLAUDE.md");
    const fromRoot = await reader.importsOf("CLAUDE.md", "@shared.md");
    const fromNested = await reader.importsOf(".claude/CLAUDE.md", "@../shared.md\n@../shared.md");

    expect(fromRoot.map((document) => document.path)).toEqual(["shared.md"]);
    expect(fromNested.map((document) => document.path)).toEqual(["shared.md", "CLAUDE.md"]);
    expect(reads).toEqual(["CLAUDE.md", "shared.md"]);
  });
});
