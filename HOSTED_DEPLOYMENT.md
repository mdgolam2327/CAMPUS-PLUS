# Hosted Campus+ Reverse

The public Campus+ Demo stays usable without any servers. On the hosted site choose **Reverse → Swiggy Discovery**. The browser checks `/health` and `/v1/swiggy/access` on its own origin, restores the student's session or prompts for access, then checks Swiggy status. An authorized Campus+ student sees **Connect Swiggy** until Swiggy has been connected. Only Swiggy handles Swiggy consent and sign-in.

`/?mode=api` opens the student access gate and `/reverse?mode=api` opens discovery directly. Neither is required. The tab remembers the selected view. A budget query from Home still uses Campus+ Demo. Hosted orders, balances, role switching, offers and checkout remain simulated. Local setup is covered in [Swiggy Discovery](SWIGGY_DISCOVERY.md).

## Before touching a deployment

1. Verify the current Render service's storage and backup. This project opens PGlite at `backend/.data/campus-v1` when started from `backend`. Render's default filesystem is ephemeral. A restart, settings change, push to a linked branch or new deployment can discard data. If records matter and there is no verified persistent copy, stop and arrange a consistent backup and recovery before proceeding. A new empty mount can hide existing files. For native Node verify the actual path before mounting, typically `/opt/render/project/src/backend/.data`. See [Render persistent disks](https://render.com/docs/disks). Keep one instance. Do not reset or seed the hosted database.
2. Confirm linked branches, automatic deployment settings, root directories and the production aliases in both dashboards. Keep the repository private. Coordinate automatic deployments before pushing. If you need manual ordering, pause auto-deployment first.
3. Request **Food** access and exact redirect approval from Swiggy Builders Club at builders@swiggy.in. Use [Swiggy's staging and production review process](https://mcp.swiggy.com/builders/docs/operate/access/). The app targets `https://mcp.swiggy.com/food` and does not automatically switch to staging. Follow [Swiggy's data requirements](https://mcp.swiggy.com/builders/docs/operate/data-and-compliance/) for the hosting regions, proxy, logs and backups. If processing MCP responses outside India, obtain a signed DPA before production, maintain standard contractual clauses or equivalent transfer safeguards and minimize cross-border fields. Avoid logging callback query strings, request bodies, cookies or authorization headers anywhere in the chain.

Use this exact [OAuth redirect URI](https://mcp.swiggy.com/builders/docs/start/authenticate/) with no trailing slash.

```text
https://campus-plus-azure.vercel.app/v1/swiggy/callback
```

The backend derives it exclusively from the configured HTTPS frontend origin. Dynamic registration, authorization and code exchange all use it. Do not substitute a preview hostname or the Render address. No Swiggy client ID, password, OTP or API key goes into hosting settings.

## Render

Use the existing **native Node** web service, Node 24.x, root directory `backend`, build command `npm ci --include=dev && npm run build`, start command `npm start` and health check `/health`. The build imports adjacent frontend source, supported on [Render's native runtime](https://render.com/docs/monorepo-support). Do not add demo flags.

| Variable | Production value |
| --- | --- |
| `NODE_ENV` | `production` |
| `FRONTEND_URL` | `https://campus-plus-azure.vercel.app` |
| `CAMPUS_SWIGGY_DISCOVERY` | `1` to enable, `0` to disable |
| `CAMPUS_DISCOVERY_INVITES_ENABLED` | `0` for existing student accounts only, `1` for private prototype invitations |
| `CAMPUS_DISCOVERY_INVITE_HASHES` | Omit if invitations are disabled. Otherwise use `<SHA256_HEX_OF_PRIVATE_INVITATION>` in Render only. Separate multiple digests with commas. |
| `CORS_ORIGIN` | No additional setting needed. If configuring only this site, use the same exact origin as `FRONTEND_URL`. |

Render supplies `RENDER`, `PORT` and `RENDER_EXTERNAL_HOSTNAME`. Verify the service hostname is `campus-plus-sbez.onrender.com`. Keep a single trusted HTTPS site in `FRONTEND_URL`. CORS aliases cannot select OAuth redirect targets.

### Student access

The normal path accepts existing non-demo student accounts. No hosted accounts are seeded. On a fresh installation, opt in to private invitations if there are no provisioned students. A valid invitation grants only discovery for 30 minutes. It cannot authorize commerce, role selection, operations or Socket.IO. Do not distribute a shared public code.

For each approved tester generate 32 random bytes encoded as exactly 64 lowercase hexadecimal characters in a trusted password manager. Keep the code private. On a trusted Mac, run these commands in zsh. Paste the private invitation into the hidden prompt. Only the SHA-256 digest of the exact text goes in Render.

```zsh
read -rs "invitation?Private invitation: "
printf '\n'
printf '%s' "$invitation" | shasum -a 256
unset invitation
```

Use only the first 64 hex characters of the output. Share the original invitation via a secure channel with its intended student. Up to 100 digests are accepted. Codes can be reused until removed. Remove the corresponding digest and restart the service to revoke access. If the list is missing or malformed, invitations stay disabled. Never put any code or digest into Vercel or Git.

A normal account session lasts up to two hours. Sessions use Secure, HttpOnly, SameSite=Strict cookies. Only the single-use callback binding is SameSite=Lax, lasts five minutes and is scoped to the callback path. Swiggy grants stay in server memory for up to 15 minutes, with refresh handled by the backend. A restart requires signing in and reconnecting. Keep official data out of analytics and the demo store.

## Vercel

Use root directory `frontend`, framework **Vite**, Node 24.x, install `npm ci --include=dev`, build `npm run build`, output `dist`. No application variables, secrets or `VITE_*` values are required. Keep the production alias `campus-plus-azure.vercel.app`. Verify dashboard rules do not override [the project rewrites](https://vercel.com/docs/rewrites).

Vercel reads [frontend/vercel.json](frontend/vercel.json) from the project root. It serves existing files first. The Render proxies handle the API, OAuth callback and Socket.IO. The extra trailing-slash rule covers paths such as `/socket.io/` that `:path*` can miss. Keep the [SPA fallback](https://vercel.com/docs/frameworks/frontend/vite#using-vite-to-make-spas) last so direct requests reach React Router.

Check **Settings → Environments → Production → Branch Tracking**. After fetching the remote branch, use `git show origin/main:frontend/vercel.json` (substitute the tracked branch if different) to check that the fallback has been merged. Match the commit SHA to the production deployment serving the alias. A feature branch preview or a rebuild of an older commit will leave production unchanged.

## Manual release

Review only these files from the repository root. Check the staged file list before committing. Keep unrelated work out of this commit.

```sh
git branch --show-current
git add -- README.md SWIGGY_DISCOVERY.md HOSTED_DEPLOYMENT.md backend/README.md \
  backend/src/auth/discoveryInvites.ts backend/src/auth/sessions.ts backend/src/config.ts \
  backend/src/controllers/api.ts backend/src/controllers/swiggy.ts \
  backend/src/integrations/swiggyMcp.ts backend/tests/hosted.test.ts \
  frontend/vercel.json frontend/package.json frontend/package-lock.json \
  frontend/src/main.tsx frontend/src/features/Reverse.tsx \
  frontend/src/features/StudentAccess.tsx frontend/src/features/SwiggyDiscovery.tsx \
  frontend/src/services/backend.ts frontend/src/services/swiggy.ts \
  frontend/src/tests/hosted.rtl.jsx frontend/src/tests/hostedRoutes.test.ts
git diff --cached --name-only
git diff --cached --check
git commit -m "Support authenticated hosted Reverse discovery and Vercel deep links"
```

1. After completing the storage and branch checks, push the reviewed commit to the private remote with `git push -u origin feature/reverse-swiggy-discovery`. If production tracks another branch, merge the reviewed change there through your normal private review process. Deploy the same release revision on both services.
2. In Render, save the environment and build settings above, then use **Manual Deploy → Deploy a specific commit** for that revision if it has not already deployed. Wait until the [Render health endpoint](https://campus-plus-sbez.onrender.com/health) returns 200 and `demo: false`. For a public rollout, leave discovery disabled until Swiggy approves it.
3. In Vercel, confirm the project settings, build the same revision and promote the verified deployment to production. Do not redeploy an old build. Verify the stable production alias. OAuth only works on the approved origin.
4. If necessary, disable discovery with `CAMPUS_SWIGGY_DISCOVERY=0` on Render after verifying storage. Campus+ Demo stays independent.

### Verify after release

- Check [proxied health](https://campus-plus-azure.vercel.app/health) and Render health for matching JSON. Check `/v1/swiggy/access` from a fresh browser. Expect `signin` with discovery enabled or `disabled` with it off. API responses must never contain SPA HTML.
- Open and refresh `/`, `/reverse`, `/drops`, `/pass`, `/bids`, `/chefs`, `/profile`, `/orders`, `/checkout`, `/explore`, `/bids/new` and a valid drop detail URL. Expect HTTP 200 and the app HTML. Verify that JavaScript, CSS, fonts and images load with their own content types. Check `/?mode=api` and `/reverse?mode=api` with no prior login.
- Open Reverse from Home. Choose Swiggy Discovery, sign in with authorized student access, reload and return from another view. Confirm **Connect Swiggy** remains available. A separate private window should request its own access. Sign out and verify discovery requires a new sign-in.
- Reconnect and consent personally only on Swiggy's website. Confirm the browser returns to Reverse. Check denial and location permission handling. With permission, search for an open restaurant, select it, browse its menu and search for a dish. Check official attribution and menu prices. There should be no simulated discounts or transaction controls on official results.
- For evidence retain only timestamps, outcomes and sanitized method/tool names from the backend. Expect `tools/list` followed by `tools/call` for `search_restaurants`, `get_restaurant_menu` and `search_menu`. A working button or OAuth page alone cannot verify tool execution.
- Check demo matching and simulated checkout separately. Check partner and operations simulations. A failed live search must never display fictional results as live.
