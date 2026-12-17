# LoopBreak · Codegeist 2026 release plan

**Decision** · Build a read-only Jira issue panel for engineering leads. Show which commitments the team would need to revisit to break overlapping dependency loops. Make every suggestion reversible in the panel.

[Codex engineering plan](CODEX.md) · [Antigravity design plan](ANTIGRAVITY.md) · [Tool decisions and costs](docs/TOOLS.md) · [Working agreement](AGENTS.md) · [Release checks](docs/RELEASE.md)

## The 45-second product test

An engineering lead is reviewing a checkout launch. The team wants feedback on the screen before finalizing its fields. Both the API and the integration test plan depend on those fields. The screen is waiting on both. Which conversation could unblock the team?

```mermaid
flowchart TD
  A["A · Checkout screen"] -->|blocks| B["B · Finalize checkout fields"]
  B --> C["C · Payments API"]
  B --> D["D · Integration test plan"]
  C --> A
  D --> A
  C --> E["E · Payment reporting"]
```

| Judge action | Expected evidence | Decision |
|---|---|---|
| Open the practice graph | Show A → B → C → A and A → B → D → A. E is downstream. | Ask whether the team can agree on fields from a sketch. |
| Preview relaxing A → B | Both loops disappear. B can start. Show a valid order such as B, C, D, A, E. | One agreement could suffice. |
| Protect A → B | Minimum rises to two. One valid pair is C → A and D → A. Other tied pairs may appear first. | Could the screen use a stub API and a provisional test checklist? |
| Also protect B → C and C → A | Highlight the mandatory triangle. Explain which locks prevent an answer. | Escalate a specific constraint to its owner. |
| Reset, then switch to Jira | Clear simulated choices and sample identifiers. Show the live root key and visible scope. | Re-evaluate using the team's real work. |

A link means “must precede” in this model. Minimum counts relationships, not cost, engineering time or feasibility. Example workarounds belong to the practice story. Live suggestions name actual links and ask a question. A team lead decides whether a change makes sense.

## What gives us a chance

[Handoff Trace](https://devpost.com/software/handoff-trace) follows blockers. [SprintGuard](https://devpost.com/software/sprintguard-intelligent-sprint-rescue-for-jira) simulates sprint recovery. [Issue Links Checker](https://marketplace.atlassian.com/apps/2175195773/issue-links-checker-dependency-health-check-for-jira) identifies circular chains. Our demo must prove constrained minimum changes, show an alternative and reveal exactly why a protected loop persists. A dependency diagram alone fails this product test.

| Official criterion · 20% each | Evidence to ship |
|---|---|
| Technical implementation | Live Forge call, known graph, independent correctness check, explicit search limits |
| Design | One keyboard-accessible decision flow from issue to preview at narrow and wide widths |
| Potential impact | Compare a manual review with the solver on the same synthetic cases. Report actual results and sample size. |
| Innovation | Lock the shared link, show the changed minimum, then prove why a fully protected loop persists |
| Presentation | One uninterrupted live interaction and a repeatable judge script under four minutes |

## Starting point · 17 December 2026

- Main at `15fcfc7` contains the JS solver, sample graph and five tests. Run `node --test test/core.test.mjs` immediately.
- Codex at `a90c388` also contains a read-only Jira scanner. It requires mocked regression tests and a real installation.
- Antigravity starts with the shared graph. A UI, package lock, Forge registration and verified installation are pending.
- During planning, all five tests passed. An independent ordering check passed 19,683 three-node cases and 4,096 four-node cases on that solver revision. Recreate this check in CI before using it as submission evidence. It proves nothing about Jira visibility or large-graph performance.

## Six days · 26 focused hours for one builder

Hours are the builder’s attention budget across both branches. Agents can work simultaneously. All dates and times are IST.

| Date | Budget | Codex | Antigravity | End-of-day gate |
|---|---:|---|---|---|
| Thu 17 Dec | 4 h | Publish package shell, typed boundary and Forge smoke panel | Storyboard and dependency list using fixtures | Real link direction verified or documented blocker. Shared package lock available to UI. |
| Fri 18 Dec | 4.5 h | Scanner fixtures, coverage warnings, oracle | Interactive graph, lock and preview | Independent demos use identical data and result types. |
| Sat 19 Dec | 5 h | Connect shell and UI, run failure tests | Responsive states, dark mode, keyboard | Merged vertical slice. Reproduce one → two → impossible in practice and on real Jira. |
| Sun 20 Dec | 4.5 h | Production deploy and independent install | Audit installed panel, repair overflow | A second authorized installation works from the share link. |
| Mon 21 Dec | 4.5 h | Record verified metrics, finalize setup guide | Record 3½-minute walkthrough and screenshots | Freeze features by noon. Draft submission complete. |
| Tue 22 Dec | 3.5 h | Recheck links and installation | Verify public video and captions | Submit by 6 PM. Internal cutoff 8 PM. |

[Official rules](https://codegeist2026.devpost.com/rules) · Registration and submission close 23 Dec at 1:30 AM IST. Keep access available through judging, 5 Jan–3 Feb 2027. Confirm the deadline again on submission day.

## Architecture and boundaries

```mermaid
flowchart TD
  J["Jira issue panel"] --> B["Forge Bridge · current viewer"]
  B --> S["Bounded issue scan"]
  S --> G["Graph snapshot with coverage"]
  F["Practice fixture"] --> G
  G --> U["React panel"]
  U -->|protected IDs| A["Local analyze function"]
  A --> R["Candidate changes and valid order"]
  R -->|change locks| U
```

**One source of truth.** Codex publishes `src/contracts.ts`. Antigravity exports a named `LoopBreakPanel` from `src/ui/index.tsx`. The shell owns loading, refresh, errors and switching datasets. The panel owns locks, selection, comparison and reset. Both branches must be able to import the same definitions.

```ts
type Task = { id: string; label: string }
type Link = { id: string; from: string; to: string }
type Snapshot = {
  source: 'practice' | 'jira'
  rootKey: string | null
  revision: number
  nodes: Task[]
  edges: Link[]
  gaps: string[]
}
type PanelProps = { snapshot: Snapshot }
type Result = {
  status: 'acyclic' | 'solved' | 'impossible' | 'limit'
  cycle: string[]
  solutions: { removed: string[]; order: string[] }[]
}
```

- `analyze(nodes, edges, protectedIds)` accepts string IDs. `cycle` is one witness of **edge IDs**. `removed` uses edge IDs. `order` uses task IDs. Up to three equal-minimum alternatives are returned. The engine does not enumerate every cycle.
- All visible standard English Blocks links participate regardless of status. Label the result as structural. Introduce an open-only filter only after defining completed-task semantics.
- Shell increments revision on each accepted snapshot and remounts the panel by revision. Ignore stale responses. Switching datasets clears locks. Every Jira result states “Visible Blocks links only.” Show known gaps even when the solver succeeds.
- Read-only, no persistence, external requests, AI calls or paid infrastructure required beyond the authorized Jira and Forge environments. Review [platform costs](docs/TOOLS.md) before deployment.

## Recovery decisions

| Trigger | Action |
|---|---|
| Broad traversal is too slow | Reduce discovery depth and expose the boundary. Preserve full analysis for the observed sample. |
| Standard links cannot be recovered in either direction | Check site linking, permissions and raw responses on two issues. If still blocked after the first session, reconsider ReceiptGuard with Manav before changing projects. |
| Graph layout fails in the Forge iframe | Ship the accessible relationship list, lock controls and order preview. Retain the simple practice diagram. |
| One day behind | Drop animated transitions, exports, extra browsers and all bonus integrations first. Preserve live reads, locks, alternatives, limitations and clean installation. |
| Judging site lacks linking permissions | Explain setup and retain the practice flow. Demonstrate a live authorized site in the video. A sample-only build cannot pass the release gate. |

The main prize is the priority. Consider a Rovo explanation action only after installation, reproducible tests and video are secure. Keep the core deterministic. Any new scope or bonus requires a fresh installation check.
