# LoopBreak working agreement

Read [PLAN.md](PLAN.md) for product scope, data contract and deadline. Use [CODEX.md](CODEX.md) for engineering and [ANTIGRAVITY.md](ANTIGRAVITY.md) for interface work. Manav owns release and contest decisions.

## Parallel development

Use separate clones or worktrees. Existing remote branches are codex/forge and antigravity/ui. Check git status and fetch origin before switching. Preserve uncommitted work. If both agents run on one laptop, start in a clean main checkout with these commands once.

```sh
git fetch origin
git worktree add --track -b codex/forge ../LoopBreak-codex origin/codex/forge
git worktree add --track -b antigravity/ui ../LoopBreak-ui origin/antigravity/ui
```

If the local branches already exist, use git worktree add with the existing branch name. For cloud Codex and local Antigravity, open only the UI checkout locally. Share changes by pushing commits and opening pull requests. Agents cannot see each other's unpushed edits.

| Owner | Files |
|---|---|
| Codex | Forge, root dependencies and lock, contracts, core, scanner, app shell, CI, release docs and CODEX.md |
| Antigravity | src/ui/** including component tests, ANTIGRAVITY.md |
| Joint decisions | PLAN.md, public API changes and new packages. Codex records agreed changes in a small shared PR. |

1. Publish the package and contract checkpoint to main before parallel builds depend on it. Merge main into each work branch. Never force-push over another contributor.
2. Keep logic pure and data in memory. Use only viewer-authorized Jira reads. Never commit tokens, local secrets, site exports or recordings of private data.
3. Before each handoff, run the available checks and update your plan with commit, completed work, exact checks, gaps and next action. Record dependency requests on the PR with the requested version range and rationale.
4. Merge shell first, UI second, integration last. Codex runs final checks on the merged revision. Manav handles any interactive account consent and the actual contest submission.
