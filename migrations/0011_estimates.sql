-- One row for each estimate request. status: new (waiting for the estimator),
-- priced (final price sent), closed. low and high are the rough price the
-- customer saw. later is the price of each later visit when a repeat clean
-- starts with a deep one.
CREATE TABLE estimates (
  id INTEGER PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  service TEXT NOT NULL,
  job TEXT NOT NULL,
  answers TEXT NOT NULL,
  name TEXT NOT NULL,
  -- An email address or a phone number.
  contact TEXT NOT NULL,
  notes TEXT NOT NULL,
  photos INTEGER NOT NULL,
  low INTEGER NOT NULL,
  high INTEGER NOT NULL,
  later INTEGER,
  final INTEGER,
  reply TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  booking_id INTEGER REFERENCES bookings (id)
);
CREATE INDEX estimates_by_booking ON estimates (booking_id);
-- Repeat visits after a first deep clean cost less and take less time.
ALTER TABLE bookings ADD COLUMN later_price INTEGER;
ALTER TABLE bookings ADD COLUMN later_minutes INTEGER;
