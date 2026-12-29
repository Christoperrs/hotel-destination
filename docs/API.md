# REST API Reference

All API routes are served under `/api/*` via Netlify Functions.
Multi-tenant requests include the `X-Property-Slug` header (defaults to `luxestay`).
Authenticated browser requests use an `HttpOnly` cookie (`luxestay_session`) with CSRF `Origin` validation.

---

## Authentication & Sessions

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public (Rate-limited) | Authenticates user, enforces brute-force lockout, sets `luxestay_session` cookie. |
| `POST` | `/api/auth/register` | Public (Rate-limited) | Registers guest user, syncs `guest_profiles`, sets session cookie. |
| `GET` | `/api/auth/me` | Authenticated | Validates live DB session and returns `{ user, property }`. |
| `POST` | `/api/auth/logout` | Optional | Revokes current session in DB and clears cookie. |
| `POST` | `/api/auth/forgot-password` | Public (Rate-limited) | Generates SHA-256 hashed reset token (`action: "request"`) or resets password & revokes all sessions (`action: "reset"`). |

---

## Multi-Tenant SaaS & Health

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Verifies PostgreSQL connectivity and returns `dbLatencyMs`. |
| `GET` | `/api/tenants?slug=...` | Public (Cached) | Returns public property branding, currency, and tax rate. |
| `GET` | `/api/tenants?list=true` | `super_admin` | Lists all SaaS hotel tenants with usage quotas and revenue. |
| `POST` | `/api/tenants` | Public (Rate-limited) | Self-service SaaS hotel onboarding (creates tenant, starter rooms/units, settings, and `property_admin`). |
| `PATCH` | `/api/tenants` | `super_admin` / `property_admin` | Updates property details, plan, or subscription status (`super_admin` only for plan/quotas). |

---

## Rooms, Physical Units & Dynamic Rates

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/rooms` | Public | Lists rooms; when `checkIn` & `checkOut` are passed, computes real-time available units excluding active & unexpired holds. |
| `POST` | `/api/rooms` | `property_admin`, `manager` | Creates room type and optional initial `room_units` (checks SaaS quota). |
| `GET` | `/api/rooms/:id` | Public (Cached) | Room details, physical units summary, and reviews. |
| `PATCH` / `DELETE` | `/api/rooms/:id` | `property_admin`, `manager` | Updates or deletes a room type and purges CDN cache. |
| `GET` | `/api/room-units` | Staff | Lists physical units and current in-house guest. |
| `POST` / `DELETE` | `/api/room-units` | `property_admin`, `manager` | Adds (within SaaS quota) or removes a physical unit. |
| `PATCH` | `/api/room-units` | `property_admin`, `manager`, `receptionist`, `housekeeping` | Updates unit `housekeeping_status` and notes. |
| `GET` | `/api/rate-rules` | Public | Lists seasonal rate multiplier rules for the property. |
| `POST` / `PATCH` / `DELETE` | `/api/rate-rules` | `property_admin`, `manager` | Manages seasonal rate rules. |

---

## Bookings, Folios, Invoices & Payments

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/bookings` | Authenticated | Paginated bookings (`?page=&limit=&status=&search=&filter=arrivals\|in_house\|departures`). Guests see only their own bookings. |
| `POST` | `/api/bookings` | Public / Staff (Rate-limited) | Transactional booking with `Idempotency-Key`, advisory lock, unit allocation, promo & seasonal rate calculation, CRM upsert, and invoice creation. |
| `GET` | `/api/bookings/:id` | Owner / Staff / `ref+email` | Fetches booking details (public lookup by `bookingRef` requires matching `?email=`). |
| `PATCH` | `/api/bookings/:id` | Owner / Staff | Transitions booking status (`checked_in`, `checked_out`, `cancelled`), captures payment (`action: "pay"`), or refunds (`action: "refund"` by Finance/Manager). |
| `POST` | `/api/payments/create-session` | Owner / Staff / `ref+email` | Creates Midtrans Snap session (or `sandbox_auto` session if unconfigured). |
| `POST` | `/api/payments/webhook` | Midtrans Signature / Sandbox | Verifies Midtrans SHA-512 `signature_key` and idempotently settles or cancels booking. |
| `GET` / `POST` / `DELETE` | `/api/folios` | Staff (GET also Owner) | Manages guest folio extra charges and recalculates invoice totals. |
| `GET` | `/api/invoices` | Owner / Staff / `ref+email` | Returns full itemized hotel invoice with folio items and payment ledger. |

---

## Housekeeping, CRM, Analytics, Promos & Admin

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` / `POST` / `PATCH` | `/api/housekeeping` | Staff | Manages cleaning tasks (`?type=tasks`) and maintenance tickets (`?type=maintenance`). |
| `GET` / `PATCH` | `/api/guests` | `property_admin`, `manager`, `receptionist`, `accountant` | Paginated Guest CRM directory, VIP tier, loyalty points, and blacklist toggle. |
| `GET` | `/api/analytics` | `property_admin`, `manager`, `accountant`, `receptionist` | Returns Occupancy %, ADR, RevPAR, revenue breakdown, or CSV export (`?format=csv`). |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/promos` | Public (`GET`) / Admin (`POST`/`PATCH`/`DELETE`) | Validates promo codes (`?code=&nights=`) and manages offers. |
| `GET` / `POST` | `/api/reviews` | Public (Rate-limited `POST`) | Lists and submits room reviews, recalculating average ratings. |
| `GET` / `POST` / `PATCH` | `/api/contact` | Public (`POST`) / Staff (`GET`/`PATCH`) | Submits and manages concierge/contact inquiries. |
| `GET` / `POST` / `PATCH` / `DELETE` | `/api/users` | `property_admin`, `manager` | Paginated staff & user management with RBAC and session revocation. |
| `GET` / `PUT` | `/api/settings` | Public (`GET`) / `property_admin`, `manager` (`PUT`) | Tenant-scoped property settings. |
| `GET` | `/api/audit-logs` | `property_admin`, `manager`, `accountant` | Paginated immutable security audit trail. |
