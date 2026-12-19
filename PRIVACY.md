# LoopBreak privacy policy

Last updated 19 December 2026

LoopBreak is a Jira Cloud app maintained by Manav Bhavsar. It helps teams identify circular blocking relationships and preview alternatives without editing Jira.

## What the app processes

When you open the panel or refresh a scan, Atlassian Forge provides context for the current issue and signed-in session. LoopBreak uses the current issue key and requests issue summaries and links through Jira using your existing permissions. Jira responses may contain additional metadata, and summaries may contain personal information.

The panel uses issue keys, summaries, link identifiers, directions and relationship types to draw the dependency map and compare possible changes. The practice example uses bundled sample tasks.

## Where data goes and how long it stays

The analysis runs in the panel's browser memory. LoopBreak does not save scan results, account IDs, issue content or simulation choices to an app database, persistent browser storage or an external service. Refreshing a scan replaces the previous results. Closing the panel ends the local session when Jira unloads it.

LoopBreak has no app-operated analytics, advertising or third-party AI integration. The developer does not sell Jira data. Atlassian hosts Jira and Forge and manages its own authentication, service logs and infrastructure under its [privacy policy](https://www.atlassian.com/legal/privacy-policy). Uninstalling LoopBreak does not delete Jira issues or links.

## Copying a summary

If you choose **Copy summary**, the app attempts to put a simulation summary on your clipboard. It includes issue keys, dependency decisions and execution groups, and omits issue titles. If clipboard access fails, you can select the text manually. Your device, clipboard manager and any destination you choose control retention of these copies. Review keys before sharing them.

## Your choices and support

You can close the panel to stop using it. Ask your Jira administrator about installation, access, correction or deletion of the original Jira records. LoopBreak has no separate stored scan history to retrieve or erase.

For help or privacy questions, use [LoopBreak support](https://github.com/Manavv007/LoopBreak/issues). **GitHub issues are public.** Use fictional examples. Never post private issue keys, screenshots of real work, account details or secrets. For a sensitive request, ask for a private contact method without posting the details.

GitHub hosts support posts separately under its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The maintainer uses information you volunteer to respond and troubleshoot. Public posts may remain visible until edited or removed. Contact the maintainer or GitHub about removal.

Changes to the app's data practices will be reflected on this page with a revised date.
