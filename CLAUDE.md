# CLAUDE.md

## Overview

AI-Ready Repo Kit scans a repository and scores how ready it is for work with AI agents
(CLAUDE.md/AGENTS.md presence, build and test commands, linter, CI, structure, docs).
The output is a report with a score and recommendations, available via CLI and a web dashboard.

Stack: TypeScript (strict), pnpm workspaces, Vitest, commander (CLI), Vite + React (web).

## Commands

```bash
pnpm install                         # install dependencies for all packages
pnpm build                           # build all packages (core → cli, web)
pnpm test                            # run all Vitest tests
pnpm lint                            # ESLint + type check (tsc --noEmit)
pnpm --filter @ai-ready/core test    # test a single package
pnpm --filter @ai-ready/web dev      # dashboard dev server
pnpm vitest run path/to/file.test.ts # run a single test file
```

## Structure

```
packages/core/   scanner: check rules, scoring, report types (no CLI/UI dependencies)
packages/cli/    commander CLI: argument parsing, report output (text/json), exit codes
apps/web/        Vite + React dashboard: visualizes reports produced by core
```

- `core` has no internal monorepo dependencies; `cli` and `web` depend only on `core`.
- All scoring logic lives in `core`. `cli` and `web` handle presentation only.
- Tests sit next to the code: `foo.ts` → `foo.test.ts`.

## Code rules

- TypeScript strict: no `any`, `@ts-ignore`, or non-null `!` without a comment explaining why.
- A package's public API is exported only through its `src/index.ts`.
- Each scanner rule is a separate module with an id, description, weight, and a pure check function.
- Keep scanner functions pure where possible: access the filesystem through an abstraction
  so tests run on in-memory fixtures, not the real disk.
- ESM, named exports only, no default exports.
- Avoid unnecessary dependencies; add new ones to the specific package, not the root. Only shared
  development tools (compiler, linter, test runner) live in the root.
- CLI errors: a clear message to stderr and a non-zero exit code, no stack trace by default.
- All code, comments, docs, and commit messages are in English.

## Definition of done

A task is done only when:

1. `pnpm build`, `pnpm lint`, and `pnpm test` pass with no errors or warnings.
2. New logic is covered by Vitest tests (for scanner rules: a positive and a negative case).
3. Changes to CLI output or the report format are reflected in the README.
4. No commented-out code, debug `console.log`, or TODOs without an issue link.
