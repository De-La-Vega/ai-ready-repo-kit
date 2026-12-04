# Delivery metrics

Baseline for comparing ticket-to-merge speed after batching and parallel work.

| Date       | Ticket                                | Method                                 | Minutes to merge | Review rounds | fix-after-ai commits |
| ---------- | ------------------------------------- | -------------------------------------- | ---------------- | ------------- | -------------------- |
| 2026-12-04 | KIT-5 (Phase 1: KIT-5..KIT-11, PR #1) | `/ticket` in one session               | 1108             | 0             | 0                    |
| 2026-12-04 | KIT-13 (ScanError, PR #3)             | `/ticket` + subagents + PR review bots | 16               | 1             | 0                    |

Notes:

- Minutes to merge run from the `/ticket KIT-5` call (2026-12-03 16:13 UTC) to the PR #1 merge
  (2026-12-04 10:41 UTC). This is wall-clock time and includes an overnight pause.
- KIT-13: from the start (2026-12-04 12:15 UTC) to the PR #3 merge (12:31 UTC). One review round:
  `test-writer`, `reviewer`, `/code-review`, `/security-review`, CodeRabbit, and the Claude Code
  Review action all ran on the same change; only two `low` reviewer notes needed a follow-up commit.
