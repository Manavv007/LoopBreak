# Codex implementation plan

Branch codex/forge. Own src/core.mjs, src/sample.mjs, tests, the Jira adapter, package config, Forge manifest and integration guide.

- [x] Define the shared solver interface.
- [x] Implement the bounded solver and publish fixtures.
- [ ] Add the Forge issue-panel manifest and browser build.
- [ ] Use Forge Bridge to read current-user context and issue links. Deduplicate by link ID, orient standard Blocks links and limit discovery to four hops and 20 visible issues.
- [ ] Merge the UI and run the live test on an authorized Jira development site.
- [ ] Validate the production install link and prepare submission assets.
