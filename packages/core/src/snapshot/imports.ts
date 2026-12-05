import { codePlaceholder, parseMarkdown } from "../detect/markdown.js";
import type { FileContent, RepoFs } from "../fs/repo-fs.js";
import type { ImportedDocument } from "../types.js";

/** Reads instruction files and follows their `@path` imports, reading each file at most once. */
export interface ImportReader {
  read(path: string): Promise<FileContent>;
  /** The documents imported by a file, directly or indirectly, in depth-first import order. */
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

export function createImportReader(fs: RepoFs): ImportReader {
  const reads = new Map<string, Promise<FileContent>>();

  const read = (path: string): Promise<FileContent> => {
    let content = reads.get(path);
    if (content === undefined) {
      content = fs.readText(path);
      reads.set(path, content);
    }
    return content;
  };

  const importsOf = async (path: string, text: string): Promise<readonly ImportedDocument[]> => {
    const visited = new Set([path]);
    const documents: ImportedDocument[] = [];

    const visit = async (from: string, content: string): Promise<void> => {
      for (const importPath of extractImportPaths(content)) {
        const target = resolveImportPath(from, importPath);
        if (target === undefined || visited.has(target)) {
          continue;
        }
        visited.add(target);
        // Missing, unreadable, outside, and directory targets are skipped without failing.
        const file = await read(target);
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
