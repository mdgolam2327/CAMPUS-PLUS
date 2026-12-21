# Campus+ competition review

Reviewed 21 December 2026. Private frontend prototype for Swiggy Food for Thought 2.0.

**An independent student concept for Swiggy Food for Thought 2.0.**

This is an implementation audit, not a finding of overall entry eligibility, legal compliance, Swiggy approval or submission readiness. PASS describes a checked local property. NEEDS REVIEW flags unresolved interpretation or verification. PENDING TEAM ACTION needs evidence or a decision outside the prototype. NOT APPLICABLE identifies a condition absent from this phase.

## Official requirements

Source — [Food for Thought 2.0 brief, dates, evaluation, eligibility, submission and consent](https://www.foodforthoughtchallenge.in/). The following are summaries. Recheck dates, prescribed formats and any organizer communications before submission.

| Requirement | Status | Evidence or outstanding work |
|---|---|---|
| Address one unmet student need connected to Swiggy | PASS | The journey connects a lunch budget, kitchen selection, demand and campus pickup. The unmet need remains a hypothesis. |
| Functional or simulated prototype | PASS | [Verification](TEST_RESULTS.md) covers an end-to-end WebKit run. [Demo guide](DEMO_GUIDE.md) describes a repeatable walkthrough. |
| Campus-level primary validation | PENDING TEAM ACTION | Obtain at least one genuine survey, interview study, campus observation, experiment or concept test. Explain how the finding influenced the product. See research fields below. |
| Business case worth 70% | PENDING TEAM ACTION | Prepare the prescribed PDF with up to five slides covering insight, solution, experience, business impact and execution. Include assumptions, costs, feasibility, scale, risk and measurement. |
| Prototype demonstration worth 30% | PENDING TEAM ACTION | Record a short private video showing the same use case. Explain MCP availability and limitations honestly. Provide a judge-accessible link through the authorized submission process only. |
| Use relevant available MCP capabilities | NEEDS REVIEW | No authorized authenticated connection is available in this task. No live tools are used. Review whether the judges require an authorized discovery demonstration prior to submission. |
| Eligible Indian college, one team per student, 2–4 members from the same college and locked roster | PENDING TEAM ACTION | Confirm enrollment, college eligibility, team identity, registration and roster. No participant data was accessed. |
| Student Rewards registration for every participant | PENDING TEAM ACTION | Verify separately from team registration. |
| Schedule and submission format | PENDING TEAM ACTION | The posted registration deadline was 7 December 2026. The site lists 22 December 2026 for submissions, 31 December for first-round results and 15 January 2027 for the finale. Dates after registration are subject to confirmation. Verify team name and leader email match registration. No entry was submitted. |
| Prior approval for public showing or publication | PASS | This development run kept code, testing and artifacts local. No remote repository, hosting, public recording, portfolio publication or submission was created. |
| Future public distribution | PENDING TEAM ACTION | Do not publish, showcase or share submitted materials on a public platform without prior Swiggy approval and applicable reviews. Keep the HTML copy private too. |

## Swiggy MCP and identity

Sources — [Builders Club](https://mcp.swiggy.com/builders/), [documentation and authentication overview](https://mcp.swiggy.com/builders/docs/), [Food reference](https://mcp.swiggy.com/builders/docs/reference/food/), [operating boundaries](https://mcp.swiggy.com/builders/access/), [brand guidance](https://mcp.swiggy.com/builders/docs/operate/brand-guidelines/) and [data guidance](https://mcp.swiggy.com/builders/docs/operate/data-and-compliance/).

| Requirement | Status | Evidence or outstanding work |
|---|---|---|
| Clear, independent identity | PASS | Campus+ mark, named disclaimer and explicit local demo notice in [Layout](src/components/Layout.tsx). No official product, endorsement, certification or partnership claim. |
| Actual MCP integration | NOT APPLICABLE | Zero real integrations and zero platform calls. Local self-service development is documented. Authenticated access still requires OAuth. This frontend phase excludes authentication and credential access. |
| Future discovery and menu support | NEEDS REVIEW | The documented Food tools include `search_restaurants`, `search_menu` and `get_restaurant_menu`. Recheck schemas, authorized address context, consent, scope, tool availability and organizer guidance before any separate integration. Do not merge or reprice live listings with these simulated bids. |
| Attribution of real results | NOT APPLICABLE | All listings are fictional, so they do not carry a live service badge. A future food integration must use the approved square logo and full “Powered by Swiggy” label together near the relevant results and downstream stages. Review artwork, sizing, spacing, contrast, accessibility and repeated placement against the current guide. |
| Platform integrity | PASS | The local adapter makes no real commerce requests. No scraping, ranking manipulation, traffic generation, private endpoints, platform bypass, real OTPs, payments, order placement, assignment or credential collection. |
| Data and production obligations | NEEDS REVIEW | Before any authorized usage, check data minimization, processor scope, retention, geographic processing, deletion, purpose-specific consent, rate guidance, platform terms and applicable production approval. Never use real platform responses for this sample analytics dashboard. |

## Product, data and business assumptions

| Requirement | Status | Evidence or outstanding work |
|---|---|---|
| Frontend only | PASS | Sibling backend empty. Typed asynchronous local services, shared Zustand store, localStorage and no server API. |
| Simulated features | PASS | Reverse uses rules and fictional menus. CampusBid, CampusDrop, FoodPass, GharKaKhana, recurring meals, reviews, transactions, QR and notifications operate locally. [Contract](API_CONTRACT.md) documents their limits. |
| Fictional identities and content | PASS | [Catalog](src/data/catalog.ts), [seed](src/services/mock/seed.ts) and [artwork provenance](ASSETS.md) identify generated identities, prices, reviews and images. Sample allergen and verification information is illustrative only. |
| Analytics and projections | PASS | [Operations](src/pages/Operations.tsx) distinguishes demo events and sample history from “Illustrative projections based on demo assumptions.” No actual Swiggy revenues, costs, partnerships or research findings are asserted. |
| Model assumptions | NEEDS REVIEW | ₹30 solo fee. Group tiers at 1, 5, 10, 15 and 20 students use ₹30, ₹20, ₹12, ₹8 and ₹5. Plans assume 10, 20 or 30 meals for ₹899, ₹1,699 or ₹2,399. The default cost input is ₹58 per portion. Operations uses ₹90 per batch, ₹30 per individual trip and an 18% commission assumption. These require pilot validation. |
| Local privacy | PASS | Seed identity and mock verification only. Reset replaces the application’s storage key. No analytics SDK, credential integration, external photo or map request. The typed path needs no network. Voice is optional with a browser-processing warning. Use sample text only. |
| Real deployment, assets and operational approvals | PENDING TEAM ACTION | Review asset terms and any disclosure requirements, food safety, allergy and chef verification processes, campus access, privacy, handoff, financial and operational assumptions before a pilot. No approval is claimed. |

## Primary research record

**PENDING TEAM ACTION** — leave blank until genuine material is available. Keep any raw identifiable records outside this project.

| Required evidence | Team input |
|---|---|
| Campus and dates | — |
| Method, recruitment and consent | — |
| Participant count or observations | — |
| Finding and evidence source | — |
| Change to proposed solution | — |
| Limitations and remaining questions | — |

