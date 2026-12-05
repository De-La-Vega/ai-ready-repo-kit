import { constants, type Dirent, type Stats } from "node:fs";
import { open, opendir, readdir, realpath, stat, type FileHandle } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";

import { ScanError } from "../errors.js";
import type { DirEntry, DirResult, FileContent, RepoFs } from "./repo-fs.js";

type Located =
  { readonly status: "ok"; readonly path: string } | { readonly status: "missing" | "unreadable" };

// Opening never follows a link in the last segment and never waits on a named pipe.
const openFlags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

/**
 * Creates a RepoFs over a directory on disk. Every read resolves the real path and refuses
 * targets outside the real root. After a file is opened, the checked path must still resolve to
 * itself and name the opened file, which refuses a link left in place by a concurrent change. The
 * checkout must not change during a scan: these are pathname checks, not a binding to a handle
 * (see contracts/core-api.md). Rejects with a ScanError when the root cannot be scanned.
 */
export async function createNodeFs(rootPath: string): Promise<RepoFs> {
  const root = await openRoot(rootPath);

  const locate = async (path: string): Promise<Located> => {
    const lexical = resolve(root, path);
    if (!isInside(root, lexical)) {
      return { status: "unreadable" };
    }
    let real: string;
    try {
      real = await realpath(lexical);
    } catch (error) {
      return { status: isNotFound(error) ? "missing" : "unreadable" };
    }
    return isInside(root, real) ? { status: "ok", path: real } : { status: "unreadable" };
  };

  const entryOf = async (directory: string, dirent: Dirent): Promise<DirEntry> => {
    if (!dirent.isSymbolicLink()) {
      return { name: dirent.name, kind: kindOfDirent(dirent), isLink: false };
    }
    let kind: DirEntry["kind"] = "other";
    try {
      const target = await realpath(join(directory, dirent.name));
      if (isInside(root, target)) {
        const info = await stat(target);
        kind = info.isFile() ? "file" : info.isDirectory() ? "directory" : "other";
      }
    } catch {
      // A broken or cyclic link keeps the kind "other".
    }
    return { name: dirent.name, kind, isLink: true };
  };

  return {
    async readDir(path: string): Promise<DirResult> {
      const located = await locate(path);
      if (located.status !== "ok") {
        return located;
      }
      let dirents: Dirent[];
      try {
        dirents = await readdir(located.path, { withFileTypes: true });
      } catch (error) {
        return { status: isNotFound(error) ? "missing" : "unreadable" };
      }
      const entries = await Promise.all(dirents.map((dirent) => entryOf(located.path, dirent)));
      return { status: "ok", entries };
    },

    async readText(path: string): Promise<FileContent> {
      const located = await locate(path);
      if (located.status !== "ok") {
        return located;
      }
      let handle: FileHandle | undefined;
      try {
        handle = await open(located.path, openFlags);
        const opened = await handle.stat();
        // Only regular files are read, and only if no link was left in place after the check.
        if (!opened.isFile() || !(await stillNames(located.path, opened))) {
          return { status: "unreadable" };
        }
        return { status: "ok", text: await handle.readFile("utf8") };
      } catch (error) {
        return { status: isNotFound(error) ? "missing" : "unreadable" };
      } finally {
        // The content is already read or refused; a failing close must not reject the scan.
        await handle?.close().catch(() => undefined);
      }
    },

    async realPath(path: string): Promise<string | undefined> {
      const located = await locate(path);
      return located.status === "ok"
        ? relative(root, located.path).split(sep).join("/")
        : undefined;
    },
  };
}

/** Resolves the real root path, or rejects with a ScanError naming the path as entered. */
async function openRoot(rootPath: string): Promise<string> {
  let root: string;
  try {
    root = await realpath(rootPath);
  } catch (error) {
    throw new ScanError(isNotFound(error) ? "PATH_NOT_FOUND" : "PATH_UNREADABLE", rootPath, {
      cause: error,
    });
  }
  try {
    if (!(await stat(root)).isDirectory()) {
      throw new ScanError("NOT_A_DIRECTORY", rootPath);
    }
    await (await opendir(root)).close();
  } catch (error) {
    if (error instanceof ScanError) {
      throw error;
    }
    throw new ScanError("PATH_UNREADABLE", rootPath, { cause: error });
  }
  return root;
}

/** True when a checked real path still resolves to itself and names the opened file. */
export async function stillNames(realPath: string, opened: Stats): Promise<boolean> {
  const [again, current] = await Promise.all([realpath(realPath), stat(realPath)]);
  return again === realPath && current.dev === opened.dev && current.ino === opened.ino;
}

function isInside(root: string, path: string): boolean {
  const relation = relative(root, path);
  return (
    relation === "" ||
    (!isAbsolute(relation) && relation !== ".." && !relation.startsWith(`..${sep}`))
  );
}

function isNotFound(error: unknown): boolean {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  return code === "ENOENT" || code === "ENOTDIR";
}

function kindOfDirent(dirent: Dirent): DirEntry["kind"] {
  if (dirent.isFile()) {
    return "file";
  }
  return dirent.isDirectory() ? "directory" : "other";
}
