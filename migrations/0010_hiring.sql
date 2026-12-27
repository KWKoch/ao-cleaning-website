CREATE TABLE applications (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  job TEXT NOT NULL,
  stage TEXT NOT NULL DEFAULT 'New',
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT NOT NULL,
  town TEXT NOT NULL,
  days TEXT NOT NULL,
  times TEXT NOT NULL,
  experience TEXT NOT NULL,
  transportation TEXT NOT NULL,
  about TEXT NOT NULL,
  resume_key TEXT,
  resume_name TEXT,
  resume_type TEXT
);
CREATE INDEX applications_created ON applications (created_at);
CREATE INDEX applications_email ON applications (email, job);

CREATE TABLE application_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  application_id TEXT NOT NULL REFERENCES applications (id),
  created_at TEXT NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX application_notes_application ON application_notes (application_id);
