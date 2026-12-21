# Connected demo verification

21 December 2026 · macOS · Node.js 24.21 · private local fixtures

| Check | Result | Evidence |
|---|---|---|
| TypeScript | PASS | Root `npm run typecheck` and both build checks |
| Lint | PASS | Root `npm run lint` and final backend lint |
| Backend API and service tests | PASS | 18 passed, 0 failed, 0 skipped using Fastify injection and isolated PGlite databases |
| Existing frontend tests | PASS | 32 Vitest tests passed across two files. The separate optional Testing Library suite needs dependencies absent from the offline cache |
| Production builds | PASS | Backend esbuild bundle and Vite frontend. Rollup removed two unrecognized comment annotations inside Zod |
| Embedded PostgreSQL | PASS | Applied migration, seed and guarded reset on disk. Tests also apply the migration twice and exercise clean in-memory fixtures |
| Contract | PASS | Regenerated OpenAPI 3.1 JSON, checked 26 paths, response schemas and internal component references. The API test requests the document and authenticated resources |
| Connected browser journey | PASS | React production bundle in a local WebKit view using an in-process request bridge to Fastify and embedded PostgreSQL. Six widths completed the order journey |
| Revision events | PASS | Authenticated peer test checks revision-only messages after successful commits. Recipient checks exclude unrelated accounts and kitchens |
| Network startup | BLOCKED | Root startup attempted. The managed process denied local TCP listeners with `EPERM` on loopback. A real Vite proxy, browser cookie transport and WebSocket upgrade have not been exercised here |
| Docker PostgreSQL and Prisma | BLOCKED | Docker and PostgreSQL executables were unavailable. npm registry DNS failed with `ENOTFOUND`. Prisma CLI and client were unavailable from the cache. SQL ran on PGlite only. Prisma generation, schema validation and real driver behavior require verification |
| Live Socket.IO | BLOCKED | Neither Socket.IO package was available offline. The live check could not load `socket.io-client`. Embedded mode supports revision polling. The Docker profile requires Socket.IO |

## Coverage

[API tests](tests/api.test.ts) exercise sign-in, ordinary and demo role boundaries, origin checks, revocation, admin-only reset, refusal of foreign markers, drop pricing tiers, competing last-slot requests, kitchen capacity across users, meal eligibility, subscription versioning, balance changes, transfers, renewal, expiry, refunds, over-budget rejection, English and romanized Hindi and Bengali prompts, offer expiry and withdrawal, threshold enforcement, per-offer confirmation, duplicate payments, schedule management, menu changes, follower notifications, pickup expiry and single use, ratings, operations and the API contract.

[Frontend service integration](tests/frontend.test.ts) calls the actual browser adapter against Fastify. The test loses a successful checkout response and retries with the same key. The order and credit debit occur once. An unavailable API write raises an error and leaves local favorites unchanged. This exercises transaction logic against the embedded database. It does not establish multi-process concurrency performance.

## WebKit checks

The API-mode journey ran at **360, 390, 430, 768, 1024 and 1440 CSS pixels**. Each run started with a fresh database and exercised the student search, matching demand, join, role change, chef bid, student selection, ₹8 FoodPass checkout, acceptance, preparation, ready state, simulated delivery steps, pickup QR, collection, review, operations and reset. Nine DOM checkpoints per width recorded no uncaught client errors or horizontal page overflow. All exercised API requests returned HTTP 200 through the bridge. The QR rendered at 222 pixels. The 390px run and API assertions verified ₹66 saved.

The bridge replaced only request transport and handled a local cookie jar. It did not publish artifacts or open network listeners. The runs do not establish behavior on physical devices, all browsers, native voice input or every optional control. Prior offline checks are listed in the [frontend report](../frontend/TEST_RESULTS.md).

## Reproduce

From the project root run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build`. Follow the [Mac guide](../README.md) for ORM setup, the live PostgreSQL rollback check, Socket.IO handshake check and manual walkthrough. The demonstration is local and all orders, transfers, fees and deliveries are simulated. No live Swiggy connection was exercised.
