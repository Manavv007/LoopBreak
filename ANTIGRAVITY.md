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

### Phase 3 · Obstacle-aware orthogonal routing, low-scroll IA, and natural-language decision UX

- **Key design & engineering improvements (`src/ui/`)**:
  - **Obstacle-aware orthogonal rounded-corner router (`src/ui/router.ts`, `src/ui/router.test.mjs`)**: Zero-dependency deterministic A\* router on a sparse Hanan grid with padded obstacle rectangles, per-face port distribution, turn penalties, lane-reuse penalties so returning edges (`C → A`, `D → A`) occupy separate outer corridors, quadratic-Bezier rounded corners, collision-scored label placement, and exact `visualBounds` framing via `fitBounds`. Eliminated the `C → A` crossing through `Integration test plan` (`D`) seen in the live Jira Cloud Forge iframe.
  - **Low-scroll information architecture (`src/ui/index.tsx`, `src/ui/panel.css`)**: Removed the redundant outer grey wrapper around inner cards; placed the summary bar (`Affected tasks`, `Circular links`, `Tasks ready` with explicit units) and primary recommendation + `Preview simulation` above the diagram at `< 840 px` Jira iframe widths so users immediately see what is wrong, what to reconsider, and what happens without scrolling. Side-by-side layout remains at `>= 840 px`.
  - **Natural-language recommendation & simulation UX (`src/ui/Alternatives.tsx`)**: Replaced technical terms (`Sample loop witness` → `Example dependency loop`, `Relax 1 link` → `Reconsider 1 dependency`, `5 in loops` → `5 circular links`), omitted the meaningless radio selector when only one optimal solution exists, added a verified plain-language explanation of why the recommendation works, highlighted `Can start now` tasks on simulation preview with explicit `Simulation resolved` confirmation and `Read-only · Jira is not changed` notice.
  - **Collapsible relationship protection (`src/ui/RelationshipList.tsx`)**: Added an accessible `<button aria-expanded aria-controls>` toggle header showing total and live protected-link counts (`0 protected`, `1 protected`, etc.) plus an inline `Clear locks` shortcut when locks are active. Starts expanded so existing E2E lock assertions remain directly operable.
- **Verified checks (run on root repo after final edits)**:
  - `npm run typecheck` (`tsc --noEmit`): **0 errors**.
  - `npm test` (`node --test test/*.test.mjs src/ui/model.test.mjs`): **28/28 passed**.
  - `node --test src/ui/router.test.mjs`: **4/4 passed** (0 unrelated node intersections across Practice TB/LR, parallel/reciprocal/self-loop TB/LR, dense 20-task ring with cross-links TB/LR, and single task).
  - `npm run build` (`vite build`): **succeeded**.
  - `npm run test:e2e` (`playwright test`): **4/4 passed** (`shell.spec.ts` + all 3 `embedded.spec.ts` tests including partial-neighbor 403 coverage).
  - Phase 3 Playwright + `@axe-core/playwright` verification (`verify-phase3.mjs`): **passed with 0 critical/serious/moderate axe violations** across all 9 container widths (`320`, `480`, `600`, `720`, `768`, `800`, `840`, `1024`, `1440 px`, zero horizontal overflow), single-option no-radio check, collapsible relationship toggle, locked `AB` -> 3 radio options + `1 protected`, impossible triangle -> `Reset all locks`, `Simulation resolved` with 0 `.is-cycle` edges, dark mode, `prefers-reduced-motion: reduce`, `200%` zoom (`512 px`), single-task Jira fixture, 20-task hub Jira fixture, and parallel/reciprocal/self-loop Jira fixture.
- **Remaining limitations**:
  - Updated Phase 3 bundle should be redeployed (`npm run build && forge deploy`) and spot-checked inside the live Jira Cloud Forge iframe after Codex merges this branch into `main`.
  - No new root dependencies were introduced (orthogonal routing uses pure TypeScript in `src/ui/router.ts`).
- **Resume point / Next actions**:
  1. Codex reviews and merges Phase 3 PR from `antigravity/ui` into `main`.
  2. Redeploy to Jira Cloud and capture final demo walkthrough evidence.
