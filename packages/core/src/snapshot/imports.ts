import { codePlaceholder, parseMarkdown } from "../detect/markdown.js";
import { createPathLookup, type PathLookup } from "../fs/exact-path.js";
import type { FileContent, RepoFs } from "../fs/repo-fs.js";
import type { ImportedDocument } from "../types.js";

/** Reads instruction files and follows their `@path` imports, reading each path at most once. */
export interface ImportReader {
  /** Reads a file whose path matches the repository exactly, including case. */
  read(path: string): Promise<FileContent>;
  /**
   * The documents imported by a file, directly or indirectly, in depth-first import order. A file
   * already reached, by any path, is skipped with its imports.
   */
  importsOf(path: string, text: string): Promise<readonly ImportedDocument[]>;
}

// `@path` at the start of a line or after whitespace; a space in a path is written as `\ `.
// A path ends at whitespace or at inline code, which prose marks with the code placeholder.
const importPattern = new RegExp(`(?<=^|\\s)@((?:\\\\ |[^\\s${codePlaceholder}])+)`, "g");
const trailingPunctuation = /[.,;:!?)]+$/;
const windowsAbsolutePath = /^[A-Za-z]:[\\/]/;

/** Extracts raw import paths from text outside code and HTML comments. */
export function extractImportPaths(text: string): string[] {
  const paths: string[] = [];
  for (const line of parseMarkdown(text).prose) {
    for (const match of line.matchAll(importPattern)) {
      const path = (match[1] ?? "").replace(trailingPunctuation, "").replaceAll("\\ ", " ");
      if (path !== "") {
        paths.push(path);
      }
    }
  }
  return paths;
}

/**
 * Resolves an import relative to the importing file. Returns undefined for absolute paths, `~`
 * paths, and paths that leave the root or name the root itself.
 */
export function resolveImportPath(fromFile: string, importPath: string): string | undefined {
  if (
    importPath.startsWith("/") ||
    importPath.startsWith("~") ||
    windowsAbsolutePath.test(importPath)
  ) {
    return undefined;
  }
  const segments = fromFile.split("/").slice(0, -1);
  for (const segment of importPath.split("/")) {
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
  return segments.length === 0 ? undefined : segments.join("/");
}

/** Where a path leads: the real path of an existing file, or the content result when it cannot. */
type Located = { readonly realPath: string } | { readonly content: FileContent };

export function createImportReader(
  fs: RepoFs,
  lookup: PathLookup = createPathLookup(fs),
): ImportReader {
  // Keyed by real path, so aliases through linked directories share one read.
  const reads = new Map<string, Promise<FileContent>>();

  const locate = async (path: string): Promise<Located> => {
    const found = await lookup(path);
    if (found !== "found") {
      return { content: { status: found } };
    }
    const realPath = await fs.realPath(path);
    // Without a real path (a broken, outside, or cyclic link), the RepoFs reports why.
    return realPath === undefined ? { content: await fs.readText(path) } : { realPath };
  };

  const readReal = (realPath: string): Promise<FileContent> => {
    let content = reads.get(realPath);
    if (content === undefined) {
      content = fs.readText(realPath);
      reads.set(realPath, content);
    }
    return content;
  };

  const read = async (path: string): Promise<FileContent> => {
    const located = await locate(path);
    return "realPath" in located ? readReal(located.realPath) : located.content;
  };

  const importsOf = async (path: string, text: string): Promise<readonly ImportedDocument[]> => {
    const visited = new Set([path]);
    // Files already reached, by real path. A link to an ancestor gives one file ever longer
    // paths; skipping files already reached, before reading them, ends such cycles and reads
    // each file once, because the root holds finitely many files.
    const reached = new Set([(await fs.realPath(path)) ?? path]);
    const documents: ImportedDocument[] = [];

    const visit = async (from: string, content: string): Promise<void> => {
      for (const importPath of extractImportPaths(content)) {
        const target = resolveImportPath(from, importPath);
        if (target === undefined || visited.has(target)) {
          continue;
        }
        visited.add(target);
        // Missing, unreadable, outside, and directory targets are skipped without failing.
        const located = await locate(target);
        if (!("realPath" in located) || reached.has(located.realPath)) {
          continue;
        }
        reached.add(located.realPath);
        const file = await readReal(located.realPath);
        if (file.status === "ok") {
          documents.push({ path: target, text: file.text });
          await visit(target, file.text);
        }
      }
    };

    await visit(path, text);
    return documents;
  };

  return { read, importsOf };
}
