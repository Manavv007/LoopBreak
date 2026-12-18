# Antigravity · Interaction design and frontend delivery

[Master plan](PLAN.md) · [Tool rationale](docs/TOOLS.md) · [Team rules](AGENTS.md)

**Existing branch** `antigravity/ui` · **Own** `src/ui/**`, UI tests colocated there, and this file. Publish a pull request to main with an interaction recording, keyboard walkthrough and screenshot evidence.

## Start here

> Read AGENTS.md, PLAN.md and ANTIGRAVITY.md. Switch to the existing antigravity/ui branch and merge main. Inspect src/sample.mjs and src/core.mjs. Build the one-change → two-change → protected-cycle interaction using the real analyze function. Own src/ui/ and your plan. Coordinate dependencies with Codex. Record what you tested and open a PR.

First run `node --test test/core.test.mjs`. While the shared shell is pending, sketch the three states and build typed view helpers from the sample. Use a temporary preview outside the repo if needed. When the package checkpoint lands, merge main and use npm ci. Flag missing dependencies to Codex. Maintain one lockfile.

## A1 · Design the decision before decorating the graph

The person using this panel is already looking at a Jira issue. Keep the current task, the question and the next action visible together. Start in the actual issue context, with **Try example** available in the shell. At every width show the source and scope.

| Region | Content | Behavior |
|---|---|---|
| Shell, owned by Codex | Root key or Practice, visible issue count, source switch, refresh | Refresh or switching graphs resets simulation state. |
| Result summary | “1 dependency to revisit” or “2 dependencies to revisit” | State which relationship changed the answer. A single quiet live region announces updates. |
| Diagram | Fixed node positions, visible arrowheads, short keys, accessible task names | Emphasize the current witness and selected changes. Keep unaffected reporting task E visible. |
| Relationships | Each row reads “Checkout screen blocks Finalize checkout fields” | Native checkbox or toggle protects one link. Show both endpoint keys even when titles wrap. |
| Options | Up to three equal-minimum alternatives | Select a candidate to preview. Show precisely which links would change. |
| Preview | Proposed changes and one valid order | Label it “Simulation”. Restore the original view without losing locks. Reset clears everything. |

### Layout constraints to test

- **≥ 840 px** · Diagram left, 300–340 px decision column right. Show the affected relationships above the fold. Keep a dedicated button to fit the graph.
- **520–839 px** · Summary, graph, selected option, then relationship list. Stack controls before labels truncate. Give the graph an explicit measured height.
- **320–519 px** · Default to the relationship list with an optional expandable graph. Use wrapping keys and full names. Avoid a tiny compressed diagram or two nested scroll regions.
- Test at 320, 480, 768 and 1,024 CSS px, 200% zoom, light and dark themes. Host resizing should never move keyboard focus.

### Visual system

Use Atlassian theme tokens with local fallbacks. Use one text family from the host, a 4/8/12/16/24 px spacing scale, 14 px body text and a compact 20–24 px result. Prefer native buttons, checkboxes and radio groups. Reserve saturated colors for meaning.

| Meaning | Color role | Second cue |
|---|---|---|
| Current task | Brand | Bold key and “Current” |
| Circular path | Danger | Solid arrow and “In loop” |
| Protected link | Neutral strong | Lock icon plus checked control |
| Proposed removal | Warning | Dashed stroke and “Would relax” |
| Valid preview | Success | Ordered task list and text confirmation |
| Missing evidence | Warning | Persistent scope message above the result |

Keep plain text readable at 4.5:1, focus indicators visible, controls comfortably sized and motion optional. Use Lucide icons from local named imports. Avoid relying on hover, color or graph gestures to complete the task.

## A2 · Implementation contract

Named export `LoopBreakPanel` in `src/ui/index.tsx` receives `{ snapshot }` as specified in PLAN.md. The shell supplies the source, revision, nodes, edges and gaps. Import the existing analyze function directly. Keep DOM rendering and solver calls independent of Forge Bridge.

| File suggestion | Job |
|---|---|
| index.tsx | Compose panel, derive analysis, announce changes and restore defaults |
| DependencyGraph.tsx | Controlled React Flow diagram with Dagre coordinates and custom edge states |
| RelationshipList.tsx | Keyboard-accessible protection controls shared by graph and list |
| Alternatives.tsx | Candidate selector, removed links and ordered preview |
| model.ts | Pure transformations for IDs, ordering, selection and display copy |
| panel.css | Themed tokens, responsive container queries, focus and reduced motion |

**State discipline**

1. Derive analysis from snapshot and sorted protected IDs. Recalculate only on graph or lock changes. Hover, pan and candidate selection must not retrigger analysis.
2. Candidate identity is a sorted list of removed edge IDs. Reset selection and exit preview when a lock changes. Never keep a stale index after recalculation.
3. Layout the original graph once per revision and meaningful width change. Use Dagre only for coordinates. Render original arrow directions even if the layout engine internally reverses edges to handle cycles. Offset parallel and reciprocal links. Show self-loops explicitly.
4. Disable connection creation, deletion and node dragging. Keep attribution. Provide fit and zoom controls. Test keyboard navigation and avoid scroll capture by the iframe.
5. The solver's cycle is one witness. Do not infer a total loop count from it. Use the optional full cyclic-edge helper only when Codex has published it. Show the witness as a readable path in all cases.

## A3 · State and copy tests

| Input | Expected user experience |
|---|---|
| Practice, no locks | First proposal relaxes AB. Preview includes every task once and B before C and D. |
| Lock AB | Result changes to two. AB remains visibly protected across every option. |
| Also lock BC and CA | “These protected links form a loop.” Read the actual witness. Permit unlocking any relationship. |
| Acyclic chain | “No loop found in visible links.” Show one order and hide redundant removal controls. |
| Four independent self-loops | “Search limit reached.” Explain the three-change bound and suggest a smaller starting scope. |
| Known coverage gap | Show the reason beside the result even if the observed graph is acyclic. Use “within visible links” for minimum claims. |
| Zero matching links | Explain supported Blocks links. Provide a path to Practice. |
| Very long summaries, markup, repeated titles | Escape content, preserve unique keys and keep controls reachable. |
| Changed revision while previewing | Clear old IDs, options and selections. Verify no prior issue names remain visible. |

## A4 · Evidence required for handoff

- [x] Keyboard-only scripted flow from practice to protect, compare, preview, reset. Check focus after each conditional region disappears.
- [x] Playwright interactions using accessible roles and labels. Capture fixed-size screenshots with animations disabled after graph layout settles. Include narrow, dark, incomplete and impossible states.
- [x] Run axe on initial and expanded states. Manually check labels, focus order, zoom and graph alternatives. Document anything automated checks miss.
- [ ] Rehearse inside Jira with Codex. If iframe layout fails, prioritize the complete relationship list and simulation flow.
- [ ] Attach synthetic screenshots or a short video to the PR. Document install commands, commit, browser, tested sizes and any untested state. Keep real Jira data out of public screenshots.

## Progress and verification log

### Phase 2 · Visual hierarchy, `cyclicEdgeIds` integration, and interactive graph polish

- **Key design & engineering improvements (`src/ui/`)**:
  - **Full cycle classification (`src/ui/index.tsx`, `src/ui/model.ts`)**: Connected `cyclicEdgeIds(nodes, edges, removedIds)` from `../core.mjs` so both overlapping loops (`AB, BC, CA, BD, DA`) highlight accurately on the original graph, and recomputes remaining circular links during simulation preview so resolved graphs clear all loop-red edges (`0 loops remaining`).
  - **Legible nodes & adaptive graph space (`src/ui/layout.ts`, `src/ui/DependencyGraph.tsx`)**: Switched to `TB` layout under `1120 px` (or compact side-by-side) and `LR` at `>= 1120 px` or in **Expand** mode; sized `.lb-graph-canvas` dynamically from Dagre layout bounds; added `fitBounds` framing for self-loops and back-edges; separated backward-edge lanes (`C → A` / `D → A`) and directed parallel edges; and placed edge pills at `z-index: 20` above SVG paths.
  - **Node inspection & expandable canvas (`src/ui/DependencyGraph.tsx`)**: Clicking a task node (or pressing Enter/Space) opens a docked **Node Inspector** showing incoming blockers and outgoing dependents while highlighting the 1-hop neighborhood and dimming unrelated elements; `Escape` or `Clear` restores the full graph. Added an `Expand` / `Compact` toggle in the diagram toolbar.
  - **Before/After decision clarity & reduced density (`src/ui/Alternatives.tsx`, `src/ui/RelationshipList.tsx`, `src/ui/panel.css`)**: Added mathematically derived graph metrics (`In loops`, `Circular links`, `Ready to start` from 0-incoming-edge count), an inline `Current -> After relaxing` comparison strip, and consolidated the right-hand rail into one hairline-divided shell with Linear/Vercel/Atlassian surface contrast.
- **Verified checks (run on root repo after final edits)**:
  - `npm run typecheck` (`tsc --noEmit`): **0 errors**.
  - `npm test` (`node --test test/*.test.mjs src/ui/model.test.mjs`): **23/23 passed** (19 core/Jira/oracle/cycle tests + 4 UI model tests).
  - `npm run build` (`vite build`): **succeeded**.
  - `npm run test:e2e` (`playwright test`): **3/3 passed** (`shell.spec.ts` 320 px + axe; `embedded.spec.ts` 5-issue scan, local lock transitions `1 -> 2 -> loop`, and stale response discard).
  - Additional Phase 2 Playwright + `@axe-core/playwright` verification against the integrated Vite app + `@forge/bridge` fixture: **passed with 0 critical/serious/moderate axe violations** across `320 px`, `480 px`, `768 px`, `1024 px`, and `1440 px` (zero horizontal overflow), dark mode, `prefers-reduced-motion: reduce`, node click + `Escape` inspection, expand/collapse mode, `0` red edges on simulation preview, `AB` lock -> `2` changes -> Option 2, mandatory triangle -> Unlock -> Reset, incomplete Jira `403` coverage warning, and parallel + reciprocal + self-loop graph rendering.
- **Remaining limitations**:
  - Live Atlassian Forge Cloud deployment and interactive Jira Cloud issue-panel iframe testing (including live Jira `view.theme.enable()` host tokens) remain pending owner account setup and installation rehearsal with Codex.
- **Resume point / Next actions**:
  1. Codex creates/reviews the Phase 2 PR from `antigravity/ui` to `main`.
  2. Rehearse inside a live Jira Cloud site once Forge deployment is ready and capture final walkthrough evidence.
