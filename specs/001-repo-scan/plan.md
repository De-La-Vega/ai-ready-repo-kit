# Implementation Plan: Repository AI-Readiness Scan

**Branch**: `001-repo-scan` (feature identifier; work is on `main`) | **Date**: 2026-12-03 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-repo-scan/spec.md`

## Summary

Build `ai-ready scan <path>`, which runs 12 checks and reports a 0–100 score with recommendations as
text or JSON. `packages/core` reads the repository once into a snapshot, runs one pure rule module
per check, and builds the report. `packages/cli` parses arguments, renders the report, and sets exit
codes. `apps/web` is not touched.

## Technical Context

**Language/Version**: TypeScript 6.0 (strict, ESM); Node.js `^22.13.0 || ^24.0.0 || >=26.0.0`

**Primary Dependencies**: Runtime: commander 15 (`cli` only); `core` has none. Development: Vitest 5,
ESLint 10, typescript-eslint 8, `@types/node` 22

**Storage**: N/A; the scan only reads files

**Testing**: Vitest; in-memory fixtures for the scanner, temporary directories for the disk adapter

**Target Platform**: macOS, Linux, and Windows terminals and CI

**Project Type**: pnpm workspaces monorepo with a library and a CLI

**Performance Goals**: 10,000 files, excluding ignored directories, in under 5 seconds

**Constraints**: Offline, read-only, deterministic, no execution of scanned code, no reads outside the
scanned directory, no configuration values in output

**Scale/Scope**: 12 rules, one command, two output formats

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Before research | After design |
|-----------|-----------------|--------------|
| I. Strict TypeScript | PASS | PASS: one strict base config; parsed JSON is handled as `unknown` |
| II. Every Function Tested | PASS | PASS: scanner tests run in memory; only disk adapter and CLI process tests use the real disk, as Principle II allows |
| III. Minimal Dependencies | PASS | PASS: only shared development tools are in the root, as Principle III allows; commander is the only runtime dependency |
| IV. Offline CLI | PASS | PASS: no network or process APIs are used |
| V. Stable, Machine-Readable Output | PASS | PASS: versioned schema, fixed order, JSON errors |
| Architecture Constraints | PASS | PASS: pure rules over a snapshot; `cli` depends only on `core` |

Checked against constitution 1.1.0. There are no deviations.

## Project Structure

### Documentation (this feature)

```text
specs/001-repo-scan/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── cli.md              # Arguments, streams, exit codes, text output
│   ├── core-api.md         # Public API of @ai-ready/core
│   ├── detection.md        # Terms, command patterns, test and CI files
│   └── report.schema.json  # JSON output, including errors
└── tasks.md                # Created by /speckit-tasks
```

### Source Code (repository root)

```text
package.json                 # Private root: scripts and shared development tools
pnpm-workspace.yaml          # packages/*
tsconfig.base.json           # Strict compiler options
tsconfig.json                # Type check of all sources and tests, no output
eslint.config.js
vitest.config.ts             # Projects: packages/*
packages/
├── core/
│   ├── package.json         # @ai-ready/core
│   ├── tsconfig.build.json
│   ├── vitest.config.ts
│   └── src/
│       ├── index.ts         # Only public entry point
│       ├── types.ts
│       ├── scan.ts          # Snapshot → rules → report
│       ├── scoring.ts       # Score, statuses, recommendation order
│       ├── errors.ts        # ScanError
│       ├── fs/
│       │   ├── repo-fs.ts   # Filesystem interface
│       │   ├── node-fs.ts   # Disk adapter with root containment
│       │   └── memory-fs.ts # Test fixture adapter, not exported
│       ├── snapshot/
│       │   ├── snapshot.ts  # Collects everything the rules need
│       │   ├── walk.ts      # Sorted walk with ignored directories
│       │   └── imports.ts   # @path imports
│       ├── detect/
│       │   ├── markdown.ts  # Headings, sections, code
│       │   ├── topics.ts    # English and Russian terms
│       │   ├── commands.ts  # Scripts, Makefile targets, documented commands
│       │   ├── json.ts      # Safe parsing without content in errors
│       │   └── test-files.ts
│       └── rules/
│           ├── index.ts     # Ordered list of the 12 rules
│           ├── agent-instructions.ts
│           ├── instruction-completeness.ts
│           ├── build-command.ts
│           ├── test-command.ts
│           ├── lint-command.ts
│           ├── tests.ts
│           ├── ci.ts
│           ├── claude-settings.ts
│           ├── claude-hooks.ts
│           ├── mcp.ts
│           ├── skills.ts
│           └── subagents.ts
└── cli/
    ├── package.json         # @ai-ready/cli, bin: ai-ready
    ├── tsconfig.build.json
    ├── vitest.config.ts
    └── src/
        ├── index.ts         # Public API: run
        ├── bin.ts           # Process wiring only
        ├── run.ts           # commander setup, error and exit code mapping
        ├── render-text.ts
        └── render-json.ts
```

Each source file has an adjacent `*.test.ts`, except type-only files and index re-exports. `bin.ts` is
covered by a test that starts the CLI process.

**Structure Decision**: Two packages, `core` and `cli`, as described in `CLAUDE.md`. The workspace
covers only `packages/*` until work on `apps/web` starts.

## Complexity Tracking

No violations.
