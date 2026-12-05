import {
  joinPath,
  type DirEntry,
  type DirResult,
  type FileContent,
  type RepoFs,
} from "./repo-fs.js";

/**
 * A node of an in-memory repository, keyed by its root-relative path. A string is a readable
 * file. Parent directories are created implicitly. A link target is root-relative; a target that
 * leaves the root (such as "../secret") is an outside link, and a missing target is a broken link.
 */
export type MemoryNode =
  | string
  | { readonly kind: "directory"; readonly unreadable?: true }
  | { readonly kind: "unreadable" }
  | { readonly kind: "link"; readonly target: string }
  | { readonly kind: "other" };

type Resolved =
  | { readonly status: "ok"; readonly path: string; readonly node: MemoryNode }
  | { readonly status: "missing" | "outside" | "loop" | "unreadable" };

/** Counts links followed while resolving one path, across nested link targets. */
interface LinkBudget {
  hops: number;
}

const implicitDirectory: MemoryNode = { kind: "directory" };

// Matches the usual operating system limit on links followed while resolving one path, so a
// path through a link to an ancestor (such as "self/self/.../a.md") fails like it does on disk.
const maxLinkHops = 40;

/** Creates a RepoFs over in-memory nodes, with the same link rules as the disk adapter. */
export function createMemoryFs(tree: Readonly<Record<string, MemoryNode>>): RepoFs {
  const nodes = new Map<string, MemoryNode>();
  const children = new Map<string, Set<string>>([["", new Set()]]);

  for (const [key, node] of Object.entries(tree)) {
    const segments = normalize(key);
    if (segments === undefined || segments.length === 0) {
      throw new Error(`Invalid memory path: ${key}`);
    }
    let parent = "";
    for (const segment of segments) {
      children.get(parent)?.add(segment);
      parent = joinPath(parent, segment);
      if (!children.has(parent)) {
        children.set(parent, new Set());
      }
    }
    nodes.set(segments.join("/"), node);
  }

  for (const [path, node] of nodes) {
    if (!isDirectory(node) && (children.get(path)?.size ?? 0) > 0) {
      throw new Error(`Memory path is both a file and a directory: ${path}`);
    }
  }

  const nodeAt = (path: string): MemoryNode | undefined =>
    nodes.get(path) ?? (children.has(path) ? implicitDirectory : undefined);

  const resolve = (path: string, budget: LinkBudget): Resolved => {
    const segments = normalize(path);
    if (segments === undefined) {
      return { status: "outside" };
    }
    let current = "";
    let node = nodeAt(current);
    for (const [index, segment] of segments.entries()) {
      const candidate = joinPath(current, segment);
      node = nodeAt(candidate);
      if (node === undefined) {
        return { status: "missing" };
      }
      if (typeof node !== "string" && node.kind === "link") {
        budget.hops += 1;
        if (budget.hops > maxLinkHops) {
          return { status: "loop" };
        }
        const target = resolve(node.target, budget);
        if (target.status !== "ok") {
          return target;
        }
        current = target.path;
        node = target.node;
      } else {
        current = candidate;
      }
      if (index < segments.length - 1) {
        if (!isDirectory(node)) {
          return { status: "missing" };
        }
        // Nothing below an unreadable directory can be reached, as with a directory without access.
        if (isUnreadableDirectory(node)) {
          return { status: "unreadable" };
        }
      }
    }
    return node === undefined ? { status: "missing" } : { status: "ok", path: current, node };
  };

  const entryKind = (path: string): DirEntry["kind"] => {
    const resolved = resolve(path, { hops: 0 });
    return resolved.status === "ok" ? kindOf(resolved.node) : "other";
  };

  return {
    readDir(path: string): Promise<DirResult> {
      const resolved = resolve(path, { hops: 0 });
      if (resolved.status === "missing") {
        return Promise.resolve({ status: "missing" });
      }
      if (resolved.status !== "ok") {
        return Promise.resolve({ status: "unreadable" });
      }
      const { node } = resolved;
      if (!isDirectory(node)) {
        return Promise.resolve({ status: "missing" });
      }
      if (isUnreadableDirectory(node)) {
        return Promise.resolve({ status: "unreadable" });
      }
      const entries = [...(children.get(resolved.path) ?? [])].map((name): DirEntry => {
        const childPath = joinPath(resolved.path, name);
        const child = nodeAt(childPath);
        const isLink = typeof child !== "string" && child?.kind === "link";
        return { name, kind: entryKind(childPath), isLink };
      });
      return Promise.resolve({ status: "ok", entries });
    },

    readText(path: string): Promise<FileContent> {
      const resolved = resolve(path, { hops: 0 });
      if (resolved.status === "missing") {
        return Promise.resolve({ status: "missing" });
      }
      if (resolved.status === "ok" && typeof resolved.node === "string") {
        return Promise.resolve({ status: "ok", text: resolved.node });
      }
      return Promise.resolve({ status: "unreadable" });
    },

    realPath(path: string): Promise<string | undefined> {
      const resolved = resolve(path, { hops: 0 });
      return Promise.resolve(resolved.status === "ok" ? resolved.path : undefined);
    },
  };
}

/** Splits a root-relative path into segments, or returns undefined when it leaves the root. */
function normalize(path: string): string[] | undefined {
  const segments: string[] = [];
  for (const segment of path.split("/")) {
    if (segment === "" || segment === ".") {
      continue;
    }
    if (segment === "..") {
      if (segments.pop() === undefined) {
        return undefined;
      }
      continue;
    }
    segments.push(segment);
  }
  return segments;
}

function isDirectory(node: MemoryNode): boolean {
  return typeof node !== "string" && node.kind === "directory";
}

function isUnreadableDirectory(node: MemoryNode): boolean {
  return typeof node !== "string" && node.kind === "directory" && node.unreadable === true;
}

function kindOf(node: MemoryNode): DirEntry["kind"] {
  if (typeof node === "string" || node.kind === "unreadable") {
    return "file";
  }
  return node.kind === "directory" ? "directory" : "other";
}
