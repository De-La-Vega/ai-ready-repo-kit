---
name: ticket
description: Берёт задачу Linear по ID и доводит до PR
argument-hint: "KIT-<number>"
disable-model-invocation: true
---

# Ticket to PR

Take the Linear issue `$ARGUMENTS` from its description to an open pull request. Follow the steps in
order. If no issue ID is given, ask for one and stop.

1. **Read the issue.** Read `$ARGUMENTS` in Linear, including its relations and comments, and the
   source documents it links to. If an issue that blocks it is not done, say so and ask whether to
   continue.
2. **Create a branch.** Check that the working tree is clean; if it is not, stop and ask. From an
   up-to-date `main`, create `kit-<number>-<slug>`, where the slug is a short kebab-case form of the
   issue title, for example `kit-5-root-package-json`.
3. **Propose a plan and wait.** List the files to change, the tests to add, and any open questions.
   Do not edit files until the user confirms the plan.
4. **Implement with tests.** Write the tests first where the issue asks for it. Meet every acceptance
   criterion and follow `CLAUDE.md`. Stay within the scope of the issue.
5. **Check.** Run `pnpm test` and `pnpm lint`, and fix every error and warning. If a check cannot run
   or still fails, stop and report the output; do not open a pull request without the user's consent.
6. **Commit and open a pull request.** Commit only the files of this issue, using Conventional
   Commits. Push the branch and run `gh pr create` against `main`. The description contains a summary,
   the check results, a justification for each new dependency, and a link to the Linear issue. Do not
   merge.
7. **Update Linear.** Move the issue to `In Review`. If the team has no such status, leave the status
   unchanged and tell the user; do not pick another one.

Finish with the pull request link, the check results, and the issue status.
