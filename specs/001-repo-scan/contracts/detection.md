# Contract: Detection Rules

These lists define version 1 and are copied to the README.

## Instruction files

`CLAUDE.md`, `.claude/CLAUDE.md`, and `AGENTS.md` at the root. A file containing only whitespace or
HTML comments counts as absent. Imports are followed from the two `CLAUDE.md` locations and from the
files they import.

An import is `@path` at the start of a line or after whitespace, outside inline and fenced code. A
space in a path is written as `\ `. Trailing `.,;:!?)` characters are ignored.

## Topics

Headings are ATX headings (`#` to `######`) outside code. Before matching, text is lowercased, `ё`
becomes `е`, and punctuation, including hyphens, becomes spaces. A term matches as consecutive whole
words. A heading may cover several topics. Content runs to the next heading of the same or a higher
level and must include a non-blank line that is not a heading.

| Topic | English terms | Russian terms |
|-------|---------------|---------------|
| Project overview | overview, about, introduction, purpose, project description, what is | обзор, о проекте, описание, введение, назначение |
| Commands | command, commands, scripts, build and test, how to run, getting started, quick start, setup | команды, скрипты, сборка, запуск, быстрый старт |
| Repository structure | structure, architecture, layout, directories, project map | структура, архитектура, каталоги, директории, организация кода |
| Code conventions | conventions, code style, coding style, style guide, code rules, coding rules, coding standards, guidelines | соглашения, конвенции, стиль кода, правила кода, стандарты кода |
| Definition of done | definition of done, done when, acceptance criteria, completion criteria, before committing, before you commit, verification, checklist | определение готовности, критерии готовности, критерии приемки, перед коммитом, чеклист, чек лист |

## Commands from project files

| Command | Names |
|---------|-------|
| Build | `build`, `compile`, `bundle` |
| Test | `test`, `tests` |
| Lint | `lint` |

- Root `package.json`: a script with one of these names, or the name followed by `:` and a suffix,
  and a non-empty string value. A test script containing `no test specified` does not count.
- Root `Makefile`: an explicit target with exactly one of these names.

## Commands from instruction files

Candidates are inline code and lines of fenced code. A leading `$ `, comments, and environment
assignments are removed; `&&`, `||`, `;`, and `|` separate commands. Runner prefixes are removed:
`npx`, `bunx`, `pnpm exec`, `pnpm dlx`, `yarn dlx`, `uv run`, `poetry run`, `pipenv run`,
`bundle exec`, `python -m`, and `python3 -m`.

For `npm`, `pnpm`, `yarn`, and `bun`, any argument that matches a script name above counts, except
with `install`, `i`, `add`, `remove`, and `create`. `npm t` is a test command. A package manager
followed directly by a tool below, such as `pnpm vitest`, also counts. For `make`, `just`, `task`,
`composer`, and `rake`, an argument that matches a name above counts.

| Command | Tool patterns |
|---------|---------------|
| Build | `cargo build`, `go build`, `dotnet build`, `swift build`, `mix compile`, `mvn` or `./mvnw` with `compile`, `package`, `verify`, or `install`, `gradle` or `./gradlew` with `build` or `assemble`, `cmake --build`, `tsc`, `vite build`, `next build`, `poetry build`, `uv build`, `python -m build` |
| Test | `cargo test`, `go test`, `dotnet test`, `swift test`, `mix test`, `mvn` or `./mvnw` with `test` or `verify`, `gradle` or `./gradlew` with `test` or `check`, `pytest`, `python -m unittest`, `tox`, `nox`, `vitest`, `jest`, `playwright test`, `rspec`, `phpunit`, `vendor/bin/phpunit`, `ctest`, `bats` |
| Lint | `eslint`, `biome check`, `biome lint`, `oxlint`, `ruff check`, `flake8`, `pylint`, `golangci-lint`, `go vet`, `cargo clippy`, `rubocop`, `phpstan`, `phpcs`, `ktlint`, `swiftlint`, `dotnet format`, `shellcheck`, `pre-commit run`, `mix credo`, `gradle` or `./gradlew` with `lint` |

## Test files

| Ecosystem | Patterns |
|-----------|----------|
| JavaScript, TypeScript | `*.test.*`, `*.spec.*`, and files in `__tests__/`, with extension `js`, `jsx`, `ts`, `tsx`, `mjs`, `cjs`, `mts`, or `cts` |
| Python | `test_*.py`, `*_test.py` |
| Go, Dart, Elixir | `*_test.go`, `*_test.dart`, `*_test.exs` |
| Java, Kotlin, C# | `*Test` or `*Tests` with extension `java`, `kt`, or `cs` |
| PHP, Swift | `*Test.php`, `*Tests.swift` |
| Ruby | `*_spec.rb`, `*_test.rb` |
| Rust | `*.rs` in a `tests/` directory; inline tests are not detected |
| C, C++ | `*_test.c`, `*_test.cc`, `*_test.cpp` |
| Shell | `*.bats` |

Ignored directories at any depth: `.git`, `.hg`, `.svn`, `node_modules`, `bower_components`, `vendor`,
`.venv`, `venv`, `__pycache__`, `.tox`, `.nox`, `dist`, `build`, `out`, `target`, `coverage`, `.next`,
`.nuxt`, `.turbo`, `.cache`, `.gradle`, `Pods`.

## CI

`.github/workflows/*.yml` or `*.yaml`, `.gitlab-ci.yml`, `.circleci/config.yml`, `Jenkinsfile`,
`azure-pipelines.yml`, `bitbucket-pipelines.yml`.

## Claude Code configuration

- **Settings**: `.claude/settings.json` parses to a JSON object.
- **Hooks**: its `hooks` object has an event with a group whose `hooks` array is not empty.
- **MCP**: `.mcp.json` parses to an object whose `mcpServers` object is not empty.
- **Skills and subagents**: non-recursive lookup of the paths in FR-004; links inside the root count.
