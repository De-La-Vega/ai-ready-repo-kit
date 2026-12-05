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
- `createNodeFs` binds each file read to the checked file: it opens the checked real path without
  following a link in the last segment, and after opening requires that path to still resolve to
  itself and to name the opened file. A directory listing returns only names and kinds; if another
  process changes links in the checkout during a scan, a listing may describe a directory swapped in
  during the read. Callers that scan untrusted checkouts must not let other processes modify them
  while a scan runs.
- Unreadable nested content never makes `scan` reject.
