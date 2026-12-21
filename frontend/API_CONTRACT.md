# Campus+ frontend contract

## Current implementation

No HTTP server exists. The app calls `CampusService` in [contracts.ts](src/services/contracts.ts), implemented by the store with [local transitions](src/services/mock/reduce.ts). Every operation is simulated. `load()` resolves the current Demo snapshot. `execute(action)` resolves the next snapshot or rejects a failed invariant. `search(request)` resolves a list of candidate carts and matching demand IDs. The adapter never sends a network request. Zustand and localStorage are single-browser conveniences, with no authority over real inventory, credits or money.

## Proposed future application API

The routes below describe a possible **Campus+ backend contract only**. They are unimplemented. They are unrelated to Swiggy MCP tools. Do not send these requests to Swiggy. A future adapter would translate responses to the UI models and keep any authorized external data separate.

Media type would be JSON. All IDs are integer identifiers in this demo. Money is integer INR for the prototype. Clock values represent seconds since demo noon, with negative values for sample history. A future adapter would map minor currency units and timezone-aware timestamps at its boundary. List responses should be paginated with a cursor when needed. Each successful mutation should return a new version and affected resources. For payment, transfer, pass purchase and collection, require a unique idempotency key and enforce atomic commits server-side.

## Resource shapes

[Typed model definitions](src/types/index.ts) contain all fields. Important shapes include

| Model | Fields and constraints |
|---|---|
| Student | name, campus, point, residence, diet, cuisines[], budget and language. Use the fictional profile in this phase. |
| Campus, PickupPoint | college, campus name and allowed point strings |
| Restaurant, HomeChef | id, name, rating, cuisine, prep minutes, capacity and pass flag. A home chef adds chef name, portrait index, city, story and fictional reviews. |
| MenuItem | id, kitchen, name, price, original, image, veg, eligible, ingredients, allergens, available |
| CampusDrop | id, kitchen, campus, point, time, cutoff, count, capacity, joined and paid |
| FoodPass, Subscription | plan identity, price, meals, remaining, expires, optional pausedAt, version and history |
| DemandRequest | id, campus, point, time, deadline, food, cuisine, maxPrice, min, max, count, confirmed, joined, ordered |
| Bid | id, demand, item, price, minimum, portions, expires |
| ReverseRequest | food, cuisine, home, diet, budget, quantity, point and time |
| Cart | id, item, quantity, optional extras of item and quantity, campus, point, time, optional drop, bid, limit, expires and scheduleId, note, method, repeat and service |
| Quote | subtotal, discount, fee, credit, total, count, passOK, saved, optional error |
| Order, Payment | frozen Cart, quote, placed, updated, stage, method, total, credits, refunded, optional rating and review |
| Notification | id, text, read and destination route |

## Endpoint proposal

| Method and route | Body or query | Success payload |
|---|---|---|
| GET /v1/me | none | Student and current Subscription |
| PATCH /v1/me | allowed Student preferences | updated Student |
| GET /v1/campuses | college filter | Campus[] |
| GET /v1/kitchens | campus, cuisine, home, q | Kitchen[] |
| GET /v1/kitchens/{id}/menu | campus, slot | MenuItem[] with availability |
| PUT or DELETE /v1/follows/{kitchen} | none | followed kitchen IDs |
| PUT or DELETE /v1/favorites/{item} | none | saved item IDs |
| POST /v1/discovery | ReverseRequest | offers with expiry, item, kitchen, fee and total, matching demand IDs |
| GET /v1/drops | campus, kitchen, point, time | CampusDrop[] |
| PUT or DELETE /v1/drops/{id}/membership | expected version | CampusDrop and recomputed fee |
| GET /v1/plans | none | FoodPass[] |
| POST /v1/subscriptions | plan and expected version | Subscription |
| PATCH /v1/subscriptions/current | pause or resume, expected version | Subscription |
| POST /v1/credit-transfers | recipient ID, quantity 1 and version | transfer ID and remaining balance |
| GET or POST /v1/demands | campus filter or food, cuisine, min, max, maxPrice, point, time | list or created DemandRequest |
| PUT or DELETE /v1/demands/{id}/membership | expected version | DemandRequest, no charge |
| GET /v1/demands/{id}/offers | none | Bid[] with kitchen and total |
| PUT /v1/demands/{id}/offers/{kitchen} | item, price, minimum, portions | Bid with new version and expiry |
| PUT /v1/cart | Cart selection, slot and method | cart ID, revision and Quote |
| POST /v1/orders | cart ID, revision, expected total and method | Order including Payment and balance |
| GET /v1/orders or /v1/orders/{id} | optional status | Order[] or Order |
| POST /v1/orders/{id}/cancel | expected stage | cancelled Order and refund result |
| POST /v1/orders/{id}/transition | expected stage and next stage | Order |
| POST /v1/orders/{id}/collect | one-time pickup proof | collected Order |
| POST /v1/orders/{id}/review | rating 1–5 and review | updated Order |
| GET or DELETE /v1/schedules/{id} | none | Cart schedule or removal confirmation |
| PATCH /v1/partner/menu/{item} | available | updated MenuItem |
| PATCH /v1/partner/kitchen | capacity, pass | updated Kitchen |
| GET /v1/notifications | optional unread flag | Notification[] |
| PATCH /v1/notifications | ids and read flag | updated Notification[] |
| GET /v1/operations | campus, period and service | scoped aggregate metrics and assumption labels |

## Example discovery request

```json
{"food":"Chicken Curry","cuisine":"Bengali","home":true,"diet":"Any","budget":120,"quantity":1,"point":"Main Gate","time":3600}
```

At reset the mock returns demand 0 and a cart for item 120 in drop 3. Its quote includes ₹109 food and ₹8 delivery. A later ₹89 chef bid produces a new cart. With FoodPass, one credit and ₹8 from the simulated wallet settle that quote.

## Errors and invariants

A future error envelope could be `{"code":"PRICE_CHANGED","message":"Review the new quote","retryable":true}`. Use 400 for malformed data, 403 for unavailable role or campus, 404 for missing objects, 409 for full groups, sold-out meals, modified offers, stale versions, invalid transitions or depleted credits, 410 for closed slots or bids, and 422 for invalid diet, quantity, pickup or budget combinations. Return 429 with retry guidance or 503 when unavailable. A retry with the same idempotency key and identical payload should return the original receipt. A changed payload should fail.

Validate campus, kitchen, point, slot, capacity, bid membership, confirmed minimum, expiration, current menu and credits before committing. Never trust totals supplied by the client. A cancellation before preparation restores simulated credits once. The local QR is a visual demo identifier. Production needs a separate authorized handoff design. Reset, synthetic peers, simulated time, role switches, OTP and demo wallet controls are local-only.

