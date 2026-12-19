# Release and judge rehearsal

[Master plan](../PLAN.md) · [Contest rules](https://codegeist2026.devpost.com/rules) · [Distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/)

## Installation rehearsal

1. Confirm supported Node and Forge CLI versions, an owner-authorized account and a Jira test site. Register the app once if needed. The app ID must identify the intended owner and project.
2. From a clean checkout of the release commit, run the build and verification commands in CODEX.md before deploying. Run forge lint. Deploy development and test on a linked issue.
3. Run `forge deploy -e production`. In Developer Console select Distribution, enable sharing outside the organization for the judges, select Jira and copy the installation link. Keep this app unlicensed and out of Marketplace listing review because those settings prevent link sharing.
4. Have an authorized installer open the link on an independent site. Confirm only the expected read scope, then try an ordinary viewer. Record the actual menu path, consent screens and steps. A development tunnel must be unnecessary.
5. Rehearse the following instructions from scratch and replace draft wording with verified labels. If an independent installation is blocked, document the reason and mark it pending.

## Judge walkthrough

1. Open a Jira issue and choose **View app actions → LoopBreak**. Select **Try example**.
2. Expand **See two loops that share this dependency**. Both A → B → C → A and A → B → D → A use A → B.
3. Choose **Preview simulation**. B becomes ready. C and D can follow in parallel. A and E can follow them. E is downstream of a loop but never part of one. Groups describe one possible sequence based on visible links, with no duration estimates.
4. Choose **Copy summary** to copy a key-only plan. If clipboard access is unavailable, select the text and copy manually. Review issue keys before sharing. Nothing is posted to Jira.
5. Choose **Restore original view**. Expand **Protect relationships** below the map and check A → B. Compare the two-change options. Protect B → C and C → A as well to see the protected loop. Choose **Reset all locks**.

For a live test, create five ordinary issues on a test project with issue linking enabled. The person seeding the example needs permission to create and link issues. Use real generated keys for the following aliases. Choose **blocks** from the left-hand issue.

| Alias | Summary | Blocks |
|---|---|---|
| A | Checkout screen | B |
| B | Finalize checkout fields | C and D |
| C | Payments API | A and E |
| D | Integration test plan | A |
| E | Payment reporting | — |

Open A and choose the live scan. Confirm five visible issues, six unique links and the minimum of one. Protect A → B and confirm two. Preview one alternative. The Jira relationships should still match all six originals. For a negative control, create an isolated issue or a simple chain.

## Diagnose a stalled panel

If Jira shows only grey placeholders, open browser Network tools, refresh the issue and filter for `cdn.prod.atlassian-dev.net`. For a name resolution error, compare the exact failed hostname using `nslookup HOSTNAME` and an approved independent resolver. Share only the hostname and error with support. Avoid sharing the full context URL. See [Forge DNS troubleshooting](https://community.developer.atlassian.com/t/forge-app-won-t-load-how-to-spot-and-fix-a-dns-issue/104920).

Once the LoopBreak header renders, a separate 15-second timer guards bridge startup and issue context. The scan then has its own 15-second budget. Choose **Refresh Jira** to retry or **Try example** to work offline with sample data after the bundle loads.

## Acceptance matrix

| Scenario | Required result |
|---|---|
| Shared link unlocked, locked, reset | Minimum 1, 2, 1. No extra Jira calls while toggling. |
| Fully protected triangle | Identify a locked witness. No proposal to relax protected work. |
| Two disjoint triangles in a fixture | Two changes overall, one per triangle. |
| Four independent self-loops | Limit warning. No unsupported impossibility claim. |
| Missing links field, read failure or scan cutoff | Visible gap with scope warning. A clean observed graph cannot certify the whole site. |
| Different issue loaded before first response returns | Only the newest snapshot may render. |
| No English Blocks links | Helpful empty state and practice access. |
| Narrow keyboard and dark theme | Full flow operable in the text list with visible focus. |

## Evidence ledger

Fill each row with a date, commit, environment, actual result and a link to redacted evidence. Pending rows are open work.

| Evidence | Status |
|---|---|
| Solver smoke tests | 5/5 passed on planning baseline 15fcfc7 |
| Independent small-graph comparison | 23,779 passed on planning baseline. Reproducible via test/oracle.test.mjs. |
| Jira adapter fixtures and live direction check | Fixtures passed. Live verification pending |
| UI keyboard, axe, screenshots and constrained width | Pending |
| Local solver timing and Jira request counts | See [benchmark and browser evidence](../CODEX.md#performance-and-coverage-checkpoint). Live counts pending |
| Fresh production installation | Pending |
| Public English YouTube link and Devpost receipt | Pending |

**Impact check.** Time a manual review and a LoopBreak review on matched puzzles with known answers. Alternate order across cases to reduce practice effects. Capture completion time, number of links chosen, protected-link violations and whether any loops remain. Identify self-testing as such. If time is short, show solver correctness and leave productivity claims out.

## Recording and submission · IST

| Video | Screen and narration |
|---|---|
| 0:00–0:25 | Open a real Jira issue. Name the checkout team and explain why both chains are stuck. |
| 0:25–1:00 | Scan live. Point out the shared dependency and the reporting task outside the loops. |
| 1:00–1:45 | Preview one change, then protect it. Let the viewer see the minimum rise to two. |
| 1:45–2:25 | Pick a different option and show the resulting execution order. Explain the engineering tradeoff. |
| 2:25–2:55 | Lock a complete triangle and show why the team must renegotiate. |
| 2:55–3:30 | Show a coverage limitation, verified test results and the repeatable practice path. |

- [ ] 21 Dec · Freeze features at noon. Record English footage with authorized assets and synthetic issues. Rehearse setup without developer credentials.
- [ ] 22 Dec noon · Verify public YouTube playback while signed out. Keep the video under five minutes.
- [ ] 22 Dec 2 PM · Select Apps for Software Teams. Explain the Forge module, permissions, limits, evidence, setup and optional bonus eligibility. Provide installation and video links in Devpost.
- [ ] 22 Dec 4 PM · Re-open both links independently and confirm registration. Verify the final installation matches the video.
- [ ] 22 Dec 6 PM · Submit and retain the receipt. Internal cutoff 8 PM. Official cutoff 23 Dec 1:30 AM IST. Keep the production app accessible throughout judging.
