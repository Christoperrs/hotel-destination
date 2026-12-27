CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL DEFAULT 'guest' CHECK (role IN ('admin', 'guest')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rooms (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('bedroom', 'suite', 'meeting')),
  description TEXT NOT NULL,
  short_description TEXT NOT NULL,
  price NUMERIC(10, 2) NOT NULL,
  capacity INTEGER NOT NULL,
  size INTEGER NOT NULL,
  beds TEXT NOT NULL DEFAULT 'N/A',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  rating NUMERIC(3, 2) NOT NULL DEFAULT 5.0,
  review_count INTEGER NOT NULL DEFAULT 0,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  weekend_price_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.2,
  holiday_price_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.5,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  booking_ref TEXT NOT NULL UNIQUE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE RESTRICT,
  guest_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  guest_phone TEXT,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  adults INTEGER NOT NULL DEFAULT 1,
  children INTEGER NOT NULL DEFAULT 0,
  special_requests TEXT,
  total_price NUMERIC(10, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'checked_in', 'checked_out', 'cancelled')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  payment_method TEXT,
  paid_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_room_dates ON bookings (room_id, check_in, check_out);
CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings (user_id);

CREATE TABLE IF NOT EXISTS reviews (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'read', 'replied')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS hotel_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Seed default users (admin@example.com / admin123, user@example.com / user123)
INSERT INTO users (email, password_hash, first_name, last_name, phone, role)
VALUES
  ('admin@example.com', '$2a$10$4fbjIGS585Ekke9VW20XPelInO477mdpm2ikmNRTyr5yBzR72kIne', 'Admin', 'User', '+1 (212) 555-0100', 'admin'),
  ('user@example.com', '$2a$10$HD8R9F4W/OmnIpCAVuieFu.idqlwtZ0G6tZ4MevryGiOErrnshWG2', 'Regular', 'User', '+1 (212) 555-0199', 'guest')
ON CONFLICT (email) DO NOTHING;

-- Seed 6 LuxeStay rooms & meeting spaces
INSERT INTO rooms (id, name, type, description, short_description, price, capacity, size, beds, images, amenities, featured, rating, review_count, available, weekend_price_multiplier, holiday_price_multiplier)
VALUES
  (
    1,
    'Deluxe King Room',
    'bedroom',
    'Our Deluxe King Rooms offer the perfect blend of comfort and sophistication. Each room features a luxurious king-sized bed with premium Egyptian cotton linens, a spacious marble bathroom with a rainfall shower and deep soaking tub, and a cozy seating area. Large windows provide stunning city views, while soundproofing ensures a peaceful night''s sleep.',
    'Luxurious king room with city views and premium amenities',
    299,
    2,
    35,
    '1 King Bed',
    '["https://images.pexels.com/photos/164595/pexels-photo-164595.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/271624/pexels-photo-271624.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/775219/pexels-photo-775219.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2"]'::jsonb,
    '["wifi","tv","minibar","aircon","safe","workspace"]'::jsonb,
    true,
    4.8,
    124,
    true,
    1.25,
    1.50
  ),
  (
    2,
    'Premium Twin Room',
    'bedroom',
    'Perfect for families or friends traveling together, our Premium Twin Rooms offer two plush queen beds with high-thread-count linens and a selection of pillows for your comfort. The room features a dedicated work desk, a 55-inch smart TV, and a luxurious bathroom with premium toiletries. Enjoy the convenience of in-room climate control and blackout curtains for a restful night.',
    'Comfortable twin room ideal for families or groups',
    329,
    4,
    40,
    '2 Queen Beds',
    '["https://images.pexels.com/photos/237371/pexels-photo-237371.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/1457847/pexels-photo-1457847.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/279746/pexels-photo-279746.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2"]'::jsonb,
    '["wifi","tv","minibar","aircon","safe","workspace"]'::jsonb,
    false,
    4.7,
    98,
    true,
    1.20,
    1.50
  ),
  (
    3,
    'Executive Suite',
    'suite',
    'Experience unparalleled luxury in our spacious Executive Suite. The separate living and sleeping areas offer plenty of room to relax or entertain, while the premium king bed ensures a restful night. The marble bathroom features a walk-in shower, deep soaking tub, and double vanity. Additional amenities include a fully stocked wet bar, Nespresso machine, and exclusive access to our Executive Lounge with complimentary breakfast and evening canapés.',
    'Spacious suite with separate living area and lounge access',
    549,
    2,
    65,
    '1 King Bed',
    '["https://images.pexels.com/photos/276671/pexels-photo-276671.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/1743229/pexels-photo-1743229.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/271643/pexels-photo-271643.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2"]'::jsonb,
    '["wifi","tv","minibar","aircon","safe","workspace","lounge","bathtub","coffeemachine"]'::jsonb,
    true,
    4.9,
    86,
    true,
    1.30,
    1.60
  ),
  (
    4,
    'Boardroom',
    'meeting',
    'Our elegant Boardroom is perfect for executive meetings and small conferences. The room features a solid oak conference table that seats up to 12 people, ergonomic leather chairs, and state-of-the-art audiovisual equipment including a 75-inch 4K display for presentations. High-speed Wi-Fi, video conferencing capabilities, and adjustable lighting create the perfect environment for productive meetings.',
    'Professional meeting space for up to 12 executives',
    750,
    12,
    45,
    'N/A',
    '["https://images.pexels.com/photos/260928/pexels-photo-260928.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/416320/pexels-photo-416320.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/1181406/pexels-photo-1181406.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2"]'::jsonb,
    '["wifi","projector","videoconference","aircon","catering"]'::jsonb,
    false,
    4.8,
    42,
    true,
    0.80,
    0.70
  ),
  (
    5,
    'Presidential Suite',
    'suite',
    'The pinnacle of luxury, our Presidential Suite offers an unmatched experience for the most discerning guests. The expansive layout includes a master bedroom with a premium king bed, a separate living room, dining area for 8, and a fully equipped kitchenette. The marble bathroom features a steam shower, jetted tub, and luxury amenities. Enjoy panoramic views from your private balcony and personalized butler service available 24/7.',
    'Ultimate luxury suite with panoramic views and butler service',
    1299,
    4,
    120,
    '1 King Bed + Sofa Bed',
    '["https://images.pexels.com/photos/1579253/pexels-photo-1579253.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/262048/pexels-photo-262048.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/1457842/pexels-photo-1457842.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2"]'::jsonb,
    '["wifi","tv","minibar","aircon","safe","workspace","lounge","bathtub","coffeemachine","kitchen","balcony","butler"]'::jsonb,
    true,
    5.0,
    28,
    true,
    1.20,
    1.50
  ),
  (
    6,
    'Grand Ballroom',
    'meeting',
    'Our Grand Ballroom is a versatile space perfect for large conferences, elegant receptions, or gala dinners. The room can be configured in various layouts to accommodate up to 200 guests. Features include advanced audiovisual systems, customizable lighting, a built-in stage area, and dedicated event coordinators to ensure your event runs flawlessly. Adjacent pre-function space is perfect for registration or cocktail receptions.',
    'Versatile event space for up to 200 guests with full AV capabilities',
    2500,
    200,
    350,
    'N/A',
    '["https://images.pexels.com/photos/1405528/pexels-photo-1405528.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/3887985/pexels-photo-3887985.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2","https://images.pexels.com/photos/169647/pexels-photo-169647.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=2"]'::jsonb,
    '["wifi","projector","videoconference","aircon","catering","stage","lighting"]'::jsonb,
    true,
    4.9,
    56,
    true,
    1.50,
    1.80
  )
ON CONFLICT (id) DO NOTHING;

SELECT setval('rooms_id_seq', (SELECT COALESCE(MAX(id), 1) FROM rooms));

-- Seed default settings
INSERT INTO hotel_settings (key, value)
VALUES
  (
    'general',
    '{"hotelName":"LuxeStay Hotel","email":"info@luxestay.com","phone":"+1 (212) 555-1234","address":"1234 Luxury Avenue, Prestige District, New York, NY 10001","timezone":"America/New_York","currency":"USD"}'::jsonb
  ),
  (
    'booking',
    '{"checkInTime":"15:00","checkOutTime":"11:00","minAdvanceBooking":"1","maxAdvanceBooking":"365","cancellationPeriod":"48"}'::jsonb
  ),
  (
    'notifications',
    '{"emailNotifications":true,"smsNotifications":false,"bookingConfirmations":true,"cancellationNotices":true,"reviewReminders":true,"marketingEmails":false}'::jsonb
  )
ON CONFLICT (key) DO NOTHING;

-- Seed initial reviews
INSERT INTO reviews (room_id, author_name, rating, comment)
VALUES
  (1, 'Sarah Jenkins', 5, 'Immaculate room with breathtaking city views. The Egyptian cotton linens and marble soaking tub made our anniversary unforgettable.'),
  (3, 'Marcus Vance', 5, 'The Executive Lounge access and quiet workspace made my business trip effortless. Will definitely book again.'),
  (5, 'Elena Rostova', 5, 'Unmatched 24/7 butler service and panoramic balcony views. Truly the pinnacle of luxury hospitality.')
;
