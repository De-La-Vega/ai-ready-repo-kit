import { execFileSync } from "node:child_process";
import {
  chmod,
  mkdir,
  mkdtemp,
  realpath,
  rename,
  rm,
  stat,
  symlink,
  writeFile,
  open,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ScanError } from "../errors.js";
import { createNodeFs, stillNames } from "./node-fs.js";
import type { DirResult } from "./repo-fs.js";

// Wraps open, so one test can make closing a file fail; every other call is the real open.
vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, open: vi.fn(actual.open) };
});

const { open: actualOpen } =
  await vi.importActual<typeof import("node:fs/promises")>("node:fs/promises");

// Permission tests need a user that file modes apply to: not root, and not Windows.
const canDenyAccess = process.platform !== "win32" && process.getuid?.() !== 0;

const sortedEntries = (result: DirResult) =>
  result.status === "ok"
    ? [...result.entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    : result;

let base: string;
let root: string;
const lockedPaths: string[] = [];

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "ai-ready-node-fs-"));
  root = join(base, "repo");
  await mkdir(root);
});

afterEach(async () => {
  await Promise.all(lockedPaths.splice(0).map((path) => chmod(path, 0o700)));
  await rm(base, { recursive: true, force: true });
});

const lock = async (path: string): Promise<void> => {
  lockedPaths.push(path);
  await chmod(path, 0o000);
};

const expectScanError = async (path: string, code: ScanError["code"]): Promise<void> => {
  const error: unknown = await createNodeFs(path).catch((reason: unknown) => reason);
  expect(error).toBeInstanceOf(ScanError);
  expect(error).toMatchObject({ code, path });
};

describe("createNodeFs root", () => {
  it("rejects a missing path with PATH_NOT_FOUND", async () => {
    await expectScanError(join(root, "missing"), "PATH_NOT_FOUND");
  });

  it("rejects a path below a file with PATH_NOT_FOUND", async () => {
    await writeFile(join(root, "file.txt"), "x");

    await expectScanError(join(root, "file.txt", "child"), "PATH_NOT_FOUND");
  });

  it("rejects a file with NOT_A_DIRECTORY", async () => {
    await writeFile(join(root, "README.md"), "x");

    await expectScanError(join(root, "README.md"), "NOT_A_DIRECTORY");
  });

  it.runIf(canDenyAccess)("rejects an unreadable directory with PATH_UNREADABLE", async () => {
    const locked = join(root, "locked");
    await mkdir(locked);
    await lock(locked);

    await expectScanError(locked, "PATH_UNREADABLE");
  });

  it("rejects a cyclic link with PATH_UNREADABLE", async () => {
    await symlink("loop-b", join(base, "loop-a"));
    await symlink("loop-a", join(base, "loop-b"));

    await expectScanError(join(base, "loop-a"), "PATH_UNREADABLE");
  });

  it("names the path exactly as entered", async () => {
    const entered = `${root}/./missing dir/`;

    await expect(createNodeFs(entered)).rejects.toThrow(`Path not found: ${entered}`);
  });

  it("accepts a link to a directory as the root", async () => {
    await writeFile(join(root, "CLAUDE.md"), "# Project");
    await symlink(root, join(base, "alias"));

    const fs = await createNodeFs(join(base, "alias"));

    await expect(fs.readText("CLAUDE.md")).resolves.toEqual({ status: "ok", text: "# Project" });
  });
});

describe("createNodeFs reads", () => {
  it("reads files at the root and in directories", async () => {
    await mkdir(join(root, "docs"));
    await writeFile(join(root, "docs", "guide.md"), "Guide");
    const fs = await createNodeFs(root);

    await expect(fs.readText("docs/guide.md")).resolves.toEqual({ status: "ok", text: "Guide" });
    expect(sortedEntries(await fs.readDir(""))).toEqual([
      { name: "docs", kind: "directory", isLink: false },
    ]);
    expect(sortedEntries(await fs.readDir("docs"))).toEqual([
      { name: "guide.md", kind: "file", isLink: false },
    ]);
  });

  it("reports missing files and directories as missing", async () => {
    await writeFile(join(root, "file.txt"), "x");
    const fs = await createNodeFs(root);

    await expect(fs.readText("missing.md")).resolves.toEqual({ status: "missing" });
    await expect(fs.readDir("missing")).resolves.toEqual({ status: "missing" });
    await expect(fs.readDir("file.txt")).resolves.toEqual({ status: "missing" });
  });

  it("returns the content when closing the file fails", async () => {
    await writeFile(join(root, "CLAUDE.md"), "# Project");
    const fs = await createNodeFs(root);
    vi.mocked(open).mockImplementationOnce(async (path, flags) => {
      const handle = await actualOpen(path, flags);
      const closeForReal = handle.close.bind(handle);
      // Close the descriptor for real, then fail as a network file system might.
      Object.defineProperty(handle, "close", {
        value: async () => {
          await closeForReal();
          throw new Error("EIO: i/o error, close");
        },
      });
      return handle;
    });

    await expect(fs.readText("CLAUDE.md")).resolves.toEqual({ status: "ok", text: "# Project" });
    expect(open).toHaveBeenCalled();
  });

  it("reports a directory read as text as unreadable", async () => {
    await mkdir(join(root, "docs"));
    const fs = await createNodeFs(root);

    await expect(fs.readText("docs")).resolves.toEqual({ status: "unreadable" });
  });

  it.runIf(process.platform !== "win32")(
    "reports a named pipe as unreadable without waiting for a writer",
    async () => {
      execFileSync("mkfifo", [join(root, "CLAUDE.md")]);
      const fs = await createNodeFs(root);

      await expect(fs.readText("CLAUDE.md")).resolves.toEqual({ status: "unreadable" });
    },
    2000,
  );

  it("never reads above the root, even when the file exists", async () => {
    await writeFile(join(base, "secret.txt"), "secret");
    const fs = await createNodeFs(root);

    await expect(fs.readText("../secret.txt")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readText(join(base, "secret.txt"))).resolves.toEqual({
      status: "unreadable",
    });
    await expect(fs.readDir("..")).resolves.toEqual({ status: "unreadable" });
  });

  it.runIf(canDenyAccess)("reports unreadable files and directories", async () => {
    await writeFile(join(root, "secret.txt"), "secret");
    await mkdir(join(root, "locked"));
    await lock(join(root, "secret.txt"));
    await lock(join(root, "locked"));
    const fs = await createNodeFs(root);

    await expect(fs.readText("secret.txt")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readDir("locked")).resolves.toEqual({ status: "unreadable" });
  });
});

describe("createNodeFs links", () => {
  beforeEach(async () => {
    await writeFile(join(root, "AGENTS.md"), "# Agents");
    await mkdir(join(root, "shared", "review"), { recursive: true });
    await writeFile(join(root, "shared", "review", "SKILL.md"), "Skill");
    await writeFile(join(base, "secret.txt"), "secret");
    await mkdir(join(base, "outside-dir"));
    await writeFile(join(base, "outside-dir", "SKILL.md"), "Outside");

    await symlink("AGENTS.md", join(root, "CLAUDE.md"));
    await symlink("shared/review", join(root, "review"));
    await symlink("../secret.txt", join(root, "outside"));
    await symlink(join(base, "outside-dir"), join(root, "outside-dir"));
    await symlink("missing.md", join(root, "broken"));
    await symlink("loop-b", join(root, "loop-a"));
    await symlink("loop-a", join(root, "loop-b"));
  });

  it("reports links with the kind of their target", async () => {
    const fs = await createNodeFs(root);

    expect(sortedEntries(await fs.readDir(""))).toEqual([
      { name: "AGENTS.md", kind: "file", isLink: false },
      { name: "CLAUDE.md", kind: "file", isLink: true },
      { name: "broken", kind: "other", isLink: true },
      { name: "loop-a", kind: "other", isLink: true },
      { name: "loop-b", kind: "other", isLink: true },
      { name: "outside", kind: "other", isLink: true },
      { name: "outside-dir", kind: "other", isLink: true },
      { name: "review", kind: "directory", isLink: true },
      { name: "shared", kind: "directory", isLink: false },
    ]);
  });

  it("reads through links inside the root", async () => {
    const fs = await createNodeFs(root);

    await expect(fs.readText("CLAUDE.md")).resolves.toEqual({ status: "ok", text: "# Agents" });
    await expect(fs.readText("review/SKILL.md")).resolves.toEqual({
      status: "ok",
      text: "Skill",
    });
    expect(sortedEntries(await fs.readDir("review"))).toEqual([
      { name: "SKILL.md", kind: "file", isLink: false },
    ]);
  });

  it("resolves real paths through links inside the root", async () => {
    const fs = await createNodeFs(root);

    await expect(fs.realPath("CLAUDE.md")).resolves.toBe("AGENTS.md");
    await expect(fs.realPath("review/SKILL.md")).resolves.toBe("shared/review/SKILL.md");
    await expect(fs.realPath("")).resolves.toBe("");
  });

  it("has no real path for missing, outside, and cyclic entries", async () => {
    const fs = await createNodeFs(root);

    await expect(fs.realPath("missing.md")).resolves.toBeUndefined();
    await expect(fs.realPath("broken")).resolves.toBeUndefined();
    await expect(fs.realPath("outside")).resolves.toBeUndefined();
    await expect(fs.realPath("loop-a")).resolves.toBeUndefined();
    await expect(fs.realPath("../secret.txt")).resolves.toBeUndefined();
  });

  it("treats outside links as unreadable", async () => {
    const fs = await createNodeFs(root);

    await expect(fs.readText("outside")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readDir("outside-dir")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readText("outside-dir/SKILL.md")).resolves.toEqual({ status: "unreadable" });
  });

  it("treats a broken link as missing", async () => {
    const fs = await createNodeFs(root);

    await expect(fs.readText("broken")).resolves.toEqual({ status: "missing" });
  });

  it("treats a cyclic link as unreadable", async () => {
    const fs = await createNodeFs(root);

    await expect(fs.readText("loop-a")).resolves.toEqual({ status: "unreadable" });
    await expect(fs.readDir("loop-b")).resolves.toEqual({ status: "unreadable" });
  });
});

describe("stillNames", () => {
  it("accepts the checked file when nothing changed", async () => {
    const file = join(await realpath(root), "CLAUDE.md");
    await writeFile(file, "# Project");

    await expect(stillNames(file, await stat(file))).resolves.toBe(true);
  });

  it("rejects a file that was replaced after it was opened", async () => {
    const file = join(await realpath(root), "CLAUDE.md");
    await writeFile(file, "# Outside");
    const opened = await stat(file);
    await rename(file, join(base, "moved.md"));
    await writeFile(file, "# Inside");

    await expect(stillNames(file, opened)).resolves.toBe(false);
  });

  it("rejects a checked path that now passes through a link", async () => {
    const real = await realpath(root);
    await mkdir(join(real, "docs"));
    const file = join(real, "docs", "guide.md");
    await writeFile(file, "Guide");
    const opened = await stat(file);
    await rename(join(real, "docs"), join(real, "moved"));
    await symlink("moved", join(real, "docs"));

    await expect(stillNames(file, opened)).resolves.toBe(false);
  });
});
