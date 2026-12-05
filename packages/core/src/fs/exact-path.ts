import { joinPath, type DirEntry, type RepoFs } from "./repo-fs.js";

export type PathLookupResult = "found" | "missing" | "unreadable";

/**
 * Checks that every segment of a normalized root-relative path exists with exactly this name in
 * its parent's listing. This keeps results the same on case-insensitive file systems, where
 * reading "CLAUDE.md" would otherwise find "claude.md".
 */
export type PathLookup = (path: string) => Promise<PathLookupResult>;

/** A directory listing indexed by entry name, so each segment is found in constant time. */
type IndexedListing =
  | { readonly status: "ok"; readonly entries: ReadonlyMap<string, DirEntry> }
  | { readonly status: "missing" | "unreadable" };

/**
 * Creates a lookup that lists each directory at most once. Listings are keyed by real path, so
 * aliases through linked directories, such as "self/self/" for a link to the root, share one.
 */
export function createPathLookup(fs: RepoFs): PathLookup {
  const listings = new Map<string, Promise<IndexedListing>>();

  const index = async (directory: string): Promise<IndexedListing> => {
    const listing = await fs.readDir(directory);
    return listing.status === "ok"
      ? { status: "ok", entries: new Map(listing.entries.map((entry) => [entry.name, entry])) }
      : listing;
  };

  const list = async (directory: string): Promise<IndexedListing> => {
    const realPath = await fs.realPath(directory);
    if (realPath === undefined) {
      // Missing, unresolvable, or outside: the RepoFs reports which, without anything to cache.
      return index(directory);
    }
    let listing = listings.get(realPath);
    if (listing === undefined) {
      listing = index(realPath);
      listings.set(realPath, listing);
    }
    return listing;
  };

  return async (path) => {
    const segments = path.split("/");
    let directory = "";
    for (const [position, name] of segments.entries()) {
      const listing = await list(directory);
      if (listing.status !== "ok") {
        return listing.status;
      }
      const entry = listing.entries.get(name);
      if (entry === undefined) {
        return "missing";
      }
      if (position < segments.length - 1 && entry.kind !== "directory") {
        if (!entry.isLink) {
          return "missing";
        }
        // A link that is not a directory: the RepoFs tells a broken link or a link to a file
        // (missing) from an outside or cyclic link (unreadable). Any other answer means the
        // checkout changed during the scan, which is not reported as a missing file.
        const target = await fs.readDir(joinPath(directory, name));
        return target.status === "missing" ? "missing" : "unreadable";
      }
      directory = joinPath(directory, name);
    }
    return "found";
  };
}
