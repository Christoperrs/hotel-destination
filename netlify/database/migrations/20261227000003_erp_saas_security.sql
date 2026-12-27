-- Multi-Tenant Hotel ERP / SaaS & Security Migration
-- Additive & idempotent; never modifies previously applied migrations.

-- 1. Properties (Multi-tenant SaaS hotels)
CREATE TABLE IF NOT EXISTS properties (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'professional' CHECK (plan IN ('starter', 'professional', 'enterprise')),
  subscription_status TEXT NOT NULL DEFAULT 'active' CHECK (subscription_status IN ('trial', 'active', 'past_due', 'suspended')),
  max_room_units INTEGER NOT NULL DEFAULT 50,
  max_staff INTEGER NOT NULL DEFAULT 15,
  currency TEXT NOT NULL DEFAULT 'USD',
  tax_rate NUMERIC(5, 4) NOT NULL DEFAULT 0.1200,
  timezone TEXT NOT NULL DEFAULT 'America/New_York',
  contact_email TEXT NOT NULL,
  contact_phone TEXT,
  address TEXT,
  brand_color TEXT NOT NULL DEFAULT '#db8619',
  trial_ends_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

INSERT INTO properties (
  id, slug, name, plan, subscription_status, max_room_units, max_staff,
  currency, tax_rate, timezone, contact_email, contact_phone, address, brand_color
)
VALUES (
  1,
  'luxestay',
  'LuxeStay Hotel',
  'enterprise',
  'active',
  200,
  50,
  'USD',
  0.1200,
  'America/New_York',
  'info@luxestay.com',
  '+1 (212) 555-1234',
  '1234 Luxury Avenue, Prestige District, New York, NY 10001',
  '#db8619'
)
ON CONFLICT (id) DO NOTHING;

SELECT setval('properties_id_seq', (SELECT COALESCE(MAX(id), 1) FROM properties));

-- 2. Upgrade users table with RBAC roles, tenant scoping, and brute-force lockout fields
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('super_admin', 'property_admin', 'admin', 'manager', 'receptionist', 'housekeeping', 'accountant', 'guest'));

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS property_id INTEGER NOT NULL DEFAULT 1 REFERENCES properties(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP WITH TIME ZONE;

UPDATE users
SET role = 'super_admin'
WHERE LOWER(email) = 'admin@example.com' AND role = 'admin';

-- 3. Add property_id and ERP columns to existing tables
ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS property_id INTEGER NOT NULL DEFAULT 1 REFERENCES properties(id) ON DELETE CASCADE;

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS property_id INTEGER NOT NULL DEFAULT 1 REFERENCES properties(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS room_unit_id INTEGER,
  ADD COLUMN IF NOT EXISTS guest_profile_id INTEGER,
  ADD COLUMN IF NOT EXISTS subtotal_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS extras_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS checked_in_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS checked_out_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'direct';

DO $$
BEGIN
  ALTER TABLE bookings
    ADD CONSTRAINT bookings_source_check
    CHECK (source IN ('direct', 'walk_in', 'phone', 'ota', 'corporate'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS property_id INTEGER NOT NULL DEFAULT 1 REFERENCES properties(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS processed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE reviews
  ADD COLUMN IF NOT EXISTS property_id INTEGER NOT NULL DEFAULT 1 REFERENCES properties(id) ON DELETE CASCADE;

ALTER TABLE contact_messages
  ADD COLUMN IF NOT EXISTS property_id INTEGER NOT NULL DEFAULT 1 REFERENCES properties(id) ON DELETE CASCADE;

ALTER TABLE promo_codes
  ADD COLUMN IF NOT EXISTS property_id INTEGER NOT NULL DEFAULT 1 REFERENCES properties(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS max_uses INTEGER,
  ADD COLUMN IF NOT EXISTS times_used INTEGER NOT NULL DEFAULT 0;

ALTER TABLE promo_codes DROP CONSTRAINT IF EXISTS promo_codes_code_key;
CREATE UNIQUE INDEX IF NOT EXISTS idx_promo_codes_prop_code
  ON promo_codes (property_id, UPPER(code));

-- 4. Tenant-scoped settings (expand-and-contract from hotel_settings)
CREATE TABLE IF NOT EXISTS property_settings (
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (property_id, key)
);

INSERT INTO property_settings (property_id, key, value, updated_at)
SELECT 1, key, value, COALESCE(updated_at, NOW())
FROM hotel_settings
ON CONFLICT (property_id, key) DO NOTHING;

-- 5. Physical room inventory (room_units)
CREATE TABLE IF NOT EXISTS room_units (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  unit_number TEXT NOT NULL,
  floor INTEGER NOT NULL DEFAULT 1,
  housekeeping_status TEXT NOT NULL DEFAULT 'clean'
    CHECK (housekeeping_status IN ('clean', 'dirty', 'cleaning', 'inspected', 'out_of_order')),
  notes TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (property_id, unit_number)
);

INSERT INTO room_units (property_id, room_id, unit_number, floor, housekeeping_status)
VALUES
  (1, 1, '101', 1, 'clean'),
  (1, 1, '102', 1, 'clean'),
  (1, 1, '103', 1, 'inspected'),
  (1, 2, '201', 2, 'clean'),
  (1, 2, '202', 2, 'clean'),
  (1, 2, '203', 2, 'clean'),
  (1, 3, '301', 3, 'inspected'),
  (1, 3, '302', 3, 'clean'),
  (1, 4, 'B01', 1, 'clean'),
  (1, 5, '501', 5, 'inspected'),
  (1, 6, 'G01', 1, 'clean')
ON CONFLICT (property_id, unit_number) DO NOTHING;

DO $$
BEGIN
  ALTER TABLE bookings
    ADD CONSTRAINT bookings_room_unit_id_fkey
    FOREIGN KEY (room_unit_id) REFERENCES room_units(id) ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 6. Guest CRM & Loyalty profiles
CREATE TABLE IF NOT EXISTS guest_profiles (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  id_document_number TEXT,
  nationality TEXT,
  vip_tier TEXT NOT NULL DEFAULT 'standard' CHECK (vip_tier IN ('standard', 'silver', 'gold', 'platinum')),
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  total_stays INTEGER NOT NULL DEFAULT 0,
  total_spent NUMERIC(12, 2) NOT NULL DEFAULT 0,
  preferences TEXT,
  is_blacklisted BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE (property_id, email)
);

DO $$
BEGIN
  ALTER TABLE bookings
    ADD CONSTRAINT bookings_guest_profile_id_fkey
    FOREIGN KEY (guest_profile_id) REFERENCES guest_profiles(id) ON DELETE SET NULL;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 7. Dynamic seasonal rate rules
CREATE TABLE IF NOT EXISTS rate_rules (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  room_id INTEGER REFERENCES rooms(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  multiplier NUMERIC(5, 2) NOT NULL DEFAULT 1.00 CHECK (multiplier > 0 AND multiplier <= 10),
  priority INTEGER NOT NULL DEFAULT 10,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

INSERT INTO rate_rules (property_id, room_id, name, start_date, end_date, multiplier, priority, active)
SELECT 1, NULL, 'Peak Year-End Season', '2026-12-20'::date, '2027-01-05'::date, 1.45, 50, TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM rate_rules WHERE property_id = 1 AND name = 'Peak Year-End Season'
);

INSERT INTO rate_rules (property_id, room_id, name, start_date, end_date, multiplier, priority, active)
SELECT 1, NULL, 'Summer High Season', '2027-06-01'::date, '2027-08-31'::date, 1.15, 20, TRUE
WHERE NOT EXISTS (
  SELECT 1 FROM rate_rules WHERE property_id = 1 AND name = 'Summer High Season'
);

-- 8. Guest Folio extra charges & Invoices
CREATE TABLE IF NOT EXISTS folio_items (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('room_service', 'minibar', 'spa', 'laundry', 'transport', 'late_checkout', 'damage', 'other')),
  description TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  added_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL UNIQUE,
  room_subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  extras_subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'paid', 'partially_paid', 'void', 'refunded')),
  issued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 9. Housekeeping tasks & Maintenance tickets
CREATE TABLE IF NOT EXISTS housekeeping_tasks (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  room_unit_id INTEGER NOT NULL REFERENCES room_units(id) ON DELETE CASCADE,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  assigned_to_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  task_type TEXT NOT NULL DEFAULT 'turnover' CHECK (task_type IN ('turnover', 'stayover', 'deep_clean', 'inspection')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'inspected')),
  notes TEXT,
  completed_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS maintenance_tickets (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  room_unit_id INTEGER NOT NULL REFERENCES room_units(id) ON DELETE CASCADE,
  reported_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'critical')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  blocks_room BOOLEAN NOT NULL DEFAULT FALSE,
  resolved_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 10. Revocable Sessions & Security Audit Logs
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  ip_address TEXT,
  user_agent TEXT,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  revoked_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_email TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  ip_address TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 11. High-Traffic & Idempotency Indexes
CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_idempotency_key
  ON bookings (idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_idempotency_key
  ON payments (idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_bookings_prop_status_dates
  ON bookings (property_id, status, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_bookings_unit_dates
  ON bookings (room_unit_id, check_in, check_out) WHERE status != 'cancelled';
CREATE INDEX IF NOT EXISTS idx_bookings_prop_created
  ON bookings (property_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_room_units_prop_room
  ON room_units (property_id, room_id, housekeeping_status);
CREATE INDEX IF NOT EXISTS idx_folio_items_booking
  ON folio_items (booking_id);
CREATE INDEX IF NOT EXISTS idx_housekeeping_prop_status
  ON housekeeping_tasks (property_id, status);
CREATE INDEX IF NOT EXISTS idx_maintenance_prop_status
  ON maintenance_tickets (property_id, status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_prop_created
  ON audit_logs (property_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_active
  ON sessions (user_id, expires_at) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_rate_rules_prop_dates
  ON rate_rules (property_id, active, start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_guest_profiles_prop_email
  ON guest_profiles (property_id, LOWER(email));
