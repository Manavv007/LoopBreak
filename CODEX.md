# Codex · Engineering and integration

[Master plan and types](PLAN.md) · [Tools](docs/TOOLS.md) · [Release](docs/RELEASE.md)

**Branch** `codex/forge` · **Own** root build files, manifest, shell, contracts, engine, Jira adapter, CI, integration tests and release guide. Antigravity owns `src/ui/` including its component tests. Merge shared build files first so the UI branch can consume them.

## Current handoff

- [x] Sample, solver and five Node tests on main.
- [x] Integrated `scanJira(requestJira, rootKey)`. It scans in batches of three, matches English descriptions and returns nodes, edges and gaps.
- [ ] Production distribution and independent installation. Development installation succeeded.

## C1 · First 90 minutes

| Minutes | Action | Proof or fallback |
|---|---|---|
| 0–15 | Confirm Node 24.22.1+ on the 24.x line, Forge CLI login, authorized development site, issue linking and site permissions. Check existing registration before creating one. | Capture versions and site capability, excluding credentials. If provisioning stalls, continue with mocks. |
| 15–35 | Create the shared Vite shell with React and strict TypeScript. Keep the working .mjs engine. Add typed declarations or a checked wrapper matching PLAN.md. | Commit package.json, npm lockfile, tsconfig, minimal shell and sample preview. Publish this checkpoint for Antigravity first. |
| 35–55 | Build the Forge resource, register the app once on the owner's account, lint, deploy development and install. | A real issue panel displays its current issue key. An app ID must come from Forge registration. |
| 55–75 | Create A blocks B. Read each endpoint. Confirm one normalized A → B link with a stable ID, from either starting issue. | Verify an unrelated link is excluded. If direction differs, inspect both endpoint labels before adapting. |
| 75–90 | Add C and D with B → C, C → A, B → D and D → A. | Five edges. Verify AB alone breaks both loops, then protect AB. Capture a redacted run. |

### Shared build checkpoint

- Runtime packages: React, React DOM, @forge/bridge, @xyflow/react, @dagrejs/dagre and lucide-react. Include only imported packages. Dev tools: TypeScript, React types, Vite React plugin, Vite, fast-check, Playwright and @axe-core/playwright. Pin compatible releases via a committed lockfile. Agree on any needed layout types.
- Provide `npm run dev` for practice mode, `npm test` for Node tests, `npm run typecheck`, `npm run build` and `npm run test:e2e`. These are planned scripts. Until this lands use `node --test test/core.test.mjs`.
- Use Vite base `./`, output `dist/` and a root index.html. Verify a production build served below a nested path, including fonts, CSS and icons. Keep Bridge initialization out of standalone practice mode. Live failure must offer an explicit Practice button.
- Build a separate integration PR after the shared checkpoint. Until the UI export lands, the shell can render an internal text diagnostic outside src/ui/. Replace it at integration. Never rely on a second agent's uncommitted files.

## C2 · Forge boundary and read policy

| Manifest item | Requirement |
|---|---|
| Module | `jira:issuePanel`, stable key, LoopBreak title and local resource. Start with automatic height. |
| Resource | Static build directory containing index.html. No remote backend. |
| Jira scope | `read:jira-work` only. Current-user calls through @forge/bridge. |
| Security | Bundle assets locally. Inspect actual CSP violations before enabling any additional content permission. Keep scripts local and avoid unsafe evaluation. |
| Context | Read `view.getContext()` and validate `extension.issue.key`. Enable `view.theme.enable()` in the Forge shell. Context identifies a starting issue. Jira enforces access. |

Fetch `GET /rest/api/3/issue/{encodedKey}?fields=summary,issuelinks`. Preserve each Jira link ID. Outward “blocks” means current → other. Inward “is blocked by” means other → current. Check parallel links by ID. If descriptions are customized, show the supported relation and avoid guessing direction. A site may silently omit restricted links.

1. Start breadth-first at depth zero. Discover both directions, including the fourth hop. Cap scheduling at 20 unique issue keys. Keep known links among already scheduled nodes at the boundary.
2. Test sequential latency first. If measured latency is poor, fetch at most three per batch with a level barrier. Keep stable ordering and deduplicate before scheduling.
3. Preserve HTTP status categories. Root failure shows a retryable panel error. Linked 403/404 yields a generic coverage gap, with no hidden titles. Treat a missing link field differently from an empty array.
4. On 429 respect Retry-After. Retry an idempotent read once only if the delay fits the time budget. Otherwise show retry guidance. Cap retries on 5xx and never spin on permission errors.
5. Snapshot requests carry a generation number. Stop scheduling stale work after source change. Check generation again before committing success or error. A refresh discards obsolete locks.
6. Keep visible labels as escaped text. Avoid raw response logs, credentials, local storage and arbitrary HTML. Exercise a summary containing markup in a fixture.

## C3 · Correctness before optimization

The current engine finds a directed cycle by DFS, tests compulsory edges separately and branches on removable links in the witness. Every solution must remove at least one of those links. Increasing depth establishes minimality once all smaller depths have been exhausted. Stop after three tied answers, depth three or 4,000 inspected states. Distinguish “limit” from a proven mandatory cycle.

**Independent oracle** · For each permutation of task IDs, count links running backward or to self. Reject orders violating protected links. The smallest remaining count is the reference minimum. This uses an independent method from the solver.

| Corpus | Expected property |
|---|---|
| Every 3-node directed graph with self-links, each pair absent, flexible or protected | 3⁹ = 19,683 cases. Compare statuses and minimum cardinality. |
| Every 4-node directed graph without self-links, absent or flexible | 2¹² = 4,096 cases. Validate every returned order and removal set. |
| Seeded fast-check graphs, up to 6 nodes | Include isolated nodes, parallel edges and shuffled arrays. Save failing seed, path and minimized case. |
| Hard cases | Four independent loops → limit. Mandatory self-loop → impossible. Duplicate IDs or missing endpoints → explicit input error. |

- [x] Commit the oracle test. Verify every solution contains all nodes once, orders every retained edge forward and removes only existing unlocked edges. Verify input immutability.
- [x] Add scanner tests for reverse discovery, duplicate observations, missing fields, inaccessible targets, boundary nodes, HTTP failure, stale responses and renamed issue keys.
- [x] Add a pure helper to classify edges belonging to any cycle for UI highlighting. A link u → v is cyclic if v can reach u. At this scale a traversal per edge is acceptable. Publish its API before the UI depends on it. Until then highlight the witness only.

## C4 · Integration and evidence

- [ ] Connect `LoopBreakPanel` to snapshot data. Confirm locks make zero Jira requests. Capture network counts on a cold scan and after three lock changes.
- [x] GitHub Actions on pull requests, read-only contents permission. Clean npm install from lock, Node tests, typecheck, production build, Chromium smoke and accessibility checks. Use synthetic data only. Keep account-bound Forge deployment manual.
- [x] Time 30 repeated local solves per named case after warm-up. Record median, p95, device and graph size. Separate request latency. Target p95 below 500 ms on supported examples. Move computation to a bundled worker only if measurements warrant it and CSP permits it.
- [ ] Test fresh installation and fill [the release evidence table](docs/RELEASE.md). Record exact commit, commands, failures, remaining risks and next action here.


## 17 December · implementation checkpoint

- Shared build 2be49f4 on main. React 18.3 matches the current Atlaskit peer requirements. The shell loads the named LoopBreakPanel export from src/ui/index.tsx when present. A plain diagnostic panel supports the solver until UI integration.
- Clean npm install from lock, typecheck and production build passed. 15 Node tests passed, including 23,779 exhaustive ordering checks and 200 generated cases. Seven scanner tests use mocked HTTP responses.
- Chromium standalone preview passed a 320 px width check and axe scan. Repeat on the merged UI and inside Jira.
- Forge CLI installed in the isolated build environment. No authenticated Forge account or registered app ID was available. Full lint, live two-way link test and independent installation remain pending.

**Resume point** · Follow README.md on the owner's workstation. Review the UI PR and rerun the release checks against the combined revision.

## Performance and coverage checkpoint

For the interface, import `cyclicEdgeIds(nodes, edges, removedIds = [])` from src/core.mjs. It returns the IDs of all retained links participating in any directed loop, in input order. For a preview pass the selected solution's removed IDs. Protected links stay in the graph. Use analyze().cycle for a single witness or protected-loop explanation.

17 Dec · Node 24.24.0, Linux x64, AMD EPYC 9V74. Run `node scripts/benchmark.mjs`. Median and nearest-rank p95 from 30 timed iterations after 20 warm-ups. Each iteration runs analyze and classifies cycle links for the first preview, or the original graph if no preview is available. This excludes rendering and Jira latency.

| Synthetic graph | Nodes / links | Result | Median ms | p95 ms |
|---|---|---|---:|---:|
| Practice | 5 / 6 | Solved | 0.121 | 0.257 |
| Shared link locked | 5 / 6 | Solved | 0.028 | 0.225 |
| Mandatory loop | 5 / 6 | Impossible | 0.017 | 0.043 |
| Chain | 20 / 19 | Acyclic | 0.022 | 0.079 |
| Ring | 20 / 20 | Solved | 0.064 | 0.176 |
| All distinct directed pairs | 20 / 380 | Search limit | 1.757 | 3.074 |

19 Node tests and three Playwright checks passed locally. The embedded test uses a test-only Vite alias and synthetic responses. Five GETs loaded five issues, three protection changes caused zero additional reads in the diagnostic panel, and an explicit rescan made five new reads. Switching to practice discarded the delayed live result. Repeat lock-count assertions with the final UI controls and verify inside Forge before release.

## Scanner reliability · 17 December

Based on bf1e3a0 with the integrated React panel. Batches of three retain breadth-first discovery order. A 15-second scan budget bounds waiting after issue context is available. A timed-out Bridge call may finish in the background. Its late result is ignored.

Run node scripts/scan-benchmark.mjs to repeat the 20-issue star fixture with 25 ms simulated latency per read. Five local trials had a median of 510 ms before batching and 205 ms after. Each scan used 20 reads. This measures synthetic network scheduling, not production Jira latency.

npm run typecheck, npm test (28 tests) and npm run test:e2e (4 Chromium checks including production build) passed locally. The integrated controls triggered no extra reads after three lock actions in the mock iframe. A restricted root supports retry and a missing neighbor leaves a scoped result.

Next check the refined UI against the same embedded suite. The Forge registration and real Jira tests still require the owner's authenticated environment.

## Phase 3 integration · 19 December

Base d0501fe on top of cf910c8. The embedded shell reuses Jira’s panel heading, fixes singular counts and offers a retry if the Bridge import or context stalls. The startup timer starts only after JavaScript loads. DNS failures before the iframe loads still need browser or network troubleshooting.

The default test command includes the UI routing suite. The embedded test exercises preview, restore, protection and the no-extra-reads invariant. A stalled import test checks retry, stale-read suppression and singular copy.

Local verification on Node 24.24.0 passed typechecking, 32 Node tests, the Vite production build and five Chromium tests including axe on the narrow standalone view. Chromium came from a temporary test installation outside the repository. No runtime dependencies, scopes or app ID changed.

Next deploy this revision to development and repeat the live walkthrough from docs/RELEASE.md before any production release.

## Phase 4 · Explain the minimum and its impact

Base 7cb7d71. After the Phase 3 UI handoff, this integration updates the panel and its tests together. For each proposed change, follow a retained return path to prove why keeping that link would leave a cycle. Show at most two distinct example paths for a single shared link. The examples do not enumerate all cycles.

Compare dependency rounds before and after each candidate to distinguish existing roots, newly ready tasks and work that can proceed later. Keep summaries local and omit titles. The production manifest, solver bounds and scanner are unchanged.

Local verification passed typechecking, 38 Node tests and 7 Chromium tests including the production build, a simulated Forge context, clipboard denial, partial coverage, and accessibility checks. The earlier live Jira rehearsal established the one-change, two-change and protected-loop sequence. Repeat the new walkthrough on development after merge, including the real iframe clipboard behavior, before production distribution.

## Distribution documents · 19 December

Production deployment reported successful on the build following ffaccd7. Checked the read scope, Jira fields, in-memory analysis and user-triggered clipboard path. Verified GitHub Issues offers New issue on the public repository. The owner should review the proposed terms and privacy disclosures before merging and using the main-branch URLs for external distribution. No runtime changes.
