import { joinPath, type DirResult, type RepoFs } from "./repo-fs.js";

export type PathLookupResult =
  | { readonly status: "found"; readonly throughLinkedDirectory: boolean }
  | { readonly status: "missing" | "unreadable" };

/**
 * Checks that every segment of a normalized root-relative path exists with exactly this name in
 * its parent's listing. This keeps results the same on case-insensitive file systems, where
 * reading "CLAUDE.md" would otherwise find "claude.md".
 */
export type PathLookup = (path: string) => Promise<PathLookupResult>;

/** Creates a lookup that lists each directory at most once. */
export function createPathLookup(fs: RepoFs): PathLookup {
  const listings = new Map<string, Promise<DirResult>>();

  const list = (directory: string): Promise<DirResult> => {
    let listing = listings.get(directory);
    if (listing === undefined) {
      listing = fs.readDir(directory);
      listings.set(directory, listing);
    }
    return listing;
  };

  return async (path) => {
    const segments = path.split("/");
    let directory = "";
    let throughLinkedDirectory = false;
    for (const [index, name] of segments.entries()) {
      const listing = await list(directory);
      if (listing.status !== "ok") {
        return { status: listing.status };
      }
      const entry = listing.entries.find((candidate) => candidate.name === name);
      if (entry === undefined) {
        return { status: "missing" };
      }
      if (index < segments.length - 1) {
        if (entry.kind !== "directory") {
          // A broken or outside link cannot be entered; a file has no children.
          return { status: entry.isLink ? "unreadable" : "missing" };
        }
        throughLinkedDirectory ||= entry.isLink;
      }
      directory = joinPath(directory, name);
    }
    return { status: "found", throughLinkedDirectory };
  };
}
