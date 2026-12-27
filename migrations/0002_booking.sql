-- status: requested (waiting for the owner), confirmed, needs_time (a repeat
-- visit that clashed), declined, cancelled. Requested and confirmed hold the
-- calendar. Dates are YYYY-MM-DD and times minutes after midnight, Salem time.
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  service TEXT NOT NULL,
  visit TEXT NOT NULL,
  status TEXT NOT NULL,
  date TEXT NOT NULL,
  start_min INTEGER NOT NULL,
  end_min INTEGER NOT NULL,
  crew INTEGER NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT NOT NULL,
  town TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  -- What the customer entered, as JSON pairs of question and answer.
  answers TEXT NOT NULL,
  -- Equal for a fixed price, different for a range, empty when there is none.
  price_low INTEGER,
  price_high INTEGER,
  frequency TEXT NOT NULL DEFAULT 'once',
  -- Repeat visits point at the first booking; it keeps the pattern's start.
  series_id INTEGER REFERENCES bookings (id),
  series_no INTEGER,
  repeat_from TEXT,
  repeat_start INTEGER,
  repeat_on INTEGER NOT NULL DEFAULT 0,
  owner_note TEXT NOT NULL DEFAULT '',
  reminded INTEGER NOT NULL DEFAULT 0,
  UNIQUE (series_id, series_no)
);
CREATE INDEX bookings_by_date ON bookings (date, status);
ALTER TABLE form_hits ADD COLUMN seen_at TEXT NOT NULL DEFAULT '2000-01-01';
