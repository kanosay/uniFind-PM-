// Data invariants of a freshly seeded DB (needs PostgreSQL, not the HTTP stack).
//   npm run db:seed && node --test test/seed.invariants.test.js
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { pool } from '@unifind/shared/db';
import { PHD_UNIVERSITIES } from '../db/enrichment.js';

after(() => pool.end());
const PHD = [...PHD_UNIVERSITIES];
const count = async (where, params = []) =>
  (await pool.query(`SELECT count(*)::int AS n FROM major m JOIN university u ON u.id = m.university_id WHERE ${where}`, params)).rows[0].n;

test('PhD only at the 11 accredited universities', async () => {
  assert.equal(await count(`m.degree_level = 'Doctoral' AND u.name <> ALL($1)`, [PHD]), 0);
});

test('every accredited university has a PhD program', async () => {
  const { rows } = await pool.query(
    `SELECT DISTINCT u.name FROM major m JOIN university u ON u.id = m.university_id WHERE m.degree_level = 'Doctoral'`);
  assert.deepEqual(rows.map((r) => r.name).sort(), PHD.sort());
});

test('only allowed degree, language, study mode values; field set', async () => {
  assert.equal(await count(`m.degree_level IS NULL OR m.degree_level NOT IN ('Bachelor','Master','Doctoral')`), 0);
  assert.equal(await count(`m.language IS NULL OR m.language NOT IN ('Czech','English')`), 0);
  assert.equal(await count(`m.study_mode IS NULL OR m.study_mode NOT IN ('Full-time','Part-time / Combined','Online')`), 0);
  assert.equal(await count(`m.field_of_study IS NULL`), 0);
});

test('Czech-taught programs at public universities are free', async () => {
  assert.equal(await count(`u.type IN ('Public','State') AND m.language = 'Czech' AND m.tuition_fee_eur <> 0`), 0);
  assert.equal(await count(`m.tuition_fee_eur IS NULL OR m.tuition_fee_eur < 0 OR m.tuition_fee_eur > 16000`), 0);
});

test('every university has a description and website', async () => {
  const { rows } = await pool.query(`SELECT count(*)::int AS n FROM university WHERE note IS NULL OR website IS NULL`);
  assert.equal(rows[0].n, 0);
});

test('programs match their faculty (no medicine outside medical faculties)', async () => {
  const { rows } = await pool.query(
    `SELECT count(*)::int AS n FROM major m JOIN faculty f ON f.id = m.faculty_id
      WHERE (m.name ILIKE 'Dentistry%' OR m.name ILIKE 'General Medicine%') AND f.name NOT ILIKE '%Medicine%'`);
  assert.equal(rows[0].n, 0);
});

test('every university with Master programs offers a full-time Master', async () => {
  const { rows } = await pool.query(
    `SELECT u.name FROM university u WHERE EXISTS (SELECT 1 FROM major m WHERE m.university_id = u.id AND m.degree_level = 'Master')
       AND NOT EXISTS (SELECT 1 FROM major m WHERE m.university_id = u.id AND m.degree_level = 'Master' AND m.study_mode = 'Full-time')`);
  assert.deepEqual(rows.map((r) => r.name), []);
});

test('every major belongs to a faculty of its own university', async () => {
  const { rows } = await pool.query(
    `SELECT count(*)::int AS n FROM major m LEFT JOIN faculty f ON f.id = m.faculty_id
      WHERE f.id IS NULL OR f.university_id <> m.university_id`);
  assert.equal(rows[0].n, 0);
});
