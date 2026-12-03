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
- Unreadable nested content never makes `scan` reject.
