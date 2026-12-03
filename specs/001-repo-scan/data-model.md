# Data Model: Repository AI-Readiness Scan

All data is immutable and exists only during a scan.

## RepoSnapshot

| Field | Meaning |
|-------|---------|
| `files` | Sorted root-relative paths with `/` separators, excluding ignored directories |
| `instructions` | Non-empty instruction files, each with its path, text, and imported documents |
| `instructionProblems` | Instruction files that exist but could not be read |
| `packageJson`, `settings`, `mcp` | `FileContent` of the corresponding file |
| `makefile` | `FileContent` of the root `Makefile` |
| `skills` | Sorted paths of `.claude/skills/<name>/SKILL.md` |
| `subagents` | Sorted paths of `.claude/agents/*.md` |

`FileContent` is one of `ok` (with text), `missing`, or `unreadable`. A link to a target outside the
root is `unreadable`.

## Rule

| Field | Constraint |
|-------|------------|
| `id` | Unique, stable, kebab-case |
| `title`, `description` | Non-empty English text |
| `weight` | Positive integer; all weights sum to 100 |
| `check` | Pure function from `RepoSnapshot` to `RuleOutcome` |

`RuleOutcome` contains `points` (integer from 0 to `weight`), `summary`, and, below full points, the
recommendation's `action` and `reason`.

| Order | Rule id | Weight |
|-------|---------|--------|
| 1 | `agent-instructions` | 15 |
| 2 | `instruction-completeness` | 15 |
| 3 | `build-command` | 10 |
| 4 | `test-command` | 10 |
| 5 | `lint-command` | 10 |
| 6 | `tests` | 10 |
| 7 | `ci` | 10 |
| 8 | `claude-settings` | 4 |
| 9 | `claude-hooks` | 4 |
| 10 | `mcp` | 4 |
| 11 | `skills` | 4 |
| 12 | `subagents` | 4 |

## Report

| Field | Constraint |
|-------|------------|
| `schemaVersion` | `1` |
| `toolVersion` | Version of the CLI package |
| `path` | Path exactly as entered |
| `score` | Sum of `checks[].points` |
| `checks` | Exactly 12 `CheckResult` items in rule order |
| `recommendations` | One item for each check below its maximum |

## CheckResult

| Field | Constraint |
|-------|------------|
| `id`, `title` | Copied from the rule |
| `status` | `pass` at maximum, `fail` at 0, otherwise `partial` |
| `points`, `maxPoints` | Integers; `0 ≤ points ≤ maxPoints` |
| `summary` | What was or was not found, without configuration values |

Only `instruction-completeness` can be partial, in steps of 3 points.

## Recommendation

| Field | Constraint |
|-------|------------|
| `checkId` | Id of a check below its maximum |
| `action` | What to set up; names missing topics for completeness |
| `reason` | Why it helps AI agents |
| `points` | `maxPoints - points`, always above 0 |

Sorted by `points` descending, then by rule order. `score` plus all recommendation points is 100.

## ScanError

| Field | Constraint |
|-------|------------|
| `code` | `PATH_NOT_FOUND`, `NOT_A_DIRECTORY`, or `PATH_UNREADABLE` |
| `message` | Names the problem and the path as entered |

| `code` value | Cause | Exit code |
|--------------|-------|-----------|
| `PATH_NOT_FOUND` | Path does not exist | 1 |
| `NOT_A_DIRECTORY` | Path is not a directory | 1 |
| `PATH_UNREADABLE` | Root directory cannot be read | 1 |

A nested directory that cannot be read is skipped.

## CliError

The JSON error document written by the CLI.

| Field | Constraint |
|-------|------------|
| `code` | Any `ScanError.code`, `USAGE` (exit code 2), or `INTERNAL` (exit code 1) |
| `message` | Same message as on stderr, without usage help |
