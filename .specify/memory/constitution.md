# AI-Ready Repo Kit Constitution

## Core Principles

### I. Strict TypeScript

- Every package MUST compile with TypeScript `strict` enabled; no package may relax it.
- `any`, `@ts-ignore`, and non-null `!` MUST NOT be used without a comment explaining why.

Rationale: scoring and report types are shared by the CLI and the dashboard, so type errors must
surface at compile time rather than in a user's report.

### II. Every Function Tested

- Every function MUST be exercised by at least one Vitest test that asserts its behavior, either
  directly or through the public API that calls it.
- Every scanner rule MUST have at least one positive and one negative test case.
- Scanner tests MUST run on in-memory fixtures, not the real disk. Only tests of the disk adapter and
  tests that start the CLI process MAY use the real disk, and any files they write MUST be in temporary
  directories.
- A change that adds or alters a function MUST include the corresponding tests.

Rationale: a score is only useful if each rule behind it is proven to behave as described.

### III. Minimal Dependencies

- A runtime dependency MUST NOT be added when the platform or a small amount of local code
  meets the need.
- Each new dependency MUST be justified in the pull request description, including the
  alternative considered.
- Dependencies MUST be added to the package that uses them, not to the workspace root. Only
  development tools shared by the whole workspace (such as the compiler, linter, and test runner) MAY
  be in the root. Runtime dependencies MUST NOT be in the root.

Rationale: fewer dependencies mean faster installs, a smaller supply-chain surface, and less upkeep.

### IV. Offline CLI

- Once installed, every CLI command MUST work without network access.
- `core` and `cli` MUST NOT make network requests at runtime, including telemetry, update checks,
  and remote rule or configuration downloads.

Rationale: users scan private repositories and run in restricted CI; results must not depend on
connectivity, and repository data must stay on the machine.

### V. Stable, Machine-Readable CLI Output

- Every command that produces a report MUST support `--json`.
- With `--json`, stdout MUST contain exactly one valid JSON document and nothing else; diagnostics
  MUST go to stderr.
- Identical input, options, and tool version MUST produce identical output. Ordering MUST be
  deterministic, and output MUST NOT include timestamps, durations, or random values.
- JSON field names, types, and meanings, rule ids, and exit codes are public API. Removing,
  renaming, or redefining any of them is a breaking change and MUST bump the MAJOR version.
- Failures MUST produce a clear stderr message and a non-zero exit code, with no stack trace by
  default.

Rationale: scripts, CI jobs, and AI agents consume this output and must be able to rely on it.

## Architecture Constraints

- `packages/core` MUST contain all scoring logic and MUST NOT depend on other monorepo packages.
- `packages/cli` and `apps/web` MUST depend only on `core` within the monorepo and MUST handle
  presentation only.
- Each scanner rule MUST be a separate module with an id, description, weight, and pure check
  function. Filesystem access MUST go through an abstraction.
- Code MUST use ESM and named exports. A package's public API MUST be exported only through its
  `src/index.ts`.
- Code, comments, documentation, and commit messages MUST be in English.

## Development Workflow and Quality Gates

- `pnpm build`, `pnpm lint`, and `pnpm test` MUST pass without errors or warnings before a change
  is considered done.
- Changes to CLI output or the report format MUST include a README update and tests covering the
  affected text and JSON output.
- Changes MUST NOT contain commented-out code, debug `console.log` calls, or TODOs without an
  issue link.
- Commits MUST follow Conventional Commits.

## Governance

- **Authority**: This constitution takes precedence over other project practices. `CLAUDE.md`
  provides runtime development guidance and MUST stay consistent with it.
- **Amendments**: Amendments MUST be proposed as a change to this file that states the rationale,
  includes a migration plan when existing code is affected, and is approved by the maintainer.
- **Versioning**: This document uses semantic versioning. MAJOR covers incompatible principle
  removals or redefinitions, MINOR covers new or materially expanded guidance, and PATCH covers
  non-semantic clarifications.
- **Compliance**: Every implementation plan and code review MUST check compliance with these
  principles. A deviation MUST be documented with its justification and the simpler alternative
  rejected, and MUST be approved by the maintainer before merge.

**Version**: 1.1.0 | **Ratified**: 2026-12-03 | **Last Amended**: 2026-12-03
