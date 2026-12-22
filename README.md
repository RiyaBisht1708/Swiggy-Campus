# Swiggy Campus

A responsive hackathon prototype for campus celebrations and weekly student meal planning.

## Overview

Swiggy Campus helps students:

- Plan parties, café outings and group celebrations.
- Discover restaurants, choose menus and estimate event costs.
- Split group expenses using equal, custom, item-wise or percentage shares.
- Plan breakfast, lunch, snacks and dinner across a seven-day week.
- Track student offers, delivery charges and weekly spending.

This is a prototype. Campus login, payments, reservations, and catalogue availability are simulated. Optional Swiggy Food and Dineout discovery uses the official MCP OAuth flow when a user connects their own Swiggy account.

## Features

- **Swiggy Celebrations:** guided event details, venue discovery, menu and package selection, decorations, chat, booking state and final estimate.
- **Swiggy Campus AI assistant:** a persistent chat panel on all routes with context-aware rule parsing and live catalogue recommendations.
- **Rule-based menu recommendation:** uses restaurant menu prices and serving sizes, guest count, budget, distance, capacity, cuisine and dietary preferences.
- **Split Bill:** participant management, all four splitting methods, payment states, settlement summaries and paise-safe rounding.
- **Campus Buddy:** weekly budget, meal calendar, restaurant and menu editing, skip/cancel actions, pause/resume, student verification and offer calculations.
- **Persistent prototype data:** profile, celebrations, meal plans and split bills are stored in browser `localStorage`.

## Technology stack

- React 18
- TypeScript 5.6
- Vite 6
- React Router 6
- Tailwind CSS 4
- Lucide React
- Browser localStorage
- Node.js MCP backend using the official Model Context Protocol TypeScript SDK

## Project structure

- `src/App.tsx` — application shell, navigation and routes
- `src/pages/` — Landing, Celebrations, Campus Buddy and Split Bill screens
- `src/components/` — shared UI and error boundary
- `src/services/data.ts` — mock restaurants, menus, packs and cutoffs
- `src/services/logic.ts` — menu recommendation, totals and browser persistence
- `src/services/recommendations.ts` — shared venue-ranking engine and prototype assistant intent handling
- `src/components/CampusAssistant.tsx` — floating, persistent assistant UI
- `src/data/restaurants.ts` — extended rich restaurant catalog retained for future integration
- `src/types/index.ts` — shared product and split-expense types
- `public/images/` — local food and venue photographs

## Prerequisites

- Node.js 18, 20 or newer
- npm 9 or newer

## Installation

If receiving a ZIP:

```bash
unzip swiggy-campus-final.zip
cd swiggy-campus-final
npm install
```

If cloning a repository:

```bash
git clone <repository-url>
cd swiggy-campus
npm install
```

## Environment configuration

No environment variables are required for demo mode. For a production OAuth deployment, set `SWIGGY_MCP_REDIRECT_BASE_URL` to the exact HTTPS origin that Swiggy has allowlisted. See `.env.example`.

Saved-address Dineout search additionally requires a server-only `GOOGLE_MAPS_GEOCODING_API_KEY` with the Google Maps Geocoding API enabled. Restrict the key to that API; use `.env.local` for local Vite development and the server process environment in production. Never expose it through a `VITE_` variable. The selected address line is sent to Google only after the user selects that saved address and searches.

Optional future AI/payment configuration can be declared in `.env.local` using names documented in `.env.example`. Vite variables intended for browser code must begin with `VITE_`.

Never place private API keys in `VITE_` variables.

## Run locally

```bash
npm run dev
```

Open Vite at `http://localhost:5173/` for the local OAuth callback.

Routes:

- `/` — landing page
- `/celebrations` — celebrations and café outings
- `/buddy` — weekly meal planner
- `/split` — group expense dashboard

## Production build

```bash
npm run build
npm run preview
```

The build performs TypeScript checking and creates `dist/`.

## Swiggy MCP discovery (local development)

The Campus Buddy page can search Swiggy Food and load a menu after a student selects an open restaurant. Café discovery can search Swiggy Dineout and load details after a restaurant is selected. Dineout can use browser geolocation or a saved Swiggy Food address. Saved addresses are revalidated through the authenticated Food MCP connection, then the selected address line is geocoded server-side by Google; only validated latitude/longitude are sent to Dineout. The user must select an address, and no coordinates are inferred from the prototype's campus-area labels. These read-only panels show live results only after successful MCP tool calls. The existing weekly meal planner and café catalogue remain visibly demo data.

Each browser gets a separate, HttpOnly local session. OAuth client registration, PKCE state/verifier, access tokens, and rotating refresh tokens are held only in the Node process memory and are never sent to frontend code or written to disk. A server restart requires re-authentication. This local session store is not suitable for a production multi-user or multi-instance deployment.

To connect locally:

1. Start the app at `http://localhost:5173/`.
2. In Campus Buddy or café discovery, choose **Connect Swiggy Food** or **Connect Swiggy Dineout** and complete Swiggy's OAuth consent.
3. For browser-location Dineout searches, grant browser location permission when prompted. For saved-address searches, connect Swiggy Food, select a saved address and configure the server-side Google Geocoding key.
4. Select a returned restaurant to load its menu or details.

The MCP integration is limited to `get_addresses`, `search_restaurants`, `get_restaurant_menu`, `search_restaurants_dineout`, and `get_restaurant_details`. It does not place orders or book tables. Swiggy production access and exact OAuth redirect-URI allowlisting are required before production use. A production deployment also needs real user identity, encrypted durable per-user token storage, HTTPS, consent/data-retention controls, rate-limit handling, monitoring, and Swiggy's applicable developer/enterprise approval.

## AI recommendation engine

Recommendations and chat are deterministic prototypes, not generative AI. `recommend()` in `src/services/logic.ts` reads menu items from `src/services/data.ts`, filters for dietary preference, chooses dishes and quantities from serving sizes, then tries progressively cheaper menu combinations until the budget is met. `getRestaurantRecommendations()` in `src/services/recommendations.ts` ranks eligible partners using capacity, cuisine, distance, decoration capability, menu budget and rating. The chat assistant parses common budget, guest, cuisine, occasion and preference phrases, then calls the same recommendation service used by Celebrations.

No restaurant price or menu item is generated outside the mock catalogue. The UI explicitly labels the logic as prototype recommendation logic.

To add a real AI provider later:

1. Keep the mock catalogue and menu data server-side.
2. Add a backend endpoint that accepts guest count, budgets and dietary preferences.
3. Return a strict JSON menu plan sourced only from approved catalogue IDs.
4. Validate quantities, prices and totals on the server.
5. Store provider credentials as private server environment variables.

## Mock data and demo behaviour

The following are simulated:

- Student verification code `123456`
- Location changes and mock distance offsets
- Restaurant availability and reservation slots
- Partner chat replies
- Quote requests and booking confirmations
- Payment reminders and payment confirmations
- Meal scheduling, status and cutoffs

No real order, reservation or payment is placed.

## Team development

```bash
git checkout -b feature/your-change
npm install
npm run dev
npm run build
git add .
git commit -m "Describe the change"
git push origin feature/your-change
```

Open a pull request and include a screenshot and test steps. Do not commit `.env`, `.env.local`, credentials or `node_modules`.

## Known limitations

- No backend or database is included.
- Browser localStorage is not shared across devices.
- Images are local demo assets; a production launch requires licensed or partner-approved photography.
- Split Bill payment states are demonstrations, not financial transactions.
- Restaurant availability and preparation cutoffs are mock values.
- Student verification is simulated.
- Real AI, authentication, payment, chat and booking providers require backend integration.
