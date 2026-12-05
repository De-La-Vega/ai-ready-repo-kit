import { joinPath, type DirResult, type RepoFs } from "./repo-fs.js";

export type PathLookupResult = "found" | "missing" | "unreadable";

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
    for (const [index, name] of segments.entries()) {
      const listing = await list(directory);
      if (listing.status !== "ok") {
        return listing.status;
      }
      const entry = listing.entries.find((candidate) => candidate.name === name);
      if (entry === undefined) {
        return "missing";
      }
      if (index < segments.length - 1 && entry.kind !== "directory") {
        // A broken or outside link cannot be entered; a file has no children.
        return entry.isLink ? "unreadable" : "missing";
      }
      directory = joinPath(directory, name);
    }
    return "found";
  };
}
