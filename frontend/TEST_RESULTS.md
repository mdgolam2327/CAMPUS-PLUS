# Local verification

Run on 21 December 2026 in the private macOS workspace. Node 24.21.0 and npm 11.19.0.

| Check | Result |
|---|---|
| Dependency installation | Core packages installed using the local npm cache. The public registry could not be resolved. React Hook Form, Fontsource and the React Testing Library DOM stack were unavailable in this run. |
| TypeScript | Passed `npm run typecheck` with strict checking |
| ESLint | Passed `npm run lint` |
| Production | Passed `npm run build`. Rollup removed two unrecognized optimization annotations in Zod. |
| Automated tests | 32 Vitest checks passed in two files. The separate optional Testing Library test was excluded because the packages were unavailable. |
| Development server | Attempted `npm run dev` and an IPv4 loopback alternative. Sandbox denied TCP listeners with EPERM. Vite in-memory middleware successfully transformed the entry, routes, Reverse and CSS. No server was left running. |
| Chrome | Installed Chrome aborted on startup under sandbox restrictions. `npm run test:browser` is included for a Chrome-capable localhost environment. No Chrome pass is claimed. |
| WebKit | Used macOS WebKit in-process with a locally bundled application, inline assets and no external hosting. Inspected student screens and QR visually. Ran integrated browser clicks and six-width checks described below. |
| Standalone HTML | Built with `npm run standalone`. Repeated the 390px connected flow in WebKit with the file-based app and hash navigation. |
| Persistence | A simulated localStorage round trip and fresh store module verified the selected role and joined group survive reinitialization. Browser-specific persistence on file URLs may vary. |

## Responsive checks

At 360, 390, 430, 768, 1024 and 1440 CSS pixels, each of 19 views fit within the document width, with no JavaScript errors reported during the checks. Mobile carousels intentionally scroll within the viewport.

Views covered Home, Explore, Campus, CampusDrop list and detail, FoodPass, chef discovery and profile, demand list, request detail and creation, Reverse, orders list and detail, empty checkout, profile, onboarding, Partner and Operations. A filled checkout was exercised separately at phone widths.

## Interaction results

- **390px** — typed the curry request, found the ₹117 direct meal, joined the matching demand, posted the ₹89 meal offer as the home chef and returned to the same request. The shared fee was ₹8. Selecting FoodPass reduced ₹97 to ₹8 plus one credit. Accepted, prepared and marked ready as the kitchen. Advanced delivery, rendered a 198px SVG QR, collected, reviewed, opened Operations and reset. Estimated collected savings rose by ₹66.
- **360px** — verified demo onboarding, group join and leave, cart quantity recalculation, cancellation, pause and resume, a credit transfer, plan replacement, chef following, creating and stopping a recurring schedule, demand creation and peer confirmation, leaving a request and marking notifications read.
- **430px** — adding Aloo Posto to the curry changed ₹139 to ₹224. Removing it restored ₹139. Checked order placement, partner menu availability changes and editing a submitted offer.
- **Automated invariants** — checked all fee tiers, closed and full groups, incompatible campus slots, parser examples, budget and quantity constraints, expired and changed offers, confirmation thresholds, pass eligibility, zero balance, duplicate payment and purchase attempts, refund restoration, weekly scheduling, distinct QR codes and reset.

## Remaining limits

No live MCP, real OTPs, real transactions, verified kitchens, reliable multi-user synchronization or background scheduling. Simulated peers and confirmations stand in for other students. No live delivery tracking or camera scanner. The delivery schematic and QR scan are demonstrative. Speech recognition and localized transcription depend on the browser and were not exercised. The parser supports common English and romanized Hindi and Bengali examples. Labels remain in English. Full assistive-technology, cross-browser and real device testing remains outstanding.

