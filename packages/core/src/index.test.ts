import { describe, expect, it } from "vitest";

import { ScanError as ScanErrorFromModule } from "./errors.js";
import { createNodeFs as createNodeFsFromModule } from "./fs/node-fs.js";
import { createNodeFs, ScanError } from "./index.js";

describe("public API", () => {
  it("exports ScanError from the package entry point", () => {
    expect(ScanError).toBe(ScanErrorFromModule);
  });

  it("exports a ScanError that callers can match with instanceof", () => {
    const error: unknown = new ScanErrorFromModule("PATH_UNREADABLE", "repo");

    expect(error).toBeInstanceOf(ScanError);
  });

  it("exports createNodeFs from the package entry point", () => {
    expect(createNodeFs).toBe(createNodeFsFromModule);
  });
});
