# Architecture, ERD & Business Flows

## 1. Multi-Tenant SaaS Model

Every hotel workspace is represented by a row in `properties` (`slug`, `plan`, `subscription_status`, `max_room_units`, `max_staff`, `currency`, `tax_rate`).

- **Tenant Resolution**: Public endpoints resolve the active hotel from `X-Property-Slug` header or `?property=<slug>` query parameter (defaulting to `luxestay`).
- **Strict Tenant Isolation**: Authenticated staff (`property_admin`, `manager`, `receptionist`, `housekeeping`, `accountant`) are locked server-side to `authUser.propertyId` inside [`resolveProperty`](../netlify/functions/_lib/tenant.mts). Only `super_admin` can list and inspect multiple tenants.
- **Quota Enforcement**: Creating physical `room_units` or staff `users` validates against `properties.max_room_units` and `properties.max_staff`.

---

## 2. Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    PROPERTIES ||--o{ USERS : owns
    PROPERTIES ||--o{ ROOMS : offers
    PROPERTIES ||--o{ ROOM_UNITS : operates
    PROPERTIES ||--o{ BOOKINGS : manages
    PROPERTIES ||--o{ GUEST_PROFILES : tracks
    PROPERTIES ||--o{ RATE_RULES : configures
    PROPERTIES ||--o{ PROMO_CODES : issues
    PROPERTIES ||--o{ PROPERTY_SETTINGS : stores
    PROPERTIES ||--o{ AUDIT_LOGS : records

    ROOMS ||--o{ ROOM_UNITS : has_physical
    ROOMS ||--o{ BOOKINGS : reserved_for
    ROOMS ||--o{ REVIEWS : receives
    ROOM_UNITS ||--o{ BOOKINGS : assigned_to
    ROOM_UNITS ||--o{ HOUSEKEEPING_TASKS : cleaned_via
    ROOM_UNITS ||--o{ MAINTENANCE_TICKETS : repaired_via

    GUEST_PROFILES ||--o{ BOOKINGS : stays_in
    USERS ||--o{ SESSIONS : holds
    USERS ||--o{ PASSWORD_RESETS : requests
    USERS ||--o{ BOOKINGS : creates

    BOOKINGS ||--o{ FOLIO_ITEMS : incurs
    BOOKINGS ||--|| INVOICES : generates
    BOOKINGS ||--o{ PAYMENTS : paid_via
```

---

## 3. High-Traffic Booking & Payment Flow

### Zero Double-Booking Concurrency Strategy
1. **Idempotency**: Client sends `Idempotency-Key` header on `POST /api/bookings` and payments; duplicate retries return the original record without creating duplicates.
2. **Advisory + Row-Level Locking**: `POST /api/bookings` opens a PostgreSQL transaction (`withTransaction`), acquires `pg_advisory_xact_lock(property_id, room_id)` to serialize concurrent allocations for the same room type, then locks eligible `room_units` (`FOR UPDATE`).
3. **15-Minute Unpaid Hold**: Online `pending` bookings set `expires_at = NOW() + 15 minutes`. Expired holds are excluded from availability queries and automatically cancelled every 15 minutes by [`cleanup-expired-bookings.mts`](../netlify/functions/cleanup-expired-bookings.mts).

```mermaid
sequenceDiagram
    actor Guest
    participant UI as Booking & Payment UI
    participant API as Netlify Functions
    participant DB as PostgreSQL (Netlify DB)
    participant PG as Midtrans Snap / Webhook

    Guest->>UI: Select dates & room, submit booking
    UI->>API: POST /api/bookings (Idempotency-Key)
    API->>DB: BEGIN + pg_advisory_xact_lock + FOR UPDATE room_units
    DB-->>API: Assign free unit, create booking (15m expires_at) & invoice
    API-->>UI: 201 Created (bookingRef, expiresAt)

    UI->>API: POST /api/payments/create-session
    API->>PG: Create Snap transaction (15m expiry)
    PG-->>API: snapToken & redirectUrl
    API-->>UI: Return payment session + start countdown

    Guest->>PG: Complete QRIS / VA / Card payment
    PG->>API: POST /api/payments/webhook (SHA-512 signature_key)
    API->>DB: Verify signature + FOR UPDATE booking + insert payment + update invoice & loyalty
    DB-->>API: Confirmed & Paid
    UI->>API: Poll GET /api/bookings/:ref
    API-->>UI: Confirmed + Printable Invoice
```

---

## 4. Front Desk to Housekeeping Operational Flow

```mermaid
flowchart LR
    A[Confirmed Booking] --> B[Front Desk Check-In]
    B --> C[Add Folio Extras: Spa / Minibar / Service]
    C --> D[Settle Balance & Print Invoice]
    D --> E[Front Desk Check-Out]
    E --> F[Room Unit marked 'dirty' + Auto Turnover Task]
    F --> G[Housekeeping Cleans & Marks 'completed' / 'inspected']
    G --> H[Unit Ready for Next Guest]
```

---

## 5. CDN Caching Strategy
- **Public Read Endpoints** (`/api/rooms` without date params, `/api/rooms/:id`, `/api/promos`, `/api/reviews`, `/api/settings`, `/api/tenants?slug=...`): Cached at Netlify Edge & Durable Cache (`public, durable, s-maxage=60, stale-while-revalidate=300`) with explicit `Netlify-Vary` query/header keys and `Netlify-Cache-Tag`.
- **Automatic Invalidation**: Admin mutations (`POST`/`PATCH`/`DELETE` on rooms, units, promos, settings, tenants, maintenance blocks) immediately purge affected cache tags via `@netlify/cache`.
- **Uncached Private/Dynamic Endpoints**: Auth, bookings, folios, invoices, analytics, audit logs, and date-specific room availability always return `Cache-Control: private, no-store, max-age=0`.
