# Antigravity interface plan

Open the LoopBreak repository in Antigravity and give it this instruction.

> Read PLAN.md and ANTIGRAVITY.md. Branch from main into antigravity/ui in a separate checkout. Build the LoopBreak interface in src/ui/ using the exports of src/core.mjs and src/sample.mjs. Use sample data to develop independently. Document how Codex should mount your UI and pass in a live graph. Update this plan with completed work and open a pull request to main.

## Acceptance criteria
- [ ] Show readable tasks and directional links. Highlight the cycle.
- [ ] Let a user protect and unprotect individual links by keyboard or pointer.
- [ ] Compare simulated removals and resulting task order without editing Jira.
- [ ] Show clear states for acyclic graphs, impossible constraints, solver limits and incomplete scans.
- [ ] Walk through the sample from one change to two, then lock all cycle links.
- [ ] Work in a narrow Jira panel. Use text as well as color to communicate states.

Own src/ui/ and this plan. Coordinate any package or shared interface changes in the PR. Keep the bundled example visibly distinct from a live Jira scan.
