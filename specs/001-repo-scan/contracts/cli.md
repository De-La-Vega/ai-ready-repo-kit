# Contract: CLI

```text
ai-ready scan <path> [--json]
ai-ready --help | --version
```

`<path>` is a required relative or absolute directory path.

| Situation | stdout | stderr | Exit code |
|-----------|--------|--------|-----------|
| Scan completed, any score | Text report | Empty | 0 |
| Scan completed with `--json` | JSON report | Empty | 0 |
| Scan failed | Empty | Message | 1 |
| Scan failed with `--json` | JSON error | Message | 1 |
| Incorrect usage, including no command | Empty | Message and usage help | 2 |
| Incorrect usage with `--json` | JSON error | Message and usage help | 2 |
| `--help` or `--version` | Requested text | Empty | 0 |
| `--help` or `--version` with `--json` | JSON error `USAGE` | Message and usage help | 2 |

- JSON follows [report.schema.json](./report.schema.json), is indented by two spaces, has a fixed key
  order, and ends with one newline.
- Messages contain no stack trace.

## Text report

The wording of summaries may change; the order of sections may not.

```text
AI-readiness report for ./my-repo
Score: 86/100

Checks
  [PASS]    15/15  Agent instructions: Found CLAUDE.md
  [PARTIAL]  9/15  Instruction completeness: Missing code conventions, definition of done
  [PASS]    10/10  Build command: Found script "build" in package.json
  ...
  [FAIL]      0/4  Skills: No skills found in .claude/skills
  [FAIL]      0/4  Subagents: No subagents found in .claude/agents

Recommendations
  1. (+6) Add sections on code conventions and definition of done to CLAUDE.md
     Why: Agents follow project rules only when they are written down.
  2. (+4) ...
```

At 100 points, the last section contains `No recommendations.` The report contains no color codes,
and control characters in paths are escaped.
