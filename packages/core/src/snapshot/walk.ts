import { joinPath, type RepoFs } from "../fs/repo-fs.js";

/** Directory names skipped at any depth: version control data, dependencies, and build output. */
export const ignoredDirectories: ReadonlySet<string> = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "bower_components",
  "vendor",
  ".venv",
  "venv",
  "__pycache__",
  ".tox",
  ".nox",
  "dist",
  "build",
  "out",
  "target",
  "coverage",
  ".next",
  ".nuxt",
  ".turbo",
  ".cache",
  ".gradle",
  "Pods",
]);

/**
 * Lists every file under the root as a root-relative path, sorted by UTF-16 code units. Ignored,
 * linked, and unreadable directories are not entered. Links to files inside the root are listed.
 */
export async function walk(fs: RepoFs): Promise<readonly string[]> {
  const files = await walkDirectory(fs, "");
  return files.sort(compareCodeUnits);
}

async function walkDirectory(fs: RepoFs, directory: string): Promise<string[]> {
  const result = await fs.readDir(directory);
  if (result.status !== "ok") {
    return [];
  }
  const files: string[] = [];
  const subdirectories: string[] = [];
  for (const entry of result.entries) {
    const path = joinPath(directory, entry.name);
    if (entry.kind === "file") {
      files.push(path);
    } else if (entry.kind === "directory" && !entry.isLink && !ignoredDirectories.has(entry.name)) {
      subdirectories.push(path);
    }
  }
  const nested = await Promise.all(subdirectories.map((path) => walkDirectory(fs, path)));
  // Appending in a loop avoids one function argument per subdirectory, which a very wide
  // directory could push past the runtime's argument limit.
  for (const childFiles of nested) {
    for (const file of childFiles) {
      files.push(file);
    }
  }
  return files;
}

/** Orders strings by UTF-16 code units, independent of locale. */
export function compareCodeUnits(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}
