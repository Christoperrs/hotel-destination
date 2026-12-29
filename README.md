# LuxeStay — Multi-Tenant Hotel ERP & SaaS Platform

**LuxeStay** is a full-stack, multi-tenant Hospitality ERP & SaaS platform built with **React + Vite + Tailwind CSS**, **Netlify Functions (TypeScript)**, and **Netlify Database (Managed PostgreSQL)**.

It enables hotel owners to launch isolated hotel workspaces in seconds with a direct booking engine, automatic payment gateway integration (**Midtrans Snap + Webhook**), physical room unit inventory, Front Desk check-in/check-out, automated Housekeeping handoff, Guest Folios & printable Invoices, Dynamic Seasonal Pricing, Guest CRM & Loyalty, and executive RevPAR/ADR analytics.

---

## Key Features

### Public Booking & Guest Experience
- **Real-Time Unit Availability**: Filters room types against physical `room_units`, maintenance blocks (`out_of_order`), and active/unexpired reservations.
- **15-Minute Checkout Hold & Auto-Release**: Pending unpaid bookings hold a physical room unit for 15 minutes; abandoned holds are automatically ignored in availability checks and cleaned up by a scheduled cron job (`*/15 * * * *`).
- **Automatic Payment Gateway**: Supports **Midtrans Snap** (QRIS, Virtual Account, GoPay, Credit Card) with SHA-512 webhook verification and auto-polling confirmation, plus an automatic sandbox mode when Midtrans keys are not yet configured.
- **Promo Codes & Seasonal Pricing**: Server-authoritative nightly rate calculation combining weekend multipliers, priority-based seasonal `rate_rules`, and percentage/fixed `promo_codes`.
- **Guest Self-Service**: Authenticated reservation history (`/account/bookings`), privacy-protected public reservation tracker (`/track-booking` requiring booking ref + email), and printable itemized invoices.

### Hotel ERP Console (`/admin`)
- **Executive KPI Dashboard**: Live **Occupancy Rate (%)**, **ADR**, **RevPAR**, room vs. folio revenue breakdown, payment method breakdown, and **CSV export**.
- **Front Desk Operations**: Today's Arrivals, In-House, and Today's Departures queues with 1-click Check-In, Check-Out (auto-marks unit `dirty` & creates a Housekeeping turnover task), and Walk-In booking creation.
- **Physical Room Inventory & Housekeeping**: Track individual units (`101`, `102`, etc.) across `inspected`, `clean`, `cleaning`, `dirty`, and `out_of_order`, plus maintenance tickets that automatically block/unblock room availability.
- **Guest Folios & Invoices**: Add extra charges (room service, minibar, spa, laundry, etc.), process refunds, view the payment ledger, and print branded hotel invoices.
- **Guest CRM & Loyalty**: Automatic guest profile creation, loyalty points on payment, auto-upgrading VIP tiers (`standard` → `silver` → `gold` → `platinum`), and blacklist controls.
- **Multi-Tenant SaaS Onboarding (`/saas` & `/admin/tenants`)**: Self-service 14-day trial hotel workspace provisioning (`Starter`, `Professional`, `Enterprise` quotas) and Super-Admin tenant directory.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, React Router v6, Tailwind CSS, Lucide Icons, Vite 5 |
| **Backend API** | Netlify Functions v7 (`.mts` TypeScript, Esbuild bundler) |
| **Database** | Netlify Database (Managed PostgreSQL) via `@netlify/database` v2 |
| **Caching & Rate Limiting** | `@netlify/cache` (Durable CDN Cache + Tag Purging) & Netlify Edge Rate Limiting |
| **Security & Validation** | Zod v3, `bcryptjs`, `jsonwebtoken`, `HttpOnly` DB-backed Sessions, CSRF Origin Check |
| **Testing** | Vitest |

---

## Project Structure

```text
├── netlify/
│   ├── database/migrations/       # Sequential PostgreSQL migrations (auto-applied on deploy)
│   └── functions/
│       ├── _lib/                  # Shared DB pool, auth, RBAC, tenant, pricing, audit, Midtrans helpers
│       └── *.mts                  # Serverless API endpoints & scheduled cleanup cron
├── src/
│   ├── components/                # Navbar, Footer, Layout
│   ├── context/                   # TenantContext & AuthContext
│   ├── data/                      # Amenities catalog
│   ├── lib/                       # Cookie-based API fetch & idempotency key helpers
│   └── pages/                     # Public pages, SaaS onboarding, and ERP /admin modules
├── tests/                         # Vitest unit tests (pricing, RBAC, CSRF, Midtrans signatures)
├── docs/                          # Detailed architecture, API, and security documentation
├── netlify.toml                   # Build config, SPA fallback, HTTP security headers & CSP
└── package.json
```

---

## Documentation

- [Architecture, ERD & Flow Processes](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Security & High-Traffic Controls](docs/SECURITY.md)

---

## Local Development & Verification

### 1. Install Dependencies
```bash
npm install
```

### 2. Run Unit Tests, Typecheck & Build
```bash
npm run test                 # Run Vitest suite (pricing, RBAC, Zod, CSRF, Midtrans SHA-512)
npm run typecheck:functions  # Typecheck all Netlify Functions and _lib modules
npm run build                # Typecheck frontend and build production bundle to dist/
```

### 3. Local Full-Stack Dev (with Netlify CLI)
```bash
npx netlify-cli dev
```
*(Starts Vite, Netlify Functions, and local Netlify Database Postgres instance.)*

---

## Environment Variables (Netlify UI)

Configure these in **Project configuration → Environment variables** (scope: **Functions**):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `JWT_SECRET` | **Yes (Production)** | Random secret string (**min. 32 characters**) for signing session JWTs. Production fails closed if missing or shorter than 32 chars. |
| `MIDTRANS_SERVER_KEY` | Optional | Midtrans Server Key. If omitted, checkout uses built-in automatic sandbox settlement. |
| `MIDTRANS_CLIENT_KEY` | Optional | Midtrans Client Key for Snap integration. |
| `MIDTRANS_IS_PRODUCTION` | Optional | Set to `true` for live Midtrans production, or `false` for Midtrans Sandbox. |
| `NETLIFY_DB_URL` | Auto-provisioned | Automatically injected by Netlify Database on deploy. |

---

## Deployment on Netlify

1. Connect this repository to your Netlify project (**Build & deploy → Continuous deployment**).
2. Add `JWT_SECRET` (32+ chars) and optional Midtrans keys in **Environment variables**.
3. Trigger a deploy. Netlify automatically builds `dist/`, deploys all functions in `netlify/functions/`, provisions **Netlify Database**, and applies all migrations in `netlify/database/migrations/`.
4. In the **Midtrans Dashboard** (*Settings → Configuration → Payment Notification URL*), set:
   ```text
   https://<your-domain>/api/payments/webhook
   ```
