# Optional Swiggy Food discovery for Reverse

Campus+ Demo remains the default. The optional view is a local development integration. It requires an authorized Swiggy user and works only in the local API demo. It is disabled in production, offline mode and the standalone HTML.

## Run on a Mac

Use Node.js 24 and npm. In the project root, run `npm run setup` on a fresh checkout. If both apps are installed but the backend predates this change, run `npm --prefix backend install`. The MCP SDK is pinned in the backend lockfile.

Use the two terminals below instead of starting an additional copy of Campus+. Ports 4174 and 5173 must be available. Stop any older Campus+ processes in their own terminals before starting this run.

**Terminal 1** starts the backend with its existing local demo support and one temporary opt-in flag.

```sh
cd ~/Desktop/campus-plus
CAMPUS_SWIGGY_DISCOVERY=1 npm --prefix backend run dev
```

**Terminal 2** starts the frontend on the exact OAuth redirect origin.

```sh
cd ~/Desktop/campus-plus
npm --prefix frontend run dev -- --port 5173 --strictPort
```

1. Visit [Reverse in API mode](http://localhost:5173/reverse?mode=api) as the demo Student. Use `localhost` exactly. The existing demo works without connecting to Swiggy.
2. Select **Swiggy Discovery** and **Connect Swiggy**. Allow the sign-in tab. Complete authentication and consent only on Swiggy's site. Return to the original tab. The server checks the available tools before enabling search.
3. Enter a restaurant, cuisine or dish. Check the location consent box, choose **Find restaurants** and grant location access in the browser. Use a serviceable location. The search uses browser coordinates, never a fictional campus address.
4. On an open restaurant, choose **View menu**. Enter a dish and choose **Find dish**. The list shows menu prices supplied by Swiggy. Taxes, fees, variants and final charges are unverified. The restaurant and dish searches show the first page. Category browsing supports **Next menu page**.
5. Use **Disconnect Swiggy** to end the local connection, then **Campus+ Demo** to resume the simulation. Switching views alone leaves the connection available for its short lifetime. Restart the backend without the opt-in flag to disable it.

## Access and privacy

The server uses dynamic client registration, OAuth authorization code with PKCE S256 and scope `mcp:tools`. The exact browser callback is `http://localhost:5173/v1/swiggy/callback`. No manually entered client identifier, password, OTP, API key or environment file is required by Campus+. The [quickstart](https://mcp.swiggy.com/builders/docs/start/developer/) describes localhost development. If Swiggy rejects registration, the redirect or Food access, follow [access and onboarding](https://mcp.swiggy.com/builders/docs/operate/access/) to request staging access for that exact redirect and the Food server. Production requires separate review and an approved HTTPS redirect. This implementation is restricted to localhost.

Authorization belongs to an individual Campus+ session. The one-use sign-in flow lasts up to five minutes. A separate short-lived HttpOnly browser binding handles the OAuth redirect without weakening the existing Campus+ cookie. The backend keeps the Swiggy grant in memory for up to 15 minutes and tries one refresh on an HTTP 401. Signing out, changing demo accounts, resetting the demo, restarting the server or reloading the API app ends the local connection. Disconnecting locally does not sign you out of Swiggy.

Only the selected user's current search location and open restaurant IDs are retained temporarily for menu selection. They expire after five minutes and are cleared on cleanup or disconnect. Display results stay in the current view. The application does not write Swiggy responses to its database, browser storage, analytics, demo offers or checkout. No third-party model receives the data.

## Verify the connection

The backend uses the official [Food endpoint](https://mcp.swiggy.com/builders/docs/reference/food/) over Streamable HTTP. Only [search_restaurants](https://mcp.swiggy.com/builders/docs/reference/food/search_restaurants/), [get_restaurant_menu](https://mcp.swiggy.com/builders/docs/reference/food/get_restaurant_menu/) and [search_menu](https://mcp.swiggy.com/builders/docs/reference/food/search_menu/) may be invoked. The existing demo discovery endpoints remain simulated.

After authorizing, look in Terminal 1 for `Swiggy discovery ready` with method `tools/list`. A validated successful call produces `Swiggy discovery succeeded` with method `tools/call` and the tool name. For a verification record, retain only the method, tool name, timestamp and outcome. Never copy callback URLs, headers, user details, coordinates or raw responses. The built-in tests use controlled responses and cannot establish live access.

If unavailable, check the two ports, the temporary flag, API mode, student role, popup permissions, location permission, and Swiggy access. A denied sign-in, missing required tool, unavailable provider or invalid response must never produce a simulated live listing. Select **Campus+ Demo** explicitly to continue offline.

See the official [authentication](https://mcp.swiggy.com/builders/docs/start/authenticate/), [SDK](https://mcp.swiggy.com/builders/docs/build/connect-with-mcp-sdk/), [data handling](https://mcp.swiggy.com/builders/docs/operate/data-and-compliance/) and [brand](https://mcp.swiggy.com/builders/docs/operate/brand-guidelines/) references. The unmodified square logo in `frontend/public/swiggy-square.jpg` comes from Swiggy's brand page.
