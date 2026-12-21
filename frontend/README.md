# Campus+

**Your Campus. Your Food. Your Budget.**

An independent student concept for Swiggy Food for Thought 2.0.

Private frontend prototype for a single local browser. All restaurants, home chefs, profiles, offers, prices, reviews, payments, pickup codes and deliveries are fictional. No live Swiggy data, OAuth, MCP calls, database or backend. The sibling backend directory is intentionally empty.

## Local setup

Use Node.js 22.12+ or 24 and npm. From the project directory run

```sh
cd frontend
npm install
npm run dev
```

For a private fallback without a server, open the included [CampusPlus.html](CampusPlus.html) directly in a modern browser. It embeds the artwork, scripts and CSS, and uses hash navigation. Run `npm run standalone` to rebuild it after edits. Storage for file URLs may be restricted or separate from localhost.

Open the localhost URL printed by Vite, normally http://localhost:5173. The command `npm start` starts the same development server. Keep it bound to localhost. Do not expose a tunnel, publish a recording, deploy this project or upload the source. Keep the package private.

The demo opens directly on the student home page. Use **Demo → Student onboarding** to see the welcome flow. **Continue with Demo Account** returns to the seeded student. The simulated verification code is 1234. Use fictional entries only. Avoid voice input if you need fully offline operation. Browser speech services may process voice remotely after permission.

## Walkthrough and review

- [Competition demo](DEMO_GUIDE.md) covers the core journey and the pilot hypothesis.
- [Competition audit](COMPETITION_COMPLIANCE.md) separates local checks from outstanding team work.
- [Service contracts](API_CONTRACT.md) describes the typed local adapter and possible future API.
- [Dependencies and artwork](ASSETS.md) includes the image prompts and sources.
- [Verification](TEST_RESULTS.md) records checks, execution restrictions and remaining limitations.

## Development

| Command | Purpose |
|---|---|
| `npm run typecheck` | Strict TypeScript |
| `npm run lint` | ESLint, TypeScript and React hooks |
| `npm test` | Vitest, state transitions and React rendering |
| `npm run build` | Type checks and a production Vite bundle |
| `npm run preview` | Local preview of the production bundle |
| `npm run test:browser` | Playwright Core against a separately running localhost dev server on 5173 with installed Chrome |

The offline development environment had a partial npm cache. The manifest requests React Hook Form, Plus Jakarta Sans, React Testing Library, its DOM library and jsdom as optional packages so the app can install from this cache. Vite selects the React Hook Form budget form and packaged font when installed. The native form path still runs Zod validation. Vitest includes the extra DOM interaction test when its three dependencies are present. A registry-connected install should resolve these packages. Confirm with `npm ls react-hook-form @fontsource-variable/plus-jakarta-sans @testing-library/react @testing-library/dom jsdom`. No credentials or environment files are required. Vite environment file loading is disabled.

## Implementation

- `src/types` defines the domain. `src/data/catalog.ts` contains sample menus, plans, locations and kitchen profiles. The six campus choices reuse a fictional service area.
- `src/services/contracts.ts` defines the asynchronous interface. `src/services/mock` contains the factory, deterministic parser, matching and state transitions. `src/utils/commerce.ts` computes quotes and eligibility.
- `src/store` publishes one Zustand state to all roles. The async adapter validates each mutation against the latest state and replaces it synchronously before resolving. TanStack Query manages initial loading and asynchronous offer discovery.
- `src/App.tsx` owns routes and lazy imports. Pages and features share the same layout, form controls and checkout. Recharts loads with Operations.
- One demo day starts at noon. The clock ticks during visible use and pauses when hidden. The Demo controls advance time, which can close requests. Reset before repeating the demonstration. The only persistent key is `campus.plus.v1`. Changes are stored on mutation, every five simulated seconds and on page hide. **Reset Demo** replaces this key with the initial state. Avoid concurrent tabs.

Ordinary checkouts allow up to ten portions from one kitchen. Reverse holds a quoted selection and total cap. CampusBid limits the individual confirmation to one portion. A group fee is locked at checkout. New participants affect later quotes. Future repeated meals require manual confirmation and a fresh price. The demonstration does not schedule real reminders, transfer real money or notify other devices.

