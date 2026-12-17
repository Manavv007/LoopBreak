# LoopBreak master plan

## Product
A read-only Forge issue panel shows cycles among visible Jira blockers. Users protect mandatory links and compare the fewest links they could renegotiate. The app simulates changes in memory.

## Parallel work
1. Codex publishes the solver, shared data format and sample graph on main.
2. Codex works on Jira integration on codex/forge. Antigravity works on the interface on antigravity/ui. Each uses its own checkout or worktree and opens a pull request to main. Rebase or merge main before requesting review.
3. Codex integrates the branches and verifies local and live Jira behavior. Update status in the assigned plan after each checkpoint. Agree on shared interface changes before editing them.

## Shared interface
src/core.mjs exports analyze(nodes, edges, protectedIds). A node has id and label. An edge has id, from, to. Its direction is prerequisite to blocked task. protectedIds is an array of edge IDs. The result exposes status, cycle, and solutions. Each solution has removed and order arrays. The app must distinguish solved, acyclic, impossible and limit. Jira coverage is separate from solver status.

## Done
Use the bundled graph and reproduce it with live Jira Blocks links. An unlocked run has a one-link solution. Protecting the shared link raises the minimum to two. Protecting every cycle link yields no permitted solution. For restricted or truncated scans, limit all conclusions to observed relationships. Install and test a clean Forge production share link, record the demo and submit before 22 Dec at 8 PM IST.

## Schedule
17 Dec foundation. 18–19 Dec parallel UI and Jira work. 20 Dec integration and clean install. 21 Dec freeze and record. 22 Dec final verification and submission.
