import { describe, expectTypeOf, it } from "vitest";

import type { FileContent } from "./fs/repo-fs.js";
import type { CheckStatus, Report, RepoSnapshot, Rule, RuleOutcome } from "./types.js";

// These checks run in `pnpm lint` (tsc --noEmit); at test time they only assert that the file loads.
describe("core types", () => {
  it("fixes the report schema version at 1", () => {
    expectTypeOf<Report["schemaVersion"]>().toEqualTypeOf<1>();
  });

  it("limits check status to pass, partial, and fail", () => {
    expectTypeOf<CheckStatus>().toEqualTypeOf<"pass" | "partial" | "fail">();
  });

  it("makes a rule check a synchronous function of the snapshot", () => {
    expectTypeOf<Rule["check"]>().parameters.toEqualTypeOf<[RepoSnapshot]>();
    expectTypeOf<Rule["check"]>().returns.toEqualTypeOf<RuleOutcome>();
  });

  it("keeps configuration files as file content", () => {
    expectTypeOf<RepoSnapshot["settings"]>().toEqualTypeOf<FileContent>();
    expectTypeOf<RepoSnapshot["mcp"]>().toEqualTypeOf<FileContent>();
  });
});
