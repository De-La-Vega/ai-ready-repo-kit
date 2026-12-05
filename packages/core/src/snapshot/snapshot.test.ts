import { describe, expect, it } from "vitest";

import { createMemoryFs } from "../fs/memory-fs.js";
import { joinPath, type RepoFs } from "../fs/repo-fs.js";
import { collectSnapshot } from "./snapshot.js";

describe("collectSnapshot", () => {
  it("collects an empty repository", async () => {
    await expect(collectSnapshot(createMemoryFs({}))).resolves.toEqual({
      files: [],
      instructions: [],
      instructionProblems: [],
      packageJson: { status: "missing" },
      makefile: { status: "missing" },
      settings: { status: "missing" },
      mcp: { status: "missing" },
      skills: [],
      subagents: [],
    });
  });

  it("collects a fully configured repository", async () => {
    const fs = createMemoryFs({
      "CLAUDE.md": "# Project\n@docs/rules.md",
      ".claude/CLAUDE.md": "# Local",
      "AGENTS.md": "# Agents\n@docs/rules.md",
      "docs/rules.md": "## Code rules\nUse ESM.",
      "package.json": '{"scripts": {"build": "tsc"}}',
      Makefile: "test:\n\tnpm test\n",
      ".claude/settings.json": '{"hooks": {}}',
      ".mcp.json": '{"mcpServers": {}}',
      ".claude/skills/review/SKILL.md": "Review",
      ".claude/agents/reviewer.md": "Reviewer",
      "src/index.test.ts": "",
      "node_modules/pkg/index.test.js": "",
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.files).toEqual([
      ".claude/CLAUDE.md",
      ".claude/agents/reviewer.md",
      ".claude/settings.json",
      ".claude/skills/review/SKILL.md",
      ".mcp.json",
      "AGENTS.md",
      "CLAUDE.md",
      "Makefile",
      "docs/rules.md",
      "package.json",
      "src/index.test.ts",
    ]);
    expect(snapshot.instructions).toEqual([
      {
        path: "CLAUDE.md",
        text: "# Project\n@docs/rules.md",
        imports: [{ path: "docs/rules.md", text: "## Code rules\nUse ESM." }],
      },
      { path: ".claude/CLAUDE.md", text: "# Local", imports: [] },
      { path: "AGENTS.md", text: "# Agents\n@docs/rules.md", imports: [] },
    ]);
    expect(snapshot.instructionProblems).toEqual([]);
    expect(snapshot.packageJson).toEqual({
      status: "ok",
      text: '{"scripts": {"build": "tsc"}}',
    });
    expect(snapshot.makefile).toEqual({ status: "ok", text: "test:\n\tnpm test\n" });
    expect(snapshot.settings).toEqual({ status: "ok", text: '{"hooks": {}}' });
    expect(snapshot.mcp).toEqual({ status: "ok", text: '{"mcpServers": {}}' });
    expect(snapshot.skills).toEqual([".claude/skills/review/SKILL.md"]);
    expect(snapshot.subagents).toEqual([".claude/agents/reviewer.md"]);
  });
});

describe("collectSnapshot instructions", () => {
  it("treats files with only whitespace or HTML comments as absent", async () => {
    const fs = createMemoryFs({
      "CLAUDE.md": "  \n\n",
      ".claude/CLAUDE.md": "<!-- generated -->\n",
      "AGENTS.md": "",
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions).toEqual([]);
    expect(snapshot.instructionProblems).toEqual([]);
  });

  it("counts a CLAUDE.md that contains only imports", async () => {
    const fs = createMemoryFs({ "CLAUDE.md": "@AGENTS.md\n", "AGENTS.md": "# Agents" });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions).toEqual([
      {
        path: "CLAUDE.md",
        text: "@AGENTS.md\n",
        imports: [{ path: "AGENTS.md", text: "# Agents" }],
      },
      { path: "AGENTS.md", text: "# Agents", imports: [] },
    ]);
  });

  it("follows imports from .claude/CLAUDE.md relative to its directory", async () => {
    const fs = createMemoryFs({
      ".claude/CLAUDE.md": "@rules.md\n@../docs/overview.md",
      ".claude/rules.md": "Rules",
      "docs/overview.md": "Overview",
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions[0]?.imports).toEqual([
      { path: ".claude/rules.md", text: "Rules" },
      { path: "docs/overview.md", text: "Overview" },
    ]);
  });

  it("does not follow imports from AGENTS.md", async () => {
    const fs = createMemoryFs({ "AGENTS.md": "@docs/rules.md", "docs/rules.md": "Rules" });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions).toEqual([
      { path: "AGENTS.md", text: "@docs/rules.md", imports: [] },
    ]);
  });

  it("reports unreadable and outside instruction files as problems", async () => {
    const fs = createMemoryFs({
      "CLAUDE.md": { kind: "unreadable" },
      ".claude/CLAUDE.md": { kind: "link", target: "../outside.md" },
      "AGENTS.md": "# Agents",
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructionProblems).toEqual(["CLAUDE.md", ".claude/CLAUDE.md"]);
    expect(snapshot.instructions.map((file) => file.path)).toEqual(["AGENTS.md"]);
  });

  it("follows imports through linked directories inside the root", async () => {
    const fs = createMemoryFs({
      "config/CLAUDE.md": "# Local\n@rules.md",
      "config/rules.md": "Rules",
      "CLAUDE.md": "# Project\n@alias/guide.md",
      "shared/guide.md": "Guide",
      ".claude": { kind: "link", target: "config" },
      alias: { kind: "link", target: "shared" },
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions.map((file) => [file.path, file.imports])).toEqual([
      ["CLAUDE.md", [{ path: "alias/guide.md", text: "Guide" }]],
      [".claude/CLAUDE.md", [{ path: ".claude/rules.md", text: "Rules" }]],
    ]);
  });

  it("ends cycles through a link to the root without repeating documents", async () => {
    const fs = createMemoryFs({
      "CLAUDE.md": "# Project\n@self/CLAUDE.md\n@docs/a.md\n@self/docs/a.md",
      "docs/a.md": "A\n@../self/self/docs/a.md\n@../self/docs/b.md",
      "docs/b.md": "B\n@../self/self/self/CLAUDE.md",
      self: { kind: "link", target: "" },
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions[0]?.imports).toEqual([
      { path: "docs/a.md", text: "A\n@../self/self/docs/a.md\n@../self/docs/b.md" },
      { path: "self/docs/b.md", text: "B\n@../self/self/self/CLAUDE.md" },
    ]);
  });

  it("follows imports of linked files inside the root", async () => {
    const fs = createMemoryFs({
      "CLAUDE.md": "@rules.md",
      "rules.md": { kind: "link", target: "docs/rules.md" },
      "docs/rules.md": "Rules",
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions[0]?.imports).toEqual([{ path: "rules.md", text: "Rules" }]);
  });

  it("reads .claude/CLAUDE.md when .claude is a linked directory inside the root", async () => {
    const fs = createMemoryFs({
      "config/CLAUDE.md": "# Local",
      ".claude": { kind: "link", target: "config" },
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions).toEqual([
      { path: ".claude/CLAUDE.md", text: "# Local", imports: [] },
    ]);
  });

  it("does not report .claude/CLAUDE.md when .claude is a broken link or a file link", async () => {
    const broken = createMemoryFs({ ".claude": { kind: "link", target: "nowhere" } });
    const toFile = createMemoryFs({ "a.md": "A", ".claude": { kind: "link", target: "a.md" } });

    await expect(collectSnapshot(broken)).resolves.toMatchObject({ instructionProblems: [] });
    await expect(collectSnapshot(toFile)).resolves.toMatchObject({ instructionProblems: [] });
  });

  it("reads CLAUDE.md through a link to AGENTS.md", async () => {
    const fs = createMemoryFs({
      "AGENTS.md": "# Agents",
      "CLAUDE.md": { kind: "link", target: "AGENTS.md" },
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.instructions.map((file) => [file.path, file.text])).toEqual([
      ["CLAUDE.md", "# Agents"],
      ["AGENTS.md", "# Agents"],
    ]);
  });

  it("reads each instruction file once, even when another file imports it", async () => {
    const memory = createMemoryFs({
      "CLAUDE.md": "@AGENTS.md",
      ".claude/CLAUDE.md": "@../AGENTS.md\n@../CLAUDE.md",
      "AGENTS.md": "# Agents",
    });
    const reads: string[] = [];
    const fs: RepoFs = {
      readDir: (path) => memory.readDir(path),
      readText: (path) => {
        reads.push(path);
        return memory.readText(path);
      },
      realPath: (path) => memory.realPath(path),
    };

    await collectSnapshot(fs);

    const instructionReads = reads.filter(
      (path) => path.endsWith("CLAUDE.md") || path === "AGENTS.md",
    );
    expect(instructionReads.toSorted()).toEqual([".claude/CLAUDE.md", "AGENTS.md", "CLAUDE.md"]);
  });
});

describe("collectSnapshot on a case-insensitive file system", () => {
  // Paths match names regardless of case, as on default macOS volumes; listings keep real names.
  const caseInsensitive = (memory: RepoFs): RepoFs => {
    const realPath = async (path: string): Promise<string> => {
      let real = "";
      for (const name of path.split("/").filter((segment) => segment !== "")) {
        const listing = await memory.readDir(real);
        const match =
          listing.status === "ok"
            ? listing.entries.find((entry) => entry.name.toLowerCase() === name.toLowerCase())
            : undefined;
        real = joinPath(real, match?.name ?? name);
      }
      return real;
    };
    return {
      readDir: async (path) => memory.readDir(await realPath(path)),
      readText: async (path) => memory.readText(await realPath(path)),
      realPath: async (path) => memory.realPath(await realPath(path)),
    };
  };

  it("ignores files whose names differ in case from the expected names", async () => {
    const fs = caseInsensitive(
      createMemoryFs({
        "claude.md": "# Project",
        "package.json": "{}",
        makefile: "build:",
        ".claude/settings.json": "{}",
      }),
    );

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.files).toEqual([
      ".claude/settings.json",
      "claude.md",
      "makefile",
      "package.json",
    ]);
    expect(snapshot.instructions).toEqual([]);
    expect(snapshot.makefile).toEqual({ status: "missing" });
    expect(snapshot.packageJson).toEqual({ status: "ok", text: "{}" });
    expect(snapshot.settings).toEqual({ status: "ok", text: "{}" });
  });

  it("skips imports whose case differs from the file on disk", async () => {
    const fs = caseInsensitive(
      createMemoryFs({ "CLAUDE.md": "@docs/rules.md", "docs/rules.md": "R" }),
    );
    const wrongCase = caseInsensitive(
      createMemoryFs({ "CLAUDE.md": "@Docs/Rules.md", "docs/rules.md": "R" }),
    );

    await expect(collectSnapshot(fs)).resolves.toMatchObject({
      instructions: [{ path: "CLAUDE.md", imports: [{ path: "docs/rules.md" }] }],
    });
    await expect(collectSnapshot(wrongCase)).resolves.toMatchObject({
      instructions: [{ path: "CLAUDE.md", imports: [] }],
    });
  });
});

describe("collectSnapshot fixed directories on a case-insensitive file system", () => {
  // Paths match names regardless of case; listings keep real names.
  const caseInsensitive = (memory: RepoFs): RepoFs => {
    const realPath = async (path: string): Promise<string> => {
      let real = "";
      for (const name of path.split("/").filter((segment) => segment !== "")) {
        const listing = await memory.readDir(real);
        const match =
          listing.status === "ok"
            ? listing.entries.find((entry) => entry.name.toLowerCase() === name.toLowerCase())
            : undefined;
        real = joinPath(real, match?.name ?? name);
      }
      return real;
    };
    return {
      readDir: async (path) => memory.readDir(await realPath(path)),
      readText: async (path) => memory.readText(await realPath(path)),
      realPath: async (path) => memory.realPath(await realPath(path)),
    };
  };

  it("ignores skills and subagents in directories whose names differ in case", async () => {
    const fs = caseInsensitive(
      createMemoryFs({
        ".CLAUDE/skills/review/SKILL.md": "Review",
        ".CLAUDE/Agents/reviewer.md": "Reviewer",
      }),
    );

    await expect(collectSnapshot(fs)).resolves.toMatchObject({ skills: [], subagents: [] });
  });

  it("ignores subagents when only the agents directory differs in case", async () => {
    const fs = caseInsensitive(
      createMemoryFs({
        ".claude/skills/review/SKILL.md": "Review",
        ".claude/Agents/reviewer.md": "Reviewer",
      }),
    );

    await expect(collectSnapshot(fs)).resolves.toMatchObject({
      skills: [".claude/skills/review/SKILL.md"],
      subagents: [],
    });
  });
});

describe("collectSnapshot configuration files", () => {
  it("keeps unreadable configuration files as unreadable", async () => {
    const fs = createMemoryFs({
      "package.json": { kind: "unreadable" },
      Makefile: { kind: "unreadable" },
      ".claude/settings.json": { kind: "link", target: "../settings.json" },
      ".mcp.json": { kind: "directory" },
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.packageJson).toEqual({ status: "unreadable" });
    expect(snapshot.makefile).toEqual({ status: "unreadable" });
    expect(snapshot.settings).toEqual({ status: "unreadable" });
    expect(snapshot.mcp).toEqual({ status: "unreadable" });
  });

  it("keeps configuration text as it is, without parsing", async () => {
    const fs = createMemoryFs({ ".mcp.json": "{ not json" });

    await expect(collectSnapshot(fs)).resolves.toMatchObject({
      mcp: { status: "ok", text: "{ not json" },
    });
  });

  it("reads only the root Makefile", async () => {
    const fs = createMemoryFs({ "sub/Makefile": "build:" });

    await expect(collectSnapshot(fs)).resolves.toMatchObject({ makefile: { status: "missing" } });
  });
});

describe("collectSnapshot skills", () => {
  it("lists skill directories with a SKILL.md file, sorted", async () => {
    const fs = createMemoryFs({
      ".claude/skills/zeta/SKILL.md": "Z",
      ".claude/skills/alpha/SKILL.md": "A",
      ".claude/skills/empty": { kind: "directory" },
      ".claude/skills/notes/README.md": "No skill file",
      ".claude/skills/SKILL.md": "Not in a skill directory",
      ".claude/skills/nested/deeper/SKILL.md": "Too deep",
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.skills).toEqual([
      ".claude/skills/alpha/SKILL.md",
      ".claude/skills/zeta/SKILL.md",
    ]);
  });

  it("counts linked skill directories and files inside the root", async () => {
    const fs = createMemoryFs({
      "shared/review/SKILL.md": "Review",
      "shared/plan.md": "Plan",
      ".claude/skills/review": { kind: "link", target: "shared/review" },
      ".claude/skills/plan/SKILL.md": { kind: "link", target: "shared/plan.md" },
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.skills).toEqual([
      ".claude/skills/plan/SKILL.md",
      ".claude/skills/review/SKILL.md",
    ]);
  });

  it("does not count skills linked outside the root or unreadable", async () => {
    const fs = createMemoryFs({
      ".claude/skills/outside": { kind: "link", target: "../skills/outside" },
      ".claude/skills/broken/SKILL.md": { kind: "link", target: "missing.md" },
      ".claude/skills/locked": { kind: "directory", unreadable: true },
    });

    await expect(collectSnapshot(fs)).resolves.toMatchObject({ skills: [] });
  });

  it("finds no skills when the skills path is a file", async () => {
    const fs = createMemoryFs({ ".claude/skills": "not a directory" });

    await expect(collectSnapshot(fs)).resolves.toMatchObject({ skills: [] });
  });
});

describe("collectSnapshot subagents", () => {
  it("lists Markdown files directly in .claude/agents, sorted", async () => {
    const fs = createMemoryFs({
      ".claude/agents/writer.md": "W",
      ".claude/agents/reviewer.md": "R",
      ".claude/agents/notes.txt": "Not Markdown",
      ".claude/agents/nested/deep.md": "Too deep",
      ".claude/agents/folder.md": { kind: "directory" },
      ".claude/agents/linked.md": { kind: "link", target: "shared/agent.md" },
      ".claude/agents/outside.md": { kind: "link", target: "../agent.md" },
      "shared/agent.md": "Shared",
    });

    const snapshot = await collectSnapshot(fs);

    expect(snapshot.subagents).toEqual([
      ".claude/agents/linked.md",
      ".claude/agents/reviewer.md",
      ".claude/agents/writer.md",
    ]);
  });

  it("finds no subagents when the directory is missing or unreadable", async () => {
    const fs = createMemoryFs({ ".claude/agents": { kind: "directory", unreadable: true } });

    await expect(collectSnapshot(fs)).resolves.toMatchObject({ subagents: [] });
  });
});
