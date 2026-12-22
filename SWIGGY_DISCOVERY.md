# Optional Swiggy Food discovery for Reverse

Campus+ Demo remains the default. The optional view is a local development integration. It requires an authorized Swiggy user and works only in the local API demo. It is disabled in production, offline mode and the standalone HTML.

## Run on a Mac

Use Node.js 24 and npm. In the project root, run `npm run setup` on a fresh checkout. If both apps are installed but the backend predates this change, run `npm --prefix backend install`. The MCP SDK is pinned in the backend lockfile.

Use one terminal. The launcher checks ports 4174 and 5173, starts the local demo backend with discovery enabled, waits for readiness and starts the frontend in API mode. If a port is busy, check which application owns it. Stop only your own previous Campus+ process in its original terminal.

```sh
cd ~/Desktop/campus-plus
npm run dev:swiggy
```

1. Open [Campus+](http://localhost:5173) as the demo Student and select **Reverse**. Use `localhost` exactly. No URL parameter or environment file is needed. A previous offline session does not override the launcher. **Campus+ Demo** still works without Swiggy.
2. Select **Swiggy Discovery** and **Connect Swiggy**. Sign in and consent only on Swiggy's official page. The same tab returns to Reverse. The server checks the available tools before enabling search.
3. Enter a restaurant, cuisine or dish. Check the location consent box, choose **Find restaurants** and grant location access in the browser. Use a serviceable location. The search uses browser coordinates, never a fictional campus address.
4. On an open restaurant, choose **View menu**. Enter a dish and choose **Find dish**. The list shows menu prices supplied by Swiggy. Taxes, fees, variants and final charges are unverified. The restaurant and dish searches show the first page. Category browsing supports **Next menu page**.
5. Use **Disconnect Swiggy** to end the local connection, then **Campus+ Demo** to resume the simulation. Switching views alone leaves the connection available for its short lifetime. Press Control-C in the launcher terminal to stop both processes. Normal startup commands do not set the discovery flag.

## Access and privacy

The server uses dynamic client registration, OAuth authorization code with PKCE S256 and scope `mcp:tools`. The exact browser callback is `http://localhost:5173/v1/swiggy/callback`. No manually entered client identifier, password, OTP, API key or environment file is required by Campus+. The [quickstart](https://mcp.swiggy.com/builders/docs/start/developer/) describes localhost development. If Swiggy rejects registration, the redirect or Food access, follow [access and onboarding](https://mcp.swiggy.com/builders/docs/operate/access/) to request staging access for that exact redirect and the Food server. Production requires separate review and an approved HTTPS redirect. This implementation is restricted to localhost.

Authorization belongs to an individual Campus+ session. The one-use sign-in flow lasts up to five minutes. A separate short-lived HttpOnly browser binding handles the OAuth redirect without weakening the existing Campus+ cookie. The backend keeps the Swiggy grant in memory for up to 15 minutes and tries one refresh on an HTTP 401. The configured launcher verifies and resumes the same demo student session across reloads. Signing out, changing demo accounts, resetting the demo or restarting the server ends the local connection. Disconnecting locally does not sign you out of Swiggy.

Only the selected user's current search location and open restaurant IDs are retained temporarily for menu selection. They expire after five minutes and are cleared on cleanup or disconnect. Display results stay in the current view. The application does not write Swiggy responses to its database, browser storage, analytics, demo offers or checkout. No third-party model receives the data.

## Verify the connection

The backend uses the official [Food endpoint](https://mcp.swiggy.com/builders/docs/reference/food/) over Streamable HTTP. Only [search_restaurants](https://mcp.swiggy.com/builders/docs/reference/food/search_restaurants/), [get_restaurant_menu](https://mcp.swiggy.com/builders/docs/reference/food/get_restaurant_menu/) and [search_menu](https://mcp.swiggy.com/builders/docs/reference/food/search_menu/) may be invoked. The existing demo discovery endpoints remain simulated.

After authorizing, look in Terminal 1 for `Swiggy discovery ready` with method `tools/list`. A validated successful call produces `Swiggy discovery succeeded` with method `tools/call` and the tool name. For a verification record, retain only the method, tool name, timestamp and outcome. Never copy callback URLs, headers, user details, coordinates or raw responses. The built-in tests use controlled responses and cannot establish live access.

If unavailable, check the two ports, exact hostname, student role, location permission and Swiggy access. A denied sign-in, missing required tool, unavailable provider or invalid response must never produce a simulated live listing. Select **Campus+ Demo** explicitly to continue the simulation. For a fully offline session, open [the offline demo](http://localhost:5173/?mode=mock).

See the official [authentication](https://mcp.swiggy.com/builders/docs/start/authenticate/), [SDK](https://mcp.swiggy.com/builders/docs/build/connect-with-mcp-sdk/), [data handling](https://mcp.swiggy.com/builders/docs/operate/data-and-compliance/) and [brand](https://mcp.swiggy.com/builders/docs/operate/brand-guidelines/) references. The unmodified square logo in `frontend/public/swiggy-square.jpg` comes from Swiggy's brand page.
