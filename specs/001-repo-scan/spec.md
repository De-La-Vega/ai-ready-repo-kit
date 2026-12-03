# Feature Specification: Repository AI-Readiness Scan

**Feature Branch**: `001-repo-scan` (identifier only; no branch created)

**Created**: 2026-12-03

**Status**: Draft

**Input**: User description (translated from Russian): "The CLI command `ai-ready scan <path>` checks a repository and produces an AI-readiness report: whether CLAUDE.md or AGENTS.md exists and how complete it is, whether build/test/lint commands are found, and whether .claude/settings.json, hooks, .mcp.json, skills, subagents, CI, and tests are present. The result is a 0–100 score and a list of recommendations. Output goes to the terminal, or to JSON with the --json flag. The user is a tech lead who wants to understand what to set up before introducing AI agents to the team."

## Clarifications

### Session 2026-12-03

- Q: Should a team that does not use Claude Code be able to score 100? → A: No. One scale applies to
  every repository; Claude Code setup is worth 20 points, so the maximum without it is 80.
- Q: In which ecosystems must build, test, and lint commands be found from project files? → A: Only
  root `package.json` and `Makefile`; for other ecosystems, commands count when documented in an
  instruction file.
- Q: In which languages must instruction file headings be recognized? → A: English and Russian;
  report text stays in English.
- Q: Must the scan include files that `CLAUDE.md` imports with `@path`? → A: Yes, including nested
  imports, but only inside the scanned directory; missing and external files are skipped.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See how ready a repository is (Priority: P1)

A tech lead runs `ai-ready scan <path>` and sees a score from 0 to 100, plus the result of every
check, so they know which parts of the repository are ready for AI agents and which are not.

**Why this priority**: The assessment is the core of the product; everything else builds on it.

**Independent Test**: Scan one repository with every item configured and one empty directory, then
compare the scores and check results with the scoring table.

**Acceptance Scenarios**:

1. **Given** a repository that satisfies every check, **When** the tech lead scans it, **Then** the
   report shows 100/100 and every check as passed.
2. **Given** an empty directory, **When** it is scanned, **Then** the report shows 0/100, every
   check as failed, and the command exits with code 0.
3. **Given** an instruction file covering three of the five expected topics, **When** the
   repository is scanned, **Then** completeness is shown as partial with 9 of 15 points and the two
   missing topics are named.
4. **Given** an instruction file that covers all five topics under Russian headings, **When** the
   repository is scanned, **Then** completeness passes with 15 of 15 points.
5. **Given** a `CLAUDE.md` that imports a file inside the repository covering code conventions,
   **When** the repository is scanned, **Then** the code conventions topic counts as covered.
6. **Given** a path that does not exist, **When** it is scanned, **Then** a clear error naming the
   path goes to stderr and the command exits with code 1.

---

### User Story 2 - Know what to set up next (Priority: P2)

The tech lead reads a prioritized list of recommendations and turns it into a setup plan for the
team, starting with the changes that raise the score most.

**Why this priority**: It turns the assessment into action, but depends on the check results.

**Independent Test**: Scan a repository with known gaps and verify that each gap has exactly one
recommendation, in the expected order.

**Acceptance Scenarios**:

1. **Given** a repository missing only CI and skills, **When** it is scanned, **Then** exactly two
   recommendations appear, CI (10 points) before skills (4 points).
2. **Given** a repository scoring 100, **When** it is scanned, **Then** the report states that there
   are no recommendations.
3. **Given** a partially complete instruction file, **When** the repository is scanned, **Then** the
   completeness recommendation names the missing topics.

---

### User Story 3 - Use the report in automation (Priority: P3)

The tech lead adds `--json` to process the report in a script or CI job, or compare repositories.

**Why this priority**: It extends the report to automation; the terminal report is useful without it.

**Independent Test**: Run the same scan with and without `--json`, parse the JSON, and compare the
score, check results, and recommendations.

**Acceptance Scenarios**:

1. **Given** any readable repository, **When** it is scanned with `--json`, **Then** stdout is
   exactly one valid JSON document with the same results as the terminal report.
2. **Given** an unchanged repository, **When** it is scanned twice with the same options, **Then**
   the two outputs are byte-for-byte identical.
3. **Given** an invalid path, **When** it is scanned with `--json`, **Then** stdout is one JSON error
   document, stderr has a readable message, and the command exits with code 1.

---

### Edge Cases

- **Path is a file or an unreadable directory**: the scan fails with exit code 1.
- **Path is missing or an option is unknown**: usage help goes to stderr and the exit code is 2.
- **Directory is not under version control**: it is scanned normally.
- **Path is a subdirectory of a repository**: it is treated as the root; parents are not inspected.
- **Both CLAUDE.md and AGENTS.md exist**: a topic counts if either file covers it.
- **Instruction file is empty or contains only whitespace or HTML comments**: it counts as absent.
- **A configuration file is malformed or unreadable**: checks that need it fail with a reason, and
  the remaining checks still run.
- **A configuration file or directory has no entries** (for example, no hooks or no servers): the
  corresponding hooks, MCP, skills, or subagents check fails.
- **Project uses another ecosystem** (for example, Python, Go, or Rust) and has no `Makefile`: its
  commands count only when documented in an instruction file.
- **The test command is a generated placeholder** that only reports that no tests are specified: it
  does not count as a test command.
- **`CLAUDE.md` contains only imports**: it counts as present, and completeness and commands are
  assessed from the imported files.
- **Links or imports form a cycle or lead outside the scanned directory**: the scan finishes and does not read
  anything outside the scanned directory.

## Requirements *(mandatory)*

### Functional Requirements

**Command**

- **FR-001**: Users MUST be able to run `ai-ready scan <path>` with a relative or absolute directory
  path. The path is required.
- **FR-002**: The scan MUST be read-only, MUST NOT execute commands or code from the scanned
  repository, and MUST work without network access.
- **FR-003**: Exit codes MUST be 0 for a completed scan regardless of score, 1 for a scan that could
  not be completed, and 2 for incorrect usage.

**Checks**

- **FR-004**: The scan MUST evaluate these 12 checks, in this order, with these maximum points:

  | # | Check | Passes when | Points |
  |---|-------|-------------|--------|
  | 1 | Agent instructions | A non-empty `CLAUDE.md`, `.claude/CLAUDE.md`, or `AGENTS.md` exists | 15 |
  | 2 | Instruction completeness | All five topics in FR-005 are covered | 15 |
  | 3 | Build command | A build command is found (FR-006) | 10 |
  | 4 | Test command | A test command is found (FR-006) | 10 |
  | 5 | Lint command | A lint command is found (FR-006) | 10 |
  | 6 | Tests | At least one test file exists (FR-007) | 10 |
  | 7 | CI | A supported CI configuration exists (FR-008) | 10 |
  | 8 | Claude settings | `.claude/settings.json` exists and is valid | 4 |
  | 9 | Hooks | `.claude/settings.json` defines at least one hook | 4 |
  | 10 | MCP | `.mcp.json` is valid and defines at least one server | 4 |
  | 11 | Skills | At least one `.claude/skills/<name>/SKILL.md` exists | 4 |
  | 12 | Subagents | At least one `.claude/agents/*.md` exists | 4 |

- **FR-005**: Completeness MUST award 3 points for each covered topic: project overview, commands,
  repository structure, code conventions, and definition of done. A topic is covered when a heading
  matches one of its documented terms, ignoring case, and has non-empty content beneath it. Every
  topic MUST have both English and Russian terms, and one file MAY mix the two languages.
  Content imported under FR-020 MUST count as part of the instruction file.
- **FR-006**: A build, test, or lint command MUST count as found when it is declared in the root
  `package.json` scripts or root `Makefile`, or documented as a command in an instruction file.
  Other project files MUST NOT be used as command sources in the first version. Commands documented
  in an instruction file MUST count for any ecosystem covered by the documented patterns. Recognized
  names and command patterns MUST be documented.
- **FR-007**: Test files MUST be detected anywhere under the path by documented common naming
  conventions, excluding version control data, installed dependencies, and build output.
- **FR-008**: CI detection MUST support GitHub Actions, GitLab CI, CircleCI, Jenkins, Azure
  Pipelines, and Bitbucket Pipelines.
- **FR-009**: Each check result MUST include a stable id, title, status (pass, partial, or fail),
  earned and maximum points, and a short explanation of what was or was not found. Only completeness
  can be partial; it is partial at 3–12 points.
- **FR-020**: The scan MUST follow `@path` imports in `CLAUDE.md` and `.claude/CLAUDE.md`, including
  nested imports, resolving each path relative to the file that contains it. Each file MUST be read
  at most once. Absolute paths, `~` paths, missing files, files outside the scanned directory, and `@path` text inside code
  MUST be skipped without failing the scan. Ordinary Markdown links MUST NOT be followed.

**Score and recommendations**

- **FR-010**: The score MUST be the sum of earned points, an integer from 0 to 100. All 12 checks MUST
  apply to every repository, without rescaling, whether or not the team uses Claude Code.
- **FR-011**: Every check below its maximum MUST produce exactly one recommendation that says what to
  set up, why it helps AI agents, and how many points it can add.
- **FR-012**: Recommendations MUST be ordered by points to gain, highest first; ties follow the check
  order in FR-004.

**Output**

- **FR-013**: The default output MUST be a terminal report that shows the score, then one line per
  check with its status as a word, points, and explanation, then numbered recommendations. No
  information may be conveyed by color alone.
- **FR-014**: With `--json`, stdout MUST contain exactly one JSON document with a format version,
  tool version, scanned path as entered, score, check results, and recommendations.
- **FR-015**: With `--json`, a failed scan or incorrect usage MUST write one JSON error document to
  stdout in addition to the readable message on stderr. Combining `--json` with `--help` or
  `--version` is incorrect usage.
- **FR-016**: Identical repository content, options, and tool version MUST produce identical output.
- **FR-017**: Error messages MUST name the problem and the affected path, argument, or option, go to
  stderr, and contain no stack trace by default.
- **FR-018**: Reports MUST NOT include values from configuration files, such as tokens or environment
  variables.
- **FR-019**: User documentation MUST describe the command, checks, scoring, recognized terms and
  patterns, JSON format, and exit codes. It MUST state that the maximum score without Claude Code
  setup (checks 8–12) is 80.

### Key Entities

- **Report**: The outcome of one scan: scanned path, score, check results, and recommendations.
- **Check**: One readiness criterion with a stable id, title, and maximum points.
- **Check Result**: A check's status, earned points, and explanation for the scanned repository.
- **Recommendation**: A suggested improvement linked to one check, with its reason and points to gain.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A tech lead gets a complete report with one command and no prior configuration.
- **SC-002**: A repository with 10,000 files, excluding ignored directories, is assessed in under
  5 seconds on a laptop with 4 CPU cores, 8 GB of memory, and an SSD.
- **SC-003**: In a trial with five tech leads, at least four identify the three most valuable setup
  steps within two minutes of seeing the report.
- **SC-004**: For every report, the score plus all recommendation points equals 100.
- **SC-005**: 100 repeated scans of an unchanged repository produce identical output.
- **SC-006**: All reports and errors produced with `--json` can be parsed without preprocessing.
- **SC-007**: Scanning leaves the repository unchanged and works with networking disabled.

## Assumptions

- Basics useful to any agent account for 80 points, and Claude Code-specific setup accounts for 20.
  The distribution within each group is an initial proposal.
- Completeness measures topic coverage, not the quality or accuracy of the instructions.
- Instruction headings in languages other than English and Russian are not recognized in the first
  version. All report text is in English.
- Configuration is checked at the scanned root. Nested packages are not scored separately, though
  their test files count.
- Only shared repository configuration counts; personal files such as `.claude/settings.local.json`
  and user-level settings do not.
- Commands are detected, not run, so the report does not confirm that they succeed.
- Automatic fixes, custom weights, a minimum-score failure threshold, remote repository URLs, and the
  web dashboard are out of scope.
