// Loads db/data/prague_universities_en.json into the database. Idempotent (safe to re-run).
//   node db/seed.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from '@unifind/shared/db';
import {
  PHD_UNIVERSITIES, UNIVERSITY_PROFILES, buildProgramRows, feeFor, feeNote, normalizeLanguage, normalizeStudyMode, programsForFaculty,
} from './enrichment.js';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data/prague_universities_en.json');
const { universities } = JSON.parse(fs.readFileSync(file, 'utf8'));
const blank = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());

const DEFAULT_FIELD = 'Social Sciences & Humanities';

// Clean up the hand-written base majors (majors_seed.sql) with the same rules as generated ones.
async function normalizeBaseMajors(c) {
  // majors_seed.sql hardcodes university ids for the private schools that don't match the real ids, so those rows
  // land on the wrong university with no faculty. Drop them; insertPrograms() covers those schools by faculty name.
  const dropped = await c.query('DELETE FROM major WHERE faculty_id IS NULL');
  if (dropped.rowCount) console.log(`Dropped ${dropped.rowCount} base majors with no matching faculty (wrong ids in majors_seed.sql).`);
  const { rows } = await c.query(
    `SELECT m.id, m.name, m.degree_level, m.language, m.study_mode, f.name AS faculty, u.name AS uni, u.type
       FROM major m JOIN university u ON u.id = m.university_id LEFT JOIN faculty f ON f.id = m.faculty_id`);
  for (const r of rows) {
    const field = programsForFaculty(r.name)[0]?.field ?? programsForFaculty(r.faculty ?? '')[0]?.field ?? DEFAULT_FIELD;
    const degree = r.degree_level === 'Doctoral' && !PHD_UNIVERSITIES.has(r.uni) ? 'Master' : r.degree_level ?? 'Bachelor';
    const language = normalizeLanguage(r.language, r.uni);
    await c.query(
      `UPDATE major SET degree_level = $1, language = $2, study_mode = $3, tuition_fee_eur = $4, field_of_study = $5 WHERE id = $6`,
      [degree, language, normalizeStudyMode(r.study_mode), feeFor({ uniType: r.type, uniName: r.uni, language, field, name: r.name, faculty: r.faculty ?? '', degree }), field, r.id]);
  }
  return rows.length;
}

// Add rule-based programs per faculty; skip names a faculty already has from the base seed.
async function insertPrograms(c) {
  const { rows: unis } = await c.query('SELECT id, name, type FROM university ORDER BY id');
  const { rows: faculties } = await c.query('SELECT id, university_id, name FROM faculty ORDER BY id');
  let inserted = 0;
  for (const u of unis) {
    const rows = buildProgramRows(u, faculties.filter((f) => f.university_id === u.id));
    if (!rows.length) continue;
    const res = await c.query(
      `INSERT INTO major (university_id, faculty_id, name, degree_level, language, study_mode, tuition_fee_eur, field_of_study, tags)
       SELECT x.university_id, x.faculty_id, x.name, x.degree_level, x.language, x.study_mode, x.tuition_fee_eur, x.field_of_study, x.tags
         FROM jsonb_to_recordset($1::jsonb) AS x(university_id int, faculty_id int, name text, degree_level text, language text,
              study_mode text, tuition_fee_eur int, field_of_study text, tags text[])
        WHERE NOT EXISTS (SELECT 1 FROM major m WHERE m.faculty_id = x.faculty_id AND lower(m.name) = lower(x.name))`,
      [JSON.stringify(rows)]);
    inserted += res.rowCount;
  }
  return inserted;
}

async function applyProfiles(c) {
  for (const [name, p] of Object.entries(UNIVERSITY_PROFILES)) {
    await c.query(
      `UPDATE university SET note = $1, website = $2, address = COALESCE(address, $3), updated_at = now() WHERE name = $4`,
      [`${p.note} ${feeNote(name)}`, p.website, `Prague – ${p.district}`, name]);
  }
}

async function printSummary(c) {
  const q = async (sql) => (await c.query(sql)).rows;
  const [{ n }] = await q('SELECT count(*)::int AS n FROM major');
  console.log(`Total majors: ${n}`);
  console.log('By language:', (await q(`SELECT language, count(*)::int AS n FROM major GROUP BY 1 ORDER BY 1`)).map((r) => `${r.language}=${r.n}`).join(', '));
  console.log('PhD programs:', (await q(`SELECT u.abbreviation AS a, count(*)::int AS n FROM major m JOIN university u ON u.id = m.university_id
    WHERE m.degree_level = 'Doctoral' GROUP BY 1 ORDER BY 1`)).map((r) => `${r.a}=${r.n}`).join(', '));
}

await withTransaction(async (c) => {
  let faculties = 0;
  // Truncate all tables that seed.js populates. CASCADE handles foreign keys.
  await c.query('TRUNCATE TABLE university, test_question, major RESTART IDENTITY CASCADE');
  for (const u of universities) {
    const { rows } = await c.query(
      `INSERT INTO university (name, abbreviation, type, category, address, website, note)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (name) DO UPDATE SET
         abbreviation = EXCLUDED.abbreviation, type = EXCLUDED.type, category = EXCLUDED.category,
         address = EXCLUDED.address, website = EXCLUDED.website, note = EXCLUDED.note, updated_at = now()
       RETURNING id`,
      [u.name, blank(u.abbreviation), u.type, u.category, blank(u.address), blank(u.website), blank(u.note)],
    );
    const universityId = rows[0].id;
    for (const f of u.faculties ?? []) {
      await c.query(
        `INSERT INTO faculty (university_id, name, abbreviation, city, unit_type)
         VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (university_id, name) DO UPDATE SET
           abbreviation = EXCLUDED.abbreviation, city = EXCLUDED.city, unit_type = EXCLUDED.unit_type`,
        [universityId, f.name, blank(f.abbreviation), blank(f.city), f.unit_type],
      );
      faculties++;
    }
  }

  // Global ranking sources named in the PBS (entries are loaded in a later task, PBS 11.3).
  await c.query(
    `INSERT INTO ranking_source (code, name, url) VALUES
       ('QS',   'QS World University Rankings', 'https://www.topuniversities.com/world-university-rankings'),
       ('THE',  'Times Higher Education World University Rankings', 'https://www.timeshighereducation.com/world-university-rankings'),
       ('ARWU', 'Academic Ranking of World Universities (Shanghai)', 'https://www.shanghairanking.com/rankings/arwu')
     ON CONFLICT (code) DO NOTHING`,
  );

  // Seed test questions for the Career Guidance Test
  const questionsFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data/test_questions_seed.sql');
  const questionsSql = fs.readFileSync(questionsFile, 'utf8');
  await c.query(questionsSql);
  console.log('Seeded test questions.');

  // Seed majors with tags for career test matching (base seed)
  const majorsFile = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data/majors_seed.sql');
  const majorsSql = fs.readFileSync(majorsFile, 'utf8');
  await c.query(majorsSql);
  const { rows: majorCount } = await c.query('SELECT COUNT(*)::int AS n FROM major');
  console.log(`Seeded ${majorCount[0].n} base majors with career tags.`);

  const normalized = await normalizeBaseMajors(c);
  const inserted = await insertPrograms(c);
  await applyProfiles(c);
  console.log(`Normalized ${normalized} base majors, added ${inserted} rule-based programs.`);
  await printSummary(c);

  // Optional admin account for local development.
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    await c.query(
      `INSERT INTO app_user (email, password_hash, display_name, role)
       VALUES ($1, $2, 'Administrator', 'admin') ON CONFLICT (email) DO NOTHING`,
      [ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10)],
    );
    console.log(`Admin account ensured: ${ADMIN_EMAIL}`);
  }
  console.log(`Seeded ${universities.length} universities and ${faculties} faculties/units.`);
});

await pool.end();
