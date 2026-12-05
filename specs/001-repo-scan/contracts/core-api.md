# Contract: `@ai-ready/core`

Everything public is exported from `src/index.ts`.

```ts
export function scan(fs: RepoFs, options: ScanOptions): Promise<Report>;
export function createNodeFs(rootPath: string): Promise<RepoFs>; // rejects with ScanError
export const rules: readonly Rule[];
export class ScanError extends Error { readonly code: ScanErrorCode }

export interface ScanOptions {
  readonly path: string; // as entered by the user
  readonly toolVersion: string;
}

export interface RepoFs {
  /** Paths are root-relative with "/" separators; "" is the root. */
  readDir(path: string): Promise<DirResult>;
  readText(path: string): Promise<FileContent>;
  /** Root-relative path with links resolved; undefined if missing, unresolvable, or outside. */
  realPath(path: string): Promise<string | undefined>;
}

export interface DirEntry {
  readonly name: string;
  readonly kind: "file" | "directory" | "other"; // kind of the link target
  readonly isLink: boolean;
}

export type DirResult =
  | { readonly status: "ok"; readonly entries: readonly DirEntry[] }
  | { readonly status: "missing" | "unreadable" };

export type FileContent =
  | { readonly status: "ok"; readonly text: string }
  | { readonly status: "missing" | "unreadable" };
```

Also exported as types: `Report`, `CheckResult`, `CheckStatus`, `Recommendation`, `Rule`,
`RuleOutcome`, `RepoSnapshot`, and `ScanErrorCode`. Their fields are in
[data-model.md](../data-model.md).

- `scan` never writes, starts processes, or uses the network.
- A `RepoFs` never returns content from outside its root. Broken and outside links have kind `other`.
- `createNodeFs` checks containment by real path before every read. A file is opened without
  following a link in the last segment, and after opening the checked path must still resolve to
  itself and name the opened file. This refuses a link left in place by a change during the scan.
  It is not a full binding: Node cannot resolve a path relative to a held directory handle, so a
  process that swaps links back and forth with precise timing can still pass these pathname checks,
  for file reads and for directory listings. Callers that scan untrusted checkouts must not let
  other processes modify them while a scan runs.
- Unreadable nested content never makes `scan` reject.
