# LoopBreak

Explore circular Jira dependencies and simulate which relationships to renegotiate. All previews run locally in memory. The shell reads standard English Blocks links as the current Jira viewer.

[Support](https://github.com/Manavv007/LoopBreak/issues) · [Privacy policy](PRIVACY.md) · [Terms of service](TERMS.md)

Support requests are public. Use sample tasks and omit private Jira data.

## Run the standalone example

Use Node 24.22.1 or a newer 24.x release. From the repository root run:

```sh
npm ci
npm run dev
```

Open the displayed URL in a browser tab. Protect the checkout screen → finalize checkout fields link. The minimum changes from one to two. Also protect B → C and C → A to produce a mandatory loop. Reset to try again.

The app mounts LoopBreakPanel from src/ui/index.tsx. Both practice and Jira modes use the same solver and UI.

## Verify

```sh
npm test
npm run typecheck
npm run build
npx playwright install chromium
npm run test:e2e
```

The browser check builds and serves a production preview. Set CHROMIUM_PATH only to use an existing compatible browser binary.

## Register once on the owner's workstation

Use an Atlassian developer account with a Jira development site. Keep all tokens in the CLI login flow. Check manifest.yml first. Skip registration if the owner has already added the LoopBreak app ID.

```sh
npm install -g @forge/cli
forge login
forge whoami
forge register
```

Choose LoopBreak when prompted. Review the generated app.id and commit the updated manifest to the integration branch. Only the app ID belongs in source control.

```sh
npm run build
forge lint
forge deploy -e development
forge install -e development
```

Choose Jira and the authorized development site. Open LoopBreak on an issue with standard Blocks relationships. Compare both ends of one relationship before using the [five-ticket rehearsal](docs/RELEASE.md). For later frontend changes rebuild and redeploy. Follow Forge prompts for upgrades if permissions change.

The scan covers up to 20 visible issue keys within four hops. Permission filters may silently omit links. The solver searches up to three changes and 4,000 states. Results concern observed dependencies only.

[Master plan](PLAN.md) · [Engineering](CODEX.md) · [UI](ANTIGRAVITY.md) · [Release checks](docs/RELEASE.md)
