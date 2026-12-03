# Quickstart: Validate the Scan

## Prerequisites

- Node.js 24 (or another version from [research.md](./research.md), section 1)
- pnpm 10

## Setup and quality gates

```bash
pnpm install
pnpm build
pnpm lint
pnpm test
```

All commands finish without errors or warnings.

## Scenarios

Run from the repository root after the build. Expected formats are in
[contracts/cli.md](./contracts/cli.md) and
[contracts/report.schema.json](./contracts/report.schema.json).

```bash
CLI="$PWD/packages/cli/dist/bin.js"
TMP="$(mktemp -d)"
```

| # | Scenario | Command | Expected result |
|---|----------|---------|-----------------|
| 1 | This repository | `node "$CLI" scan .` | 12 checks; score plus recommendation points is 100; exit code 0 |
| 2 | Empty directory | `node "$CLI" scan "$TMP"` | 0/100, 12 recommendations, exit code 0 |
| 3 | JSON | `node "$CLI" scan . --json \| node -e 'JSON.parse(require("fs").readFileSync(0, "utf8"))'` | No output, exit code 0 |
| 4 | Missing path | `node "$CLI" scan "$TMP/missing" --json` | JSON error `PATH_NOT_FOUND`, message on stderr, exit code 1 |
| 5 | Incorrect usage | `node "$CLI" scan` | Usage help on stderr, exit code 2 |

### Repeatability and read-only behavior

```bash
git status --porcelain > "$TMP/before"
node "$CLI" scan . --json > "$TMP/first.json"
for i in $(seq 100); do node "$CLI" scan . --json | cmp - "$TMP/first.json" || break; done
git status --porcelain | cmp - "$TMP/before"
```

Expected: no differences.

### Performance

```bash
mkdir -p "$TMP/large"
for d in $(seq 100); do mkdir "$TMP/large/$d"; (cd "$TMP/large/$d" && touch $(seq -f 'file%g.txt' 100)); done
time node "$CLI" scan "$TMP/large"
```

Expected: 10,000 files scanned in under 5 seconds.

### Offline

Repeat scenario 1 with networking disabled. The output is identical.

### Usability

Show a report to five tech leads (SC-003). At least four name the three most valuable setup steps
within two minutes. This is a manual check after implementation.
