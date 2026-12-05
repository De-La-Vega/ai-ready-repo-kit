/**
 * Read-only access to the scanned repository. Paths are root-relative with "/" separators; ""
 * is the root. An implementation never returns content from outside its root.
 */
export interface RepoFs {
  readDir(path: string): Promise<DirResult>;
  readText(path: string): Promise<FileContent>;
  /**
   * The root-relative path of an entry with every link resolved, so two paths to the same entry
   * give the same result. Undefined when the entry is missing, its path cannot be resolved, or it
   * is outside the root.
   */
  realPath(path: string): Promise<string | undefined>;
}

/** A directory entry. For a link, `kind` is the kind of its target; broken and outside links are "other". */
export interface DirEntry {
  readonly name: string;
  readonly kind: "file" | "directory" | "other";
  readonly isLink: boolean;
}

export type DirResult =
  | { readonly status: "ok"; readonly entries: readonly DirEntry[] }
  | { readonly status: "missing" | "unreadable" };

export type FileContent =
  { readonly status: "ok"; readonly text: string } | { readonly status: "missing" | "unreadable" };

/** Joins a root-relative directory path and an entry name. */
export function joinPath(directory: string, name: string): string {
  return directory === "" ? name : `${directory}/${name}`;
}
