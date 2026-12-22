# Campus+ API

An independent student concept for Swiggy Food for Thought 2.0.

Start with the [Mac setup and full demonstration](../README.md). The project uses Node.js, strict TypeScript, Fastify, Zod, PostgreSQL, Prisma, Socket.IO, JOSE, bcryptjs, Pino through Fastify and Node's test runner. [package.json](package.json) lists exact core versions and optional packages. Builds use esbuild and runtime development uses tsx. No secrets are needed. The supplied example configuration contains placeholders only. The application selects a private profile through CLI flags and does not load dotenv files.

## Render web service

Use `backend` as the root directory and Node 24.x. Build with `npm ci --include=dev && npm run build` and start with `npm start`. The repository tracks an npm lockfile. Keep the adjacent frontend sources available when building. The bundle and empty PGlite template are generated under `dist`.

Set `NODE_ENV=production` and `FRONTEND_URL` to the exact HTTPS origin of the frontend. Prefer the stable Vercel production domain when available. Use `CORS_ORIGIN` only for additional comma-separated origins. Wildcards are ignored. Render provides `PORT` and `RENDER_EXTERNAL_HOSTNAME`. No Supabase variables are used.

The HTTP listener opens on `0.0.0.0` before database setup. `GET /` reports liveness and a readiness flag. Set the Render health check path to `/health`. It returns 503 during initialization and 200 when ready. Startup logs identify the listener, database migration and readiness. Check the last reported stage if startup fails.

The hosted API uses a separate embedded database in `.data/campus-v1`. Check the persistent disk and backup before a redeploy. It does not provision accounts or enable local demo sign-in. The fictional demo runs independently in the browser. For Reverse, see the [hosted deployment guide](../HOSTED_DEPLOYMENT.md) for student sign-in, optional discovery invitations and OAuth through the Vercel proxy.

## Commands from this directory

| Command | Effect |
|---|---|
| `npm install` | Install dependencies from npm |
| `npm start` | Start the API without demo fixtures. Production uses the compiled server |
| `npm run dev` | Explicit local demo, automatic migrate and seed if empty, embedded database on disk |
| `npm run setup:postgres` | Install Prisma 6.19 and Socket.IO packages and generate the client on a connected machine |
| `npm run db:up` | Start local PostgreSQL 17 with Compose and wait for readiness |
| `npm run db:generate` | Regenerate Prisma Client from the local schema |
| `npm run db:migrate` | Apply the initial migration in one transaction if needed |
| `npm run db:seed` | Seed only an empty, initialized schema. Preserve existing fixtures |
| `npm run db:reset` | Replace demo rows after verifying the fixture marker and absence of ordinary accounts |
| `npm run dev -- --postgres` | Use the fixed Docker demo database through Prisma and require Socket.IO |
| `npm test` | Run isolated API, database and frontend service tests |
| `npm run test:postgres` | Exercise the seeded Docker database and roll back a test insert |
| `npm run test:socket` | Start an ephemeral HTTP listener against disposable in-memory fixtures and test a real WebSocket |
| `npm run openapi` | Regenerate the JSON contract from the request validators and response schemas |
| `npm run typecheck`, `npm run lint`, `npm run build` | Verify types and style and bundle the server and database CLI |

For the three database management commands append `-- --postgres` to select Docker. For example, `npm run db:reset -- --postgres` resets only that profile. Stop the API before using the CLI, especially for the single-process embedded database. For a live presentation, use the confirmed Reset Demo button to replace all accounts' demonstration changes and revoke sessions. Do not use Prisma's destructive reset or volume removal. The SQL migration uses the application runner in [connection.ts](src/db/connection.ts) and includes constraints and partial indexes beyond the Prisma models.

## Architecture

- [Fastify application](src/app.ts) and [HTTP controller](src/controllers/api.ts) register endpoints, verify local origin, authorize the actor, validate input, map errors and log method, route, status, request ID and duration.
- [Sessions](src/auth/sessions.ts) sign short-lived session handles using a per-process key. Live session records expire after two hours and are revoked on sign-out, role change, restart and application reset. Cookies are HttpOnly and SameSite Strict. The local HTTP profile uses loopback only. A separate rate-limited bcrypt verifier targets ordinary accounts. No ordinary accounts or passwords are seeded.
- [Command service](src/services/commands.ts) handles permission checks, idempotency, transactions, auditing and event scoping. [Validators](src/domain/validate.ts) own the request shapes. [Repositories](src/db/repository.ts) assemble per-role views. [SQL](prisma/migrations/0001_campus/migration.sql) and [Prisma models](prisma/schema.prisma) define 35 related tables.
- [Campus](src/services/campus.ts) covers preferences, favorites, chef following, menu availability, preparation limits, demand and bids. [Capacity](src/domain/capacity.ts) counts orders, unpaid holds and selected demand across accounts. The kitchen-day budget uses demo calendar days. Drop membership uses the kitchen, campus, pickup point and slot together.
- [FoodPass](src/services/foodpass.ts) maintains a signed ledger of credit deltas, a current balance and a version. Activating a plan replaces the old balance for 30 demo days. Pauses extend expiry. A transfer requires an active recipient at the same campus with room on the plan. Costs of simulated subscriptions are recorded in paise on the ledger.
- [Orders](src/services/orders.ts) owns the cart, fresh quotes, capacity reservations, payments, delivery, refunds, schedules and one-use QR validation. Each recurring meal requires a new confirmation. [Time](src/services/time.ts) advances the shared simulation and issues reminders.
- [Reverse](src/services/reverse.ts) uses shared deterministic parsing, menu predicates and pricing from [domain imports](src/domain/shared.ts). It filters by total cost and capacity before scoring food relevance, price, rating, prep, spare portions, pass eligibility and delivery compatibility. The separate [Swiggy controller](src/controllers/swiggy.ts) connects authorized students to the read-only [Food MCP client](src/integrations/swiggyMcp.ts).
- [Events](src/integrations/realtime.ts) send revision numbers after commit. The [browser adapter](../frontend/src/services/backend.ts) reads a fresh authorized snapshot, serializes writes, cancels superseded reads and retries a failed read or keyed write once. Polling reconciles revisions on reconnect. The original offline reducer and persistence remain separate.
- [Analytics](src/services/analytics.ts) calculates activity from stored orders. The operations page uses its scoped server snapshot for existing filters. [Assumptions](src/domain/assumptions.ts) owns illustrative costs and group price bands. The current whole-rupee frontend contract requires tiers in multiples of 100 paise.

## Local boundaries

The two database profiles share SQL and transactional services. Prisma uses generated delegates for inserts and bound SQL for reads, grouped updates and row locks. Embedded mode uses PGlite directly. The server imports the adjacent frontend's pure catalog, seed, parser, types and pricing helpers to keep the same demonstration semantics. Keep both directories together for development and building.

Each transaction locks the single demo runtime row, serializing writes across accounts. Financial updates, ledger deltas, receipts and order status changes commit together. This favors predictable correctness for a small pilot. A larger deployment would require finer locking, durable sessions, a shared clock and event delivery, stronger isolation of operational data, non-demo identity provisioning, rate limits, TLS, monitoring and a production migration process.

The local demo requires `--demo` and is disabled in production. The database target is fixed to `campus_demo_v1` in the local fixture database. Application commands never read a connection string from the shell. Demo sign-in allows anyone on this local machine to select a fictional role, including operations. Keep the demo on a trusted machine.

See [API details](API.md) and [verification](TEST_RESULTS.md).
