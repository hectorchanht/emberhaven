# Ignore .claude/worktrees

Source: `.planning/audits/drift-2026-12-29.md`, finding 7. Severity: low.

Add `.claude/worktrees/` to `.gitignore`. The dup-sweep passes `--no-gitignore`, so this alone does not correct its count:
run the sweep in a clean worktree, or have the board's tool skip `.claude/worktrees`.

Done when: `git status` in the main checkout is clean while a worktree exists.
