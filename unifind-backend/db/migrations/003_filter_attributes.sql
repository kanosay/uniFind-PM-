-- UniFind – Step 1: Add filterable columns to major table
-- Safe to re-run (uses IF NOT EXISTS / DO NOTHING)

-- study_mode: 'Full-time', 'Combined', 'Part-time', 'Distance'
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS study_mode VARCHAR(50);

-- entrance_exam: 'No exam', 'SCIO / Entrance test', 'Creative portfolio', 'Aptitude test', 'Interview', 'State exam'
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS entrance_exam VARCHAR(100);

-- tuition_fee_eur: INTEGER, annual fee in EUR (0 = free/public Czech programs)
-- Kept separate from tuition_fee_eur_year for integer filter semantics; both can coexist.
ALTER TABLE major
  ADD COLUMN IF NOT EXISTS tuition_fee_eur INTEGER DEFAULT 0;

-- Helpful indexes for filter queries
CREATE INDEX IF NOT EXISTS major_language_idx       ON major (language);
CREATE INDEX IF NOT EXISTS major_degree_level_idx   ON major (degree_level);
CREATE INDEX IF NOT EXISTS major_study_mode_idx     ON major (study_mode);
CREATE INDEX IF NOT EXISTS major_tuition_fee_idx    ON major (tuition_fee_eur);
CREATE INDEX IF NOT EXISTS major_entrance_exam_idx  ON major (entrance_exam);

-- Backfill tuition_fee_eur from tuition_fee_eur_year where NULL/unset
UPDATE major
SET tuition_fee_eur = CASE
  WHEN tuition_fee_eur_year IS NULL THEN 0
  ELSE tuition_fee_eur_year::int
END
WHERE tuition_fee_eur IS NULL OR tuition_fee_eur = 0;