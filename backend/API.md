# Campus+ v1 local API

The machine-readable [OpenAPI 3.1 contract](openapi.json) is also served at [GET /openapi.json](http://127.0.0.1:4174/openapi.json). It describes the current routes and command schemas. [Response types](../frontend/src/types/index.ts), [view construction](src/db/repository.ts) and [Zod validation](src/domain/validate.ts) give the complete field definitions. These local routes belong to this prototype. They do not contact Swiggy.

## Transport

The API binds to `http://127.0.0.1:4174`. Vite proxies `/v1`, `/health` and `/socket.io`. Cookies are same-origin. Send JSON and `X-Campus-Client: campus-plus` on POST. The server enforces a local host and a local origin when supplied, with a 16 KiB request limit. Use a separate browser profile or HTTP cookie jar for each concurrent participant.

IDs are integers. A value of zero is valid. Times are elapsed seconds from Monday noon on the demo clock. A 1 PM slot on the first day is `3600`. A quoted or submitted amount uses whole INR to match the existing client. SQL amounts are integer paise, including plan purchases. The plans and analytics API use explicit `Paise` suffixes. The ledger field `purchase_price` also uses paise.

## Routes

| Method and route | Input, role and result |
|---|---|
| `GET /health` | Public. Returns `ok`, `demo`, `database` and `realtime` |
| `POST /v1/demo/login` | Local demo only. Send `{"account":"aarav"}`. Returns actor ID, role, kitchen ID or null and demo flag. Sets a session cookie and revokes the prior session |
| `POST /v1/auth/login` | Separate ordinary-account verifier. Accepts handle and password, rate-limited to 10 attempts per minute per IP. No such accounts in the fixtures. Never enter actual credentials |
| `POST /v1/auth/logout` | Empty JSON object. Revokes the session and clears the cookie |
| `GET /v1/session` | Returns the current actor |
| `GET /v1/state` | Returns an authorized application view, including `revision`, `now`, fee rules, menus, groups, offers and role-specific orders. For kitchen and operations views, optional `campus` selects the presentation campus |
| `GET /v1/sync` | Returns `revision`, `generation` and `now`. Reload state on revision change |
| `GET /v1/me` | Student profile and preferences for the signed-in student |
| `GET /v1/campuses` | Fictional colleges and campuses. Each campus includes database-backed pickup labels seeded from the shared [catalog](../frontend/src/data/catalog.ts) and are stored per campus in `pickup_point` |
| `GET /v1/kitchens`, `GET /v1/menu`, `GET /v1/kitchens/{id}/menu` | Local discovery response with `source` set to `simulation` and a `results` array. The first two accept optional `q` |
| `GET /v1/chefs` | Chef profiles, regional kitchens and illustrative review details. Optional `q` matches city, chef or cuisine |
| `GET /v1/drops`, `GET /v1/demands`, `GET /v1/bids` | Shared listings with per-actor membership and confirmation state. Drop responses include remainingCapacity, currentFeePaise, estimatedSavingsPaise, joiningFeePaise when open and finalFeePaise for the paying student. Deadlines and expiry use the demo clock |
| `GET /v1/plans` | Plan IDs, names, `pricePaise`, meal quantities and active status |
| `GET /v1/subscription`, `GET /v1/ledger` | Student pass, version, expiry and personal credit history |
| `GET /v1/cart` | Student selection and current authoritative `quote`. Empty object if no cart |
| `GET /v1/orders` | Student's own or kitchen's assigned orders. Only the ordering student receives active pickup proofs |
| `GET /v1/notifications` | Latest notifications for this account |
| `POST /v1/discovery` | Student. Accepts a prompt or edited fields and returns structured request, offer carts, group IDs, total prices and simulation attribution |
| `POST /v1/actions` | Validated, authorized command with a required idempotency key. Returns `state`, `result` and `replayed` |
| `GET /v1/operations` | Administrator. Optional `campus` 0–5, `period` today, week or month, and `service`. Returns order metrics plus labeled projection assumptions |
| `POST /v1/demo/reset` | Demo administrator only. Empty JSON object. Restores the marked fixture schema, revokes sessions and returns `{"ok":true}` |

Fixture handles are `aarav`, `diya` and `kabir` for students, `kitchen-0` through `kitchen-11` for restaurants, `kitchen-12` through `kitchen-19` for chefs and `operations` for the administrator. Login never accepts a client-supplied role. Administrative views exclude pickup proofs, order notes and review text.

## Reverse examples

```json
{"prompt":"I want homemade Bengali chicken curry under ₹120.","campus":0}
```

```json
{"food":"Chicken Curry","cuisine":"Bengali","home":true,"quantity":1,"point":"Main Gate","time":3600,"diet":"Any","budget":120,"campus":0}
```

A fresh search includes group 0 and item 120 at ₹117 including delivery. Try `Mujhe 100 rupaye ke andar biryani chahiye.` and `Ami 100 takar moddhe biryani chai.` A mismatched campus is rejected. Only an array of matching offers within the total limit is returned. An empty array is a successful no-match response.

## Commands and examples

Every `POST /v1/actions` requires a fresh `Idempotency-Key` of 12–100 letters, digits, underscores or hyphens. A UUID is suitable. Retry an interrupted command with the same key and same body. An exact replay returns the previously stored result and the current scoped state without repeating the effect. Using the key with a different command fails. A paid cart cannot be reused under a new key.

The following JSON lines are separate requests in order. Switch the session between the indicated groups. Only the exact fresh-seed sequence below yields the example numeric IDs. In a client, always use the IDs and current quote returned by the API.

**Student** joins the seed demand. No payment occurs.

```json
{"type":"join","id":0,"join":true}
```

**Home chef** using `kitchen-12` submits an offer. Read its ID from `state.bids`.

```json
{"type":"bid","demand":0,"item":120,"price":89,"minimum":10,"portions":30}
```

**Student** creates a cart with the selected offer. The server assigns a cart ID, recomputes the amount and validates the drop, campus, time, credits and confirmed quantity. The submitted total only acknowledges the displayed price.

```json
{"type":"cart","cart":{"id":0,"campus":0,"point":"Main Gate","time":3600,"drop":3,"bid":1000,"item":120,"quantity":1,"method":"FoodPass","note":"","service":"CampusBid","repeat":"Once"}}
{"type":"pay","id":1001,"total":8}
```

The payment result contains `order` and `kitchen`. The student has 11 credits left. Payment, credit change, capacity reservation, receipt, immutable quote and order are in one transaction.

**Home chef** moves the order forward by one stage for each request.

```json
{"type":"advance","id":1001,"expected":0}
{"type":"advance","id":1001,"expected":1}
{"type":"advance","id":1001,"expected":2}
```

**Student** waits for automatic delivery steps or explicitly simulates them in demo mode. At stage 5 use the latest student-only `pickupProof` in `collect`. The value below is a placeholder and cannot collect an order.

```json
{"type":"advance","id":1001,"expected":3}
{"type":"advance","id":1001,"expected":4}
{"type":"collect","id":1001,"proof":"<replace with current pickupProof>"}
{"type":"review","id":1001,"rating":5,"review":"The pickup was on time."}
```

| Stage | Meaning | Transition |
|---|---|---|
| 0 | PENDING | Assigned kitchen accepts or either party cancels |
| 1 | CONFIRMED | Assigned kitchen starts preparation or either party cancels |
| 2 | PREPARING | Assigned kitchen marks ready |
| 3 | READY | Demo delivery begins after 20 seconds or a student simulation step |
| 4 | OUT_FOR_DELIVERY | Arrival after another 20 seconds or a student simulation step |
| 5 | ARRIVED | Student demonstrates a scan. A proof is valid once for 180 demo seconds and rotates on expiry |
| 6 | COLLECTED | Terminal. One review allowed. Savings now count |
| 7 | CANCELLED | Terminal. Refund flag set, capacity released, applicable credits restored once |

### Additional command families

| Actor | Commands and fields |
|---|---|
| Student | `profile` with the full student object, `favorite` with item ID, `follow` with chef ID, `read` with notification ID or −1 for all, `removeSchedule` with original order ID |
| Student | `search` with `prompt` and `request` stores an edited Reverse search and returns matches. The adapter reuses these for the existing search sequence |
| Student | `drop` or `join` with `id` and `join` boolean. `request` with `data` containing food, cuisine, point, time, min, max and maxPrice. `cancelDemand` by its creator while open. `confirmBid` with bid ID records interest in one offer without charging. `peers` simulates commitments on a joined demand |
| Student | `cart` replaces the current cart, `empty` clears it, `pay` confirms it. One kitchen, up to ten portions. Bid orders allow one portion. Repeats use Once, Daily, Weekdays or Weekly |
| Student | `purchase` with `plan` and `version`, `passToggle` with `version`, `transfer` with `version` and `friend` equal to Diya · Room 12 or Kabir · Room 24 |
| Student | `refreshProof` with arrived order ID rotates the proof. `collect` requires current proof and order ID. `review` requires ID, 1–5 stars in `rating` and review text |
| Student or assigned kitchen | `cancel` with order ID before preparation. `advance` with ID and expected stage is restricted to the permitted actor at each stage |
| Assigned kitchen | `bid` creates or replaces an unselected offer. `withdraw` takes the offer ID. `available` toggles an owned item. `participate` toggles FoodPass. `capacity` and `cost` take `value` |
| Administrator | `planStatus` with `id` and `active` controls future sales |
| Any demo account | `tick` with 60, 600 or 1800 seconds advances the shared clock |

Joining a request is free. Simulated commitments and other participants' confirmations for the **same offer** count toward its minimum. A paying student confirms their own portion at checkout. The first successful checkout locks that bid. Only individually approved charges are created. An expired, unfilled request closes without a charge. Unpaid commitments in an already finalized group cannot be withdrawn through the free join control.

## Events and failures

The Socket.IO handshake uses the session cookie. The server emits revision-only invalidations such as `drop:participants`, `drop:price`, `bid:submitted`, `bid:withdrawn`, `demand:threshold`, `offer:accepted`, `order:updated`, `delivery:status`, `pickup:availability`, `notification:refresh` and `sync`. Re-read authorized data on revision changes. Shared catalog changes and clock updates invalidate shared views. Order events are scoped to the owner, assigned kitchen and operations. A transfer invalidates the sender and recipient. No cookie, pickup proof, review, amount or private profile is sent on the event channel.

Errors contain `code`, `message` and `retryable`. Handle invalid input (400), missing or expired session (401), permissions or origin (403), missing resources (404), capacity, threshold, duplicate or stale quotes (409), expired offers and pickup codes (410), oversized bodies (413) and login limits (429). A 5xx can be retried for reads and keyed actions. Refresh before confirming a new total. Never switch to mock data after an API write error.
