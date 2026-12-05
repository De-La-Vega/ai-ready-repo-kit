# Research: Repository AI-Readiness Scan

Package versions and engine ranges were read from the npm registry on 2026-12-03. Claude Code import
behavior was checked in the [memory documentation](https://code.claude.com/docs/en/memory) that day.

## 1. Node.js and tool versions

- **Decision**: Support Node.js `^22.13.0 || ^24.0.0 || >=26.0.0`, with Node.js 24 recommended for
  development. Use TypeScript 6.0.3, Vitest 5, ESLint 10, typescript-eslint 8, and commander 15.
- **Rationale**: The range is the intersection of the Vitest (`^22.12 || ^24 || >=26`), ESLint
  (`^20.19 || ^22.13 || >=24`), and commander (`>=22.12`) ranges. typescript-eslint 8.74 accepts
  TypeScript below 6.1, so TypeScript 7 cannot be used yet.
- **Alternatives considered**: TypeScript 7 without type-aware linting; older tool versions that
  support Node.js 23, which is a non-LTS release.
- **Impact**: The current development machine has Node.js 23.9.0, which is outside this range.

## 2. Pure rules

- **Decision**: An asynchronous collector builds a `RepoSnapshot`; rules are synchronous functions of
  that snapshot.
- **Rationale**: Only the collector touches the filesystem, files are not reread by each rule, and
  rule tests need only in-memory data.
- **Alternatives considered**: Passing the filesystem to each rule makes rules asynchronous and
  repeats reads and error handling.

## 3. Links and containment

- **Decision**: The disk adapter resolves the real path of everything it reads and rejects targets
  outside the real root. The general walk does not enter linked directories. Skills and subagents
  are looked up directly, so links to targets inside the root work.
- **Rationale**: This prevents cycles and outside reads while supporting `CLAUDE.md` linked to
  `AGENTS.md` and linked skill directories.
- **Alternatives considered**: Following every link with a visited set makes the reported path depend
  on which alias is visited first.

## 4. Instruction imports

- **Decision**: Extract `@path` outside code, resolve it relative to the importing file, and read each
  file once. Support escaped spaces. Skip absolute paths, `~` paths, directories, missing files, and
  targets outside the root. Parse each imported file as a separate document. Paths must match
  exactly, including case. Imports may pass through linked directories inside the root; a file
  already reached, identified by its real path, is skipped together with its imports.
- **Rationale**: This follows the documented syntax within FR-020 and keeps results independent of
  the machine. A link to an ancestor gives one file unlimited paths, but the root holds finitely
  many files, so skipping files already reached ends such cycles. Files with equal text stay
  separate, because their imports resolve relative to different directories.
- **Alternatives considered**: Claude Code stops after four hops. FR-020 sets no depth limit and
  the rules above already guarantee termination, so no limit is added. A chain deeper than four
  hops may therefore be credited although Claude Code does not load all of it. Not entering linked
  directories, as the walk does, would skip imports from a linked `.claude` directory.

## 5. Instruction parsing

- **Decision**: Use a small line-based parser for ATX headings, fenced code, inline code, and HTML
  comments. Match terms as whole words after normalization.
- **Rationale**: Only these constructs are needed, so a Markdown dependency is not justified.
- **Alternatives considered**: `remark` or `markdown-it`; regular expressions over the whole file,
  which confuse shell comments with headings.

## 6. Command detection

- **Decision**: Match script names in `package.json`, explicit targets in a Makefile, and a documented
  pattern table for commands in instruction files. Explanations name only the source file and the
  script or target, never the command text.
- **Rationale**: Nothing is executed, and secrets in command lines are not exposed (FR-018).
- **Alternatives considered**: `make -pn`, which can execute code; treating any code under a heading
  such as "Test" as a command, which gives false positives.

## 7. JSON parsing

- **Decision**: Use `JSON.parse` and replace its error with a fixed message such as "is not valid
  JSON". Validate the result from `unknown` with small guards.
- **Rationale**: Native error messages can quote file content, which would violate FR-018.
- **Alternatives considered**: A schema validation library, not justified for three small shapes.

## 8. Output and errors

- **Decision**: `run(argv, io)` returns an exit code. `bin.ts` assigns it to `process.exitCode`.
  commander's exits and output are intercepted. `--json` is detected from the raw arguments when
  parsing fails. Text output uses words rather than color, and control characters are escaped.
- **Rationale**: The CLI is testable without a process, piped output is not cut off, usage errors
  follow the JSON contract, and file names from an untrusted repository cannot control the terminal.
- **Alternatives considered**: Calling `process.exit`; a color library or `util.styleText`.

## 9. Build and tests

- **Decision**: Build each package with `tsc`; `pnpm -r build` orders `core` before `cli`. Tests and
  the root type check resolve `@ai-ready/core` to its source.
- **Rationale**: No bundler is needed, and tests and lint work before the first build.
- **Alternatives considered**: tsup or Vite library mode, which add dependencies without a need.
- **Note**: The npm name `ai-ready` is already taken. Packages are `@ai-ready/core` and
  `@ai-ready/cli`, private for now. Publishing is out of scope.
