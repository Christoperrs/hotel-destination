# Security & High-Traffic Controls

## 1. Authentication & Session Security
- **HttpOnly Cookie Sessions**: JWTs are never stored in `localStorage`. Sessions are issued as `HttpOnly; SameSite=Lax; Path=/` cookies (`luxestay_session`, with `Secure` enforced over HTTPS).
- **Revocable Sessions (`sessions` table)**: Every request validates the session token's SHA-256 hash against the `sessions` table (`revoked_at IS NULL AND expires_at > NOW() AND users.is_active = TRUE`). Logging out, resetting a password, deactivating a user, or changing a user's role immediately invalidates existing sessions.
- **Fail-Closed `JWT_SECRET`**: In `production` context, the backend throws if `JWT_SECRET` is missing or shorter than 32 characters.
- **Brute-Force Protection**: 5 consecutive failed logins lock the account for 15 minutes (`locked_until`) and record an `auth.login_blocked_locked` audit event.
- **Password Policy**: Registration, staff creation, and password resets require at least 8 characters with uppercase, lowercase, and numeric characters (`bcrypt` cost factor 10).
- **Password Reset Security**: Reset tokens are generated via `crypto.randomBytes(32)` and stored only as SHA-256 hashes with a 30-minute expiration.

---

## 2. Web & API Hardening
- **CSRF Protection**: State-changing cookie-authenticated requests (`POST`, `PUT`, `PATCH`, `DELETE`) verify the `Origin` header matches the request `Host` / `X-Forwarded-Host` (`verifyCsrfOrigin`).
- **HTTP Security Headers (`netlify.toml`)**:
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
  - `X-Frame-Options: DENY`
  - `X-Content-Type-Options: nosniff`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`
  - Strict `Content-Security-Policy` blocking inline scripts, `frame-ancestors 'none'`, and unauthorized connections.
- **Input Validation & Payload Limits**: All JSON bodies are bounded (`64 KB` max) and validated with strict Zod schemas. Image URLs are restricted to `http:` / `https:` (blocking `javascript:` and `data:` XSS vectors).
- **Rate Limiting**: Netlify Edge rate limiting is enabled on `auth-login`, `auth-register`, `auth-forgot-password`, `bookings`, `payments-create-session`, `reviews`, `contact`, and `tenants`.

---

## 3. Payment & Data Integrity
- **Midtrans Webhook Verification**: Incoming Midtrans notifications are verified using `crypto.timingSafeEqual` against the `SHA-512(order_id + status_code + gross_amount + MIDTRANS_SERVER_KEY)` signature.
- **Idempotency**: `bookings.idempotency_key` and `payments.idempotency_key` (with unique partial indexes) plus gateway `transaction_ref` checks prevent duplicate reservations or double-charging on retries.
- **PII Protection**: Unauthenticated reservation lookups (`/track-booking`) require both `bookingRef` and a matching `email`, and mask phone numbers and internal notes.

---

## 4. Role-Based Access Control (RBAC)

| Role | Scope | Capabilities |
| :--- | :--- | :--- |
| `super_admin` | Platform-wide | Manage all SaaS tenants, plans, quotas, and switch workspaces. |
| `property_admin` / `admin` | Single Tenant | Full control over own hotel property, staff, rooms, rates, promos, bookings, folios, and audit logs. |
| `manager` | Single Tenant | Manage rooms, units, rates, promos, bookings, front desk, housekeeping, CRM, analytics, and audit logs. |
| `receptionist` | Single Tenant | Front desk check-in/out, walk-in bookings, folio charges, guest CRM, messages, and unit status. |
| `housekeeping` | Single Tenant | View room units, update cleaning status, complete housekeeping tasks, and report maintenance. |
| `accountant` | Single Tenant | View bookings, manage folios/invoices, process refunds, view analytics/CSV, and inspect audit logs. |
| `guest` | Own Records | Book rooms, pay online, view own bookings & invoices, cancel pending/confirmed bookings. |
