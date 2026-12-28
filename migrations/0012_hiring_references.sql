-- The first day an applicant could work, and their references as a JSON list.
ALTER TABLE applications ADD COLUMN available_by TEXT NOT NULL DEFAULT '';
ALTER TABLE applications ADD COLUMN refs TEXT NOT NULL DEFAULT '[]';
