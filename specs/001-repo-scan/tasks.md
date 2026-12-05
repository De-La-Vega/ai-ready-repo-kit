---
description: "Task list for the repository AI-readiness scan"
---

# Tasks: Repository AI-Readiness Scan

**Input**: Design documents from `/specs/001-repo-scan/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/, quickstart.md

**Tests**: Required by constitution Principle II. A task that creates `foo.ts` also creates the
adjacent `foo.test.ts` and is complete only when those tests pass. Write the tests first.

**Organization**: Tasks are grouped by user story so each story can be delivered and tested as an
increment.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel with neighboring [P] tasks (different files, no incomplete dependencies)
- **[Story]**: User story from spec.md

## Path Conventions

- Scanner and scoring: `packages/core/src/`
- Command line: `packages/cli/src/`
- `apps/web` is not touched

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the workspace and its tooling. Requires a Node.js version from research.md,
section 1.

- [ ] T001 Create the private root `package.json` (ESM, `engines`, `packageManager`, shared development tools at the versions in research.md section 1, scripts `build`: `pnpm -r build`, `lint`: `eslint . && tsc --noEmit`, `test`: `pnpm build && vitest run`) and `pnpm-workspace.yaml` with `packages/*`
- [ ] T002 [P] Create strict compiler options in `tsconfig.base.json` and the root type check in `tsconfig.json`, resolving `@ai-ready/core` to `packages/core/src/index.ts`
- [ ] T003 [P] Create `packages/core/package.json` (private `@ai-ready/core`, no runtime dependencies, `exports` for `dist/index.js` only, `build` and `test` scripts), `packages/core/tsconfig.build.json` (excludes tests and `memory-fs.ts`), and `packages/core/vitest.config.ts`
- [ ] T004 [P] Create `packages/cli/package.json` (private `@ai-ready/cli`, version `0.1.0`, `bin` `ai-ready` → `dist/bin.js`, dependencies `commander` and `@ai-ready/core` as `workspace:*`, `build` script, and a `test` script that builds `core` and `cli` before `vitest run`), `packages/cli/tsconfig.build.json`, and `packages/cli/vitest.config.ts` resolving `@ai-ready/core` to its source
- [ ] T005 [P] Create `eslint.config.js` with typescript-eslint type-aware rules, no default exports (except tool configuration files), no `console`, and no imports of network or process-starting Node.js modules in `packages/*/src` (tests may start the CLI process)
- [ ] T006 [P] Create the root `vitest.config.ts` with projects `packages/*`
- [ ] T007 Confirm that `node --version` is in the supported range (the machine had 23.9.0 at planning; use Node.js 24), run `pnpm install` without warnings, and keep the generated `pnpm-lock.yaml`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Safe repository access and the snapshot used by every rule

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T008 [P] Define `RepoFs`, `DirEntry`, `DirResult`, and `FileContent` from contracts/core-api.md in `packages/core/src/fs/repo-fs.ts`
- [x] T009 [P] Implement `ScanError` and `ScanErrorCode` in `packages/core/src/errors.ts`, following data-model.md `ScanError.code` and data-model.md `ScanError.message`
- [x] T010 [P] Implement safe JSON object parsing in `packages/core/src/detect/json.ts`; errors never include file content (research.md section 7), and a leading byte order mark is accepted
- [x] T011 [P] Implement ATX headings, sections, fenced code, inline code, and HTML comment handling in `packages/core/src/detect/markdown.ts` per contracts/detection.md
- [x] T012 Define `RepoSnapshot`, `Rule`, `RuleOutcome` (`points` and `summary`), `CheckResult`, `CheckStatus`, `Report` (without `recommendations` until US2), and `ScanOptions` in `packages/core/src/types.ts`, following data-model.md `Rule.check`, `CheckResult.status`, `Report.schemaVersion`, `Report.toolVersion`, and `Report.path` (depends on T008)
- [x] T013 [P] Implement the in-memory `RepoFs`, including links and unreadable entries, in `packages/core/src/fs/memory-fs.ts` (depends on T008)
- [ ] T014 [P] Implement `createNodeFs` in `packages/core/src/fs/node-fs.ts` with root containment, and test on temporary directories: inside, outside, broken, and cyclic links, plus every data-model.md `ScanError.code` (depends on T008, T009)
- [ ] T015 [P] Implement the sorted walk in `packages/core/src/snapshot/walk.ts`: skip ignored directories from contracts/detection.md, linked directories, and unreadable directories (depends on T013)
- [ ] T016 [P] Implement `@path` imports in `packages/core/src/snapshot/imports.ts` per FR-020 and research.md section 4, testing nesting, cycles, escaped spaces, code, trailing punctuation, and skipped targets (depends on T011, T013)
- [ ] T017 Implement the snapshot collector in `packages/core/src/snapshot/snapshot.ts`, following data-model.md `RepoSnapshot.files`, data-model.md `RepoSnapshot.instructions`, data-model.md `RepoSnapshot.instructionProblems`, data-model.md `RepoSnapshot.packageJson`, data-model.md `RepoSnapshot.settings`, data-model.md `RepoSnapshot.mcp`, data-model.md `RepoSnapshot.makefile`, data-model.md `RepoSnapshot.skills`, and data-model.md `RepoSnapshot.subagents` (depends on T012, T015, T016)

**Checkpoint**: A directory on disk or in memory can be turned into a snapshot

---

## Phase 3: User Story 1 - See how ready a repository is (Priority: P1) 🎯 MVP

**Goal**: `ai-ready scan <path>` prints the score and the result of all 12 checks.

**Independent Test**: A fully configured repository scores 100, an empty directory scores 0 with exit
code 0, and a missing path exits with code 1.

### Tests for User Story 1

> Write these tests first and confirm that they fail.

- [ ] T018 [P] [US1] Write in-memory scan tests in `packages/core/src/scan.test.ts` for acceptance scenarios 1–5 of User Story 1, the Edge Cases in spec.md that concern repository content, and the 80-point maximum without checks 8–12
- [ ] T019 [P] [US1] Write command tests in `packages/cli/src/run.test.ts` for text output, acceptance scenario 6 of User Story 1, incorrect usage, `--help`, `--version`, exit codes, error messages per FR-017, and absence of stack traces per contracts/cli.md

### Implementation for User Story 1

- [ ] T020 [P] [US1] Implement English and Russian topic matching in `packages/core/src/detect/topics.ts`; test every term in contracts/detection.md, `ё`, hyphens, whole-word matching, and empty sections
- [ ] T021 [P] [US1] Implement command detection from `package.json`, the root `Makefile`, and instruction files in `packages/core/src/detect/commands.ts`; test every pattern in contracts/detection.md, the placeholder test script, commands that must not match, and that detection results never contain script or command text (FR-018)
- [ ] T022 [P] [US1] Implement test file matching in `packages/core/src/detect/test-files.ts`; test a positive case for every pattern in contracts/detection.md and negative cases
- [ ] T023 [P] [US1] Implement score, status, and `CheckResult` creation in `packages/core/src/scoring.ts`, following data-model.md `Report.score`, data-model.md `CheckResult.id`, data-model.md `CheckResult.title`, data-model.md `CheckResult.status`, data-model.md `CheckResult.points`, data-model.md `CheckResult.maxPoints`, data-model.md `CheckResult.summary`, and data-model.md `RuleOutcome.points`

Each rule below follows data-model.md `Rule.id`, data-model.md `Rule.title`, data-model.md
`Rule.description`, data-model.md `Rule.weight`, data-model.md `Rule.check`, data-model.md
`RuleOutcome.points`, and data-model.md `CheckResult.summary`, and has at least one positive and one
negative test.

- [ ] T024 [P] [US1] Implement rule `agent-instructions` in `packages/core/src/rules/agent-instructions.ts`, including the reason when a file is unreadable
- [ ] T025 [P] [US1] Implement rule `instruction-completeness` in `packages/core/src/rules/instruction-completeness.ts`, naming missing topics (depends on T020)
- [ ] T026 [P] [US1] Implement rule `build-command` in `packages/core/src/rules/build-command.ts` (depends on T021)
- [ ] T027 [P] [US1] Implement rule `test-command` in `packages/core/src/rules/test-command.ts` (depends on T021)
- [ ] T028 [P] [US1] Implement rule `lint-command` in `packages/core/src/rules/lint-command.ts` (depends on T021)
- [ ] T029 [P] [US1] Implement rule `tests` in `packages/core/src/rules/tests.ts` (depends on T022)
- [ ] T030 [P] [US1] Implement rule `ci` for all six systems in `packages/core/src/rules/ci.ts`
- [ ] T031 [P] [US1] Implement rule `claude-settings` in `packages/core/src/rules/claude-settings.ts`, testing that values in `.claude/settings.json` never reach the summary
- [ ] T032 [P] [US1] Implement rule `claude-hooks` in `packages/core/src/rules/claude-hooks.ts`, testing that values in `.claude/settings.json` never reach the summary
- [ ] T033 [P] [US1] Implement rule `mcp` in `packages/core/src/rules/mcp.ts`, testing that tokens in `.mcp.json` never reach the summary
- [ ] T034 [P] [US1] Implement rule `skills` in `packages/core/src/rules/skills.ts`
- [ ] T035 [P] [US1] Implement rule `subagents` in `packages/core/src/rules/subagents.ts`
- [ ] T036 [US1] Export the ordered rules from `packages/core/src/rules/index.ts`, with `packages/core/src/rules/index.test.ts` checking order, data-model.md `Rule.id`, data-model.md `Rule.title`, data-model.md `Rule.description`, and data-model.md `Rule.weight` (depends on T024–T035)
- [ ] T037 [US1] Implement `scan` in `packages/core/src/scan.ts`, following data-model.md `Report.schemaVersion`, data-model.md `Report.toolVersion`, data-model.md `Report.path`, data-model.md `Report.score`, and data-model.md `Report.checks`, and make T018 pass (depends on T017, T023, T036)
- [ ] T038 [US1] Export the available public API from contracts/core-api.md in `packages/core/src/index.ts` (depends on T014, T037)
- [ ] T039 [US1] Implement the score and Checks sections from contracts/cli.md in `packages/cli/src/render-text.ts`, escaping control characters (depends on T038)
- [ ] T040 [US1] Implement `run(argv, io)` with commander in `packages/cli/src/run.ts`, mapping usage errors to 2 and scan or unexpected errors to 1, export it from `packages/cli/src/index.ts`, and make T019 pass (depends on T039)
- [ ] T041 [US1] Implement process wiring in `packages/cli/src/bin.ts` with a shebang and `process.exitCode`, and start the built CLI in `packages/cli/src/bin.test.ts`; the test fails with a message to run `pnpm build` when `dist/bin.js` is missing (depends on T040)

**Checkpoint**: The MVP works from the terminal and can be demonstrated and merged, but not released

---

## Phase 4: User Story 2 - Know what to set up next (Priority: P2)

**Goal**: The report lists one recommendation per gap, ordered by points to gain.

**Independent Test**: A repository missing only CI and skills gets exactly two recommendations, CI
first; a repository scoring 100 gets none.

### Tests for User Story 2

- [ ] T042 [P] [US2] Add tests for all acceptance scenarios of User Story 2, tie ordering, and the invariant that score plus recommendation points is 100 to `packages/core/src/scan.test.ts`
- [ ] T043 [P] [US2] Add tests for the Recommendations section and `No recommendations.` to `packages/cli/src/render-text.test.ts`

### Implementation for User Story 2

- [ ] T044 [US2] Add `Recommendation`, `Report.recommendations`, and the `action` and `reason` fields of `RuleOutcome` to `packages/core/src/types.ts`, following data-model.md `RuleOutcome.action`, data-model.md `RuleOutcome.reason`, and data-model.md `Report.recommendations`
- [ ] T045 [P] [US2] Return and test data-model.md `Recommendation.action` and data-model.md `Recommendation.reason` in `packages/core/src/rules/agent-instructions.ts` and `packages/core/src/rules/instruction-completeness.ts` (depends on T044)
- [ ] T046 [P] [US2] Return and test data-model.md `Recommendation.action` and data-model.md `Recommendation.reason` in `packages/core/src/rules/build-command.ts`, `packages/core/src/rules/test-command.ts`, `packages/core/src/rules/lint-command.ts`, `packages/core/src/rules/tests.ts`, and `packages/core/src/rules/ci.ts` (depends on T044)
- [ ] T047 [P] [US2] Return and test data-model.md `Recommendation.action` and data-model.md `Recommendation.reason` in `packages/core/src/rules/claude-settings.ts`, `packages/core/src/rules/claude-hooks.ts`, `packages/core/src/rules/mcp.ts`, `packages/core/src/rules/skills.ts`, and `packages/core/src/rules/subagents.ts` (depends on T044)
- [ ] T048 [US2] Build and sort recommendations in `packages/core/src/scoring.ts`, following data-model.md `Recommendation.checkId` and data-model.md `Recommendation.points` (depends on T045–T047)
- [ ] T049 [US2] Include data-model.md `Report.recommendations` in `packages/core/src/scan.ts`, export `Recommendation` from `packages/core/src/index.ts`, and make T042 pass (depends on T048)
- [ ] T050 [US2] Render recommendations in `packages/cli/src/render-text.ts` per contracts/cli.md and make T043 pass (depends on T049)

**Checkpoint**: The terminal report is complete

---

## Phase 5: User Story 3 - Use the report in automation (Priority: P3)

**Goal**: `--json` writes exactly one stable JSON document for reports and errors.

**Independent Test**: Text and JSON outputs of one repository agree, two runs are byte-for-byte
identical, and errors are parseable.

### Tests for User Story 3

- [ ] T051 [P] [US3] Write tests for report and error documents in `packages/cli/src/render-json.test.ts`: fixed key order, indentation, trailing newline, and the required fields and enum values of contracts/report.schema.json, checked without adding a schema library
- [ ] T052 [P] [US3] Add `--json` tests to `packages/cli/src/run.test.ts` for all acceptance scenarios of User Story 3, usage errors, `--json` with `--help` or `--version`, `INTERNAL` errors, and agreement with the text report

### Implementation for User Story 3

- [ ] T053 [US3] Implement report and error rendering in `packages/cli/src/render-json.ts`, following data-model.md `Report.schemaVersion`, data-model.md `Report.toolVersion`, data-model.md `CliError.code`, and data-model.md `CliError.message`, and make T051 pass
- [ ] T054 [US3] Add `--json` to `packages/cli/src/run.ts`, including detection from raw arguments when parsing fails (research.md section 8) and rejection of `--json` with `--help` or `--version`, and make T052 pass (depends on T053)

**Checkpoint**: All user stories work

---

## Phase 6: Polish & Cross-Cutting Concerns

- [ ] T055 [P] Document installation from source, the command, checks and weights, the 80-point maximum without Claude Code setup, all lists from contracts/detection.md, JSON format, and exit codes in `README.md` (FR-019)
- [ ] T056 Run `pnpm build`, `pnpm lint`, and `pnpm test` from the root `package.json` and fix every error and warning
- [ ] T057 Run the scripted scenarios in `specs/001-repo-scan/quickstart.md`, including repeatability and performance, then perform its Offline check manually with networking disabled, and fix any mismatch (depends on T056)
- [ ] T058 Write the pull request description, justifying every dependency in `package.json` and `packages/cli/package.json` with the alternative considered, based on `specs/001-repo-scan/research.md`
- [ ] T059 Hold the SC-003 trial with five tech leads, described under Usability in `specs/001-repo-scan/quickstart.md` (manual, does not block merge)

---

## Dependencies & Execution Order

### Phase Dependencies

```text
Setup → Foundational → US1 (MVP) → US2 → US3 → Polish
```

- **US1** needs only the foundational phase.
- **US2** extends the rules and text report from US1.
- **US3** technically needs only US1, but follows US2 because the JSON contract requires
  `recommendations`.
- **Release gate**: do not release before T058 is complete, because the constitution requires
  `--json` and README updates with CLI output. Each phase may be merged to `main` once its pull
  request passes `pnpm build`, `pnpm lint`, and `pnpm test`.

### Within Each User Story

- Tests come first and fail before implementation.
- In US1: detectors → rules → `scan` → CLI.

### Parallel Opportunities

- **Setup**: T002–T006 after T001
- **Foundational**: T008–T011 together; then T013 and T014; then T015 and T016
- **US1**: T018–T019 together; T020–T023 together; all 12 rules T024–T035 once their detectors exist
- **US2**: T042–T043 together; T045–T047 together
- **US3**: T051–T052 together

---

## Parallel Examples

```text
# User Story 1: detectors and scoring
T020 packages/core/src/detect/topics.ts
T021 packages/core/src/detect/commands.ts
T022 packages/core/src/detect/test-files.ts
T023 packages/core/src/scoring.ts

# User Story 2: recommendations in rules
T045 instruction rules
T046 command, test, and CI rules
T047 Claude Code rules

# User Story 3: tests
T051 packages/cli/src/render-json.test.ts
T052 packages/cli/src/run.test.ts
```

---

## Implementation Strategy

### MVP First

1. Complete Setup and Foundational.
2. Complete User Story 1.
3. Stop and validate: scan this repository, an empty directory, and a missing path.

### Incremental Delivery

1. US1: score and check results
2. US2: prioritized recommendations
3. US3: JSON for automation
4. Polish: documentation and full validation

---

## Notes

- `pnpm lint` and `pnpm test` must pass at every checkpoint. Tests written first may fail only within
  their phase.
- Update `README.md` with any later change to CLI output or the report format.
- Commit after each task or logical group using Conventional Commits.
