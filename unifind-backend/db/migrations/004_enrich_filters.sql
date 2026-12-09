-- UniFind – Step 2: Add field_of_study column and ensure all filter columns exist
-- Safe to re-run (uses IF NOT EXISTS / DO NOTHING)

-- field_of_study: academic field categories for filtering
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS field_of_study VARCHAR(100);

-- Ensure language column exists (may already exist from earlier migration)
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS language VARCHAR(50);

-- Ensure degree_level column exists (may already exist from earlier migration)
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS degree_level VARCHAR(50);

-- Ensure study_mode column exists (may already exist from earlier migration)
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS study_mode VARCHAR(50);

-- Ensure tuition_fee_eur column exists (may already exist from earlier migration)
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS tuition_fee_eur INTEGER DEFAULT 0;

-- Add entrance_exam if not already added
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS entrance_exam VARCHAR(100);

-- Indexes for filter queries
CREATE INDEX IF NOT EXISTS major_field_of_study_idx ON major (field_of_study);
CREATE INDEX IF NOT EXISTS major_language_idx       ON major (language);
CREATE INDEX IF NOT EXISTS major_degree_level_idx   ON major (degree_level);
CREATE INDEX IF NOT EXISTS major_study_mode_idx     ON major (study_mode);
CREATE INDEX IF NOT EXISTS major_tuition_fee_idx    ON major (tuition_fee_eur);
CREATE INDEX IF NOT EXISTS major_entrance_exam_idx  ON major (entrance_exam);

-- Check constraint for field_of_study (optional - for data integrity)
-- Commented out to allow flexibility; uncomment if you want strict validation
-- ALTER TABLE major
--   ADD CONSTRAINT major_field_of_study_check
--   CHECK (field_of_study IN (
--     'IT & Computer Science',
--     'Economics & Business',
--     'Engineering & Technology',
--     'Medicine & Health',
--     'Arts & Design',
--     'Law & Public Policy',
--     'Social Sciences & Humanities',
--     'Natural Sciences',
--     'Agriculture & Environment'
--   ));