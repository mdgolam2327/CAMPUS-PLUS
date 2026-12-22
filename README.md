# Campus+

An independent student concept for Swiggy Food for Thought 2.0.

This private local prototype connects budget discovery, home kitchens, collective demand, shared delivery and meal credits. Use fictional details throughout. No order, charge, OTP, delivery or Swiggy request leaves this demo.

Reverse also offers [optional Swiggy Food discovery](SWIGGY_DISCOVERY.md) locally and on [Vercel and Render](HOSTED_DEPLOYMENT.md). It is off by default. Only the separate, authorized discovery view sends searches and approved coordinates to Swiggy.

## Run on a Mac

1. Install Node.js 24 LTS with npm. Open Terminal. Run `node -v` and `npm -v` to confirm installation.
2. In Terminal, move into the project. On the original Mac the commands are

```sh
cd "$HOME/Desktop/campus +/swiggy-campus-plus"
npm run setup
npm start
```

3. Open [Campus+ in API mode](http://localhost:5173/?mode=api). Wait for the API on port 4174 and Vite on port 5173. The first start applies the SQL migration and seeds the empty local database. If you open the app during startup, choose **Retry connection**.
4. Press Control-C in Terminal to stop both processes. After installation, use `npm start` again to continue where you left off.

The default startup uses embedded PostgreSQL through PGlite, persisted under `backend/.data`. It needs no Docker, database account, environment file or paid service. Install packages with `npm install` through the setup script. The offline-generated lockfile covers the local core. On a connected Mac install the full optional stack explicitly as described below.

| Mode | How to select it | Data |
|---|---|---|
| API | [Open API mode](http://localhost:5173/?mode=api) | Server-owned orders, balances, quotes, bids and payments |
| Offline mock | [Open mock mode](http://localhost:5173/?mode=mock) | Original mock services and browser storage |
| Frontend only | `npm --prefix frontend run dev` then open the mock link | No API required |

The bare URL initially defaults to offline mode. A tab remembers your selection. An API error leaves the application in API mode. Each mode has a separate reset. Use one browser profile per simultaneous role because tabs in one profile share the login cookie. Use the existing **Demo** menu to switch roles in the same window.

## Docker PostgreSQL, Prisma and Socket.IO

Install and start Docker Desktop with Compose v2. Run the following in the project folder after `npm run setup`. Stop any earlier `npm start` first.

```sh
npm --prefix backend run setup:postgres
npm --prefix backend run db:up
npm --prefix backend run db:migrate -- --postgres
npm --prefix backend run db:seed -- --postgres
npm --prefix backend run test:postgres
npm --prefix backend run test:socket
npm run start:postgres
```

Open the same [API link](http://localhost:5173/?mode=api). [Health](http://127.0.0.1:4174/health) should report `prisma` and `socket.io`. This profile has a separate database and requires both packages. Its fixed PostgreSQL connection uses port 55432 and local trust authentication for disposable fixtures only. Keep this database on an isolated development machine. Never expose the port or put real data inside. Stop the app with Control-C. From `backend` run `docker compose --env-file /dev/null stop` to stop PostgreSQL without deleting its volume.

The embedded profile can run with Socket.IO or authenticated revision polling. It never substitutes browser mock data. [Verification notes](backend/TEST_RESULTS.md) distinguish tests completed here from the two live checks that require a connected Mac.

## A complete demonstration

1. In API mode choose **Demo → Reset Demo** and confirm. Start with Aarav, Lakeside, Main Gate, the noon clock and 12 FoodPass credits.
2. Search for **I want homemade Bengali chicken curry under ₹120.** Choose **Find food** and **Match offers**. Reverse finds a ₹117 GharKaKhana option and a related CampusBid request.
3. Open **Bengali Chicken Curry** and **Join request**. Nine simulated peers have confirmed. Joining costs nothing.
4. Switch to **Partner**. In Ananya’s Kitchen choose **Make offer** and submit ₹89. Return to **Student**. Select the ₹97 all-inclusive offer. Check the 1 PM CampusDrop at Main Gate.
5. Choose **FoodPass** and **Confirm & pay ₹8**. One credit covers food. Alternatively, a demo wallet or UPI checkout would cost ₹97. No payment details are requested.
6. Switch to **Partner**. Choose **Accept order**, **Start preparing**, then **Mark ready**. Return to **Student**. Wait for two 20-second delivery steps or use the simulation controls.
7. At arrival show the pickup QR and choose **Simulate scan & collect**. Submit a rating. Verify 11 credits remain and collected savings rose by ₹66. The estimate compares ₹129 plus ₹30 with ₹8 plus a ₹1,699 / 20 credit value, rounded to the nearest rupee.
8. Open **Campus Operations** and select **Today**. Inspect kitchen volume, student savings and estimated trip cost. Historical samples are separate. Reset to repeat, especially after the 20-minute offer window. Reset invalidates other API sessions.

## Verification and further reading

Run `npm run typecheck`, `npm run lint`, `npm test` and `npm run build` here. For separate processes, run `npm --prefix backend start` and `npm --prefix frontend run dev` in separate terminals.

- [Backend architecture, operations and safeguards](backend/README.md)
- [API guide](backend/API.md) and [OpenAPI 3.1](backend/openapi.json)
- [Checks and limitations](backend/TEST_RESULTS.md)
- [Competition review for the connected application](backend/COMPETITION_COMPLIANCE.md)
- [Walkthrough and pilot discussion](frontend/DEMO_GUIDE.md) and [asset inventory](frontend/ASSETS.md)

The earlier frontend-only documentation records the offline milestone. The backend documents here supersede its proposed endpoints and any statement that the backend is empty. Keep all work private. No deployment, public sharing or automatic submission is included.
