# LoopBreak security policy

This policy covers the current production release of LoopBreak for Jira Cloud. Please report concerns about older versions too, especially if you think the current release may be affected.

## Report a security issue privately

Email the security contact in the **Privacy & Security** tab of LoopBreak’s Atlassian Marketplace listing. Use **LoopBreak security report** as the subject.

If the listing or contact is unavailable, [open a public request for a private contact](https://github.com/Manavv007/LoopBreak/issues/new) with only the words “Private security contact requested”. Wait for a private reporting channel before sharing details. Never post vulnerability details in public issues or pull requests.

In your private report, include the affected feature, app version if known, expected and observed behavior, potential impact, and reproduction steps using fictional issues. Include a way to reach you for follow-up. Omit credentials, tokens, real issue keys, customer content and unredacted screenshots.

Test only on sites and accounts you are authorized to use. If you encounter another user’s private data, stop and report the circumstances without copying or sharing that data.

## How reports are handled

The maintainer reviews reports privately, assesses their impact, and prioritizes fixes based on risk. The maintainer may request clarification, coordinate with Atlassian when appropriate, and follow up with the reporter about mitigation or a fix. Please coordinate public disclosure with the maintainer so affected users have time to take protective action.

## How LoopBreak handles Jira data

- **Access.** The Forge issue panel requests `read:jira-work` and uses the signed-in viewer’s Jira permissions to read issue summaries and links. Simulations do not modify Jira.
- **Processing.** Dependency analysis runs in browser memory. LoopBreak does not persist scans or simulation choices in a database or browser storage. The app does not send Jira content to external analytics or AI services.
- **Clipboard.** Choosing **Copy summary** can place issue keys and dependency decisions on the device clipboard. Check the contents before sharing them. Clipboard history and synchronization are controlled by the user’s device.

See the [privacy policy](PRIVACY.md) for details about data handling and support requests.
