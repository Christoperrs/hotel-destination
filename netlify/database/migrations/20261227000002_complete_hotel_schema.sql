-- Payments table (separating payment transactions from bookings)
CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL,
  method TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('pending', 'paid', 'refunded', 'failed')),
  transaction_ref TEXT NOT NULL UNIQUE,
  paid_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments (booking_id);

-- Promo codes / Special offers
CREATE TABLE IF NOT EXISTS promo_codes (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percent', 'fixed')),
  discount_value NUMERIC(10, 2) NOT NULL,
  min_nights INTEGER NOT NULL DEFAULT 1,
  valid_from DATE NOT NULL DEFAULT CURRENT_DATE,
  valid_until DATE NOT NULL DEFAULT (CURRENT_DATE + INTERVAL '1 year'),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add promo tracking columns to bookings (safe nullable/default)
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS promo_code TEXT,
  ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0;

-- Password reset tokens
CREATE TABLE IF NOT EXISTS password_resets (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Seed initial promo codes / special offers
INSERT INTO promo_codes (code, title, description, discount_type, discount_value, min_nights, active)
VALUES
  ('WELCOME15', 'Welcome Escapes', 'Enjoy 15% off your first luxury stay on any bedroom or suite.', 'percent', 15, 1, true),
  ('SUITE20', 'Extended Suite Retreat', 'Save 20% when booking 3 or more nights in our Executive or Presidential Suites.', 'percent', 20, 3, true),
  ('CORP100', 'Corporate Meeting Credit', 'Receive $100 off any Boardroom or Grand Ballroom reservation.', 'fixed', 100, 1, true)
ON CONFLICT (code) DO NOTHING;
