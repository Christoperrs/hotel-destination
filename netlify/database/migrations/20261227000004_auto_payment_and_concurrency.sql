-- Automatic Payment Gateway, Booking Expiry Hold, and Concurrency Hardening
-- Additive & idempotent; never modifies previously applied migrations.

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS cancellation_reason TEXT,
  ADD COLUMN IF NOT EXISTS payment_gateway TEXT,
  ADD COLUMN IF NOT EXISTS snap_token TEXT,
  ADD COLUMN IF NOT EXISTS payment_url TEXT;

ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS gateway TEXT DEFAULT 'internal',
  ADD COLUMN IF NOT EXISTS gateway_order_id TEXT,
  ADD COLUMN IF NOT EXISTS raw_payload JSONB;

CREATE INDEX IF NOT EXISTS idx_bookings_pending_expiry
  ON bookings (status, payment_status, expires_at)
  WHERE status = 'pending' AND payment_status = 'unpaid';

CREATE INDEX IF NOT EXISTS idx_payments_gateway_order
  ON payments (gateway_order_id)
  WHERE gateway_order_id IS NOT NULL;
