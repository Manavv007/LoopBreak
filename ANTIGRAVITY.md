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

- **Completed work (`src/ui/`)**:
  - `src/ui/contracts.ts` & `src/ui/shims.d.ts`: Typed `PLAN.md` contracts (`Task`, `Link`, `Snapshot`, `PanelProps`, `Result`, `Solution`) and ambient module declarations for `../core.mjs` and `../sample.mjs` pending Codex's `src/contracts.ts` and root build checkpoint.
  - `src/ui/model.ts` & `src/ui/model.test.mjs`: Pure view-model transformations (deterministic lock normalization, sorted removed-ID candidate identity, witness chain formatting, parallel/reciprocal/self-loop edge classification, scoped result copy, polite live-region announcements).
  - `src/ui/layout.ts`: Deterministic `@dagrejs/dagre` layout (`LR` for `>= 840 px`, `TB` for `< 840 px`) computed once per snapshot revision and width bucket while excluding self-loops from Dagre rank assignment and preserving original edge directions.
  - `src/ui/DependencyGraph.tsx`: Controlled `@xyflow/react` diagram with read-only `TaskNode`, `DependencyEdge` (curved back-edges, parallel/reciprocal lane offsets, explicit self-loops, arrowheads, semantic states), Fit/Zoom controls, attribution retained, and scroll-hijack disabled (`zoomOnScroll={false}`, `panOnScroll={false}`).
  - `src/ui/RelationshipList.tsx`: Accessible native checkbox protection controls, full wrapped titles with always-visible endpoint keys, and cross-highlighting with the diagram.
  - `src/ui/Alternatives.tsx`: Equal-minimum radio options (up to 3), Simulation execution-order preview with `Restore original view` and `Reset`, direct `Unlock` buttons in protected-loop state, acyclic sequence view, and search-limit guidance.
  - `src/ui/index.tsx` & `src/ui/panel.css`: Named `LoopBreakPanel` export with revision-scoped state reset, Atlassian Design System tokens + light/dark fallbacks, `@container` responsive breakpoints (`>= 840`, `520–839`, `320–519 px`), focus preservation across conditional transitions and resizes, and `prefers-reduced-motion` support.
- **Completed checks (verified after final edits)**:
  - `node --test test/core.test.mjs src/ui/model.test.mjs`: **9/9 passed** (5 core solver tests + 4 UI model tests).
  - External verification harness (`scratch/ui-harness/`, outside repo to keep root lockfile untouched):
    - `tsc --noEmit` (strict TypeScript): **0 errors**.
    - `vite build` (`vite 6.4.6`, React 19, `@xyflow/react` 12.6, `@dagrejs/dagre` 1.1.4, `lucide-react` 0.511): **succeeded**.
    - Playwright Chromium `160.0.8195.19` E2E + `@axe-core/playwright`: **0 critical/serious/moderate violations** across Practice initial (`1024 px`), Preview simulation (`1024 px`), Protected triangle impossible state (`1024 px`), Dark mode (`1024 px`), Jira acyclic with coverage gaps (`1024 px`), 4-self-loop limit (`1024 px`), and Narrow (`320 px`); verified zero console/page errors, XSS markup escaping, revision-bump reset, resize focus stability across `1024`/`768`/`480`/`320 px`, and `<= 1 px` horizontal overflow including `200%` zoom (`512 px` width).
    - Visual inspection of 7 fixed-size screenshots (`01-practice-initial.png` through `07-narrow-320.png`).
  - **What automated checks do not cover**: Live Forge iframe rendering, `view.theme.enable()` host token injection inside a real Jira Cloud site, and live `scanJira` snapshots (pending Codex's shared build checkpoint & Forge shell).
- **Blockers & dependency requests for Codex**:
  - Pending shared build checkpoint on `main`: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.*`, `src/contracts.ts`, and `src/core.d.ts` (or `allowJs` typed wrapper).
  - Requested runtime packages for `src/ui/`: `react@^19.0.0`, `react-dom@^19.0.0`, `@xyflow/react@^12.6.0`, `@dagrejs/dagre@^1.1.4`, `lucide-react@^0.511.0` (plus dev types `@types/react`, `@types/react-dom`, `playwright`, `@axe-core/playwright`).
- **Resume point / Next actions**:
  1. Wait for Codex to merge the shared package shell and `src/contracts.ts` into `main` (and open/merge PR for `antigravity/ui` after shell lands per `AGENTS.md` order: shell first, UI second).
  2. Merge `main` into `antigravity/ui`, replace `src/ui/contracts.ts` types with re-export from `../contracts` (and drop `shims.d.ts` if Codex provides `src/core.d.ts`), and run `npm ci`, `npm test`, `npm run typecheck`, `npm run build`, and `npm run test:e2e`.
  3. Rehearse inside the Forge Jira issue panel with Codex and attach final synthetic screenshots / walkthrough video to the PR.
