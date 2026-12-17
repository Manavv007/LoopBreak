# Technology decisions · 17 December 2026

[Master plan](../PLAN.md) · Target ₹0 additional spend. These are selected tools and verification tasks. Installation and compatibility must be confirmed in the build PR.

## Runtime

| Choice and source | Why it fits | Cost, risk and fallback |
|---|---|---|
| [Forge Custom UI](https://developer.atlassian.com/platform/forge/extend-ui-with-custom-options/) in a [Jira issue panel](https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/) | Supports a local interactive diagram and accessible HTML list inside an issue. Omit viewportSize initially for auto-resize. | [Forge consumption pricing](https://developer.atlassian.com/platform/forge/forge-platform-pricing/) has free allowances. Check billing setup and usage in Developer Console. No guaranteed unlimited tier. |
| [Forge Bridge](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestJira/) and [view context](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/view/) | Current-user REST calls, host theme and issue context. No separate API server or token storage. | Missing permissions can reduce coverage. Limit conclusions to visible data. |
| [Node.js 24 LTS and Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/) | Use 24.22.1 or later on the supported 24.x line. Existing Node test runner preserves the current tests. | [Contest resources](https://codegeist2026.devpost.com/resources) give broader Node guidance. Use the stricter CLI requirement. Check the developer site expiry. |
| [React](https://react.dev/learn), [TypeScript](https://www.typescriptlang.org/docs/handbook/2/basic-types.html) and [Vite](https://vite.dev/guide/build.html) | Typed contracts keep two branches compatible. Local preview can run independently of Jira. Relative asset URLs work under a nested Forge resource path. | Open-source local build. Use the lockfile, typecheck separately and test built assets inside the iframe. |
| [React Flow](https://github.com/xyflow/xyflow) and [Dagre](https://github.com/dagrejs/dagre) | MIT-licensed diagram components with zoom, focus and custom labels. Dagre supplies directed graph coordinates for small flat graphs. | Use free packages, retain attribution and avoid paid example code. Dagre need not alter the edges supplied to the solver. Test reciprocal edges and self-loops. |
| [Lucide React](https://lucide.dev/guide/react) and [host theming](https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/view/) | Consistent icons and light/dark colors with no CDN. | Review [icon license](https://lucide.dev/license). Pair icons with text. Prefer native controls for simple interactions. |

## Decisions that protect the deadline

- **Dagre vs ELK.** Dagre fits the 20-issue cap. [ELK.js](https://github.com/kieler/elkjs) offers richer routing, with extra integration and layout configuration. Consider it only if real test graphs show unreadable edge crossings and the list is already complete. A custom SVG is the lightest fallback for a fixed practice diagram.
- **Keep the solver local.** The existing engine provides a deterministic witness and bounded exact search. A hosted model would add latency and cost without proving minimality. [Forge LLM billing](https://developer.atlassian.com/platform/forge/runtime-reference/forge-llms-api-pricing/) is outside the planned budget.
- **Skip database and external analytics.** The panel's state lasts for one investigation. Keep the scan and locks in memory. Collect timing locally on synthetic fixtures. Review [content permissions](https://developer.atlassian.com/platform/forge/manifest-reference/permissions/) before adding third-party libraries.
- **No premium graph dependencies.** Use [React Flow accessibility guidance](https://reactflow.dev/learn/advanced-use/accessibility) with a complete text alternative. Avoid third-party layouts or templates without a compatible license.

## Quality and delivery

| Tool | Planned proof | Cost control |
|---|---|---|
| [Node test runner](https://nodejs.org/api/test.html) + [fast-check](https://fast-check.dev/docs/introduction/) | Exhaustive small graphs plus generated cases that shrink to useful counterexamples. Save seeds. | Local, use the existing runner. |
| [Playwright](https://playwright.dev/docs/test-snapshots) + [axe](https://playwright.dev/docs/accessibility-testing) | Validate real keyboard actions, screenshots and accessibility across states. Manual review remains necessary. | Local Chromium first. Keep snapshots on the same OS and browser build. |
| [GitHub Actions](https://docs.github.com/en/actions/concepts/billing-and-usage) | Repeat checks from a clean checkout on each PR. | Standard GitHub-hosted runners are free for public repos. Use standard Linux, short retention and cancel superseded runs. |
| [Antigravity workspace rules](https://antigravity.google/docs/rules/?tab=ide) + Git | Root AGENTS.md carries shared rules into both workspaces. Markdown checkpoints survive chat resets. | Use the existing account allowance. If the quota runs out, continue from the same UI branch in a local editor. |
| [OBS Studio](https://obsproject.com/) | Free local capture of an actual installation. Record 1080p at 30 fps if the laptop sustains it, otherwise 720p with larger UI text. | Use a clean profile and synthetic tickets. Review sound and legibility before public upload. |

## Jira references for implementation review

[Get issue and permissions](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/) · [Inward and outward link semantics](https://developer.atlassian.com/cloud/jira/platform/issue-linking-model/) · [Request limits and retry guidance](https://developer.atlassian.com/cloud/jira/platform/rate-limiting/) · [App distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/)
