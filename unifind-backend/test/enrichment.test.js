// Unit tests for the deterministic seed rules (no DB needed).
//   node --test test/enrichment.test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import {
  FEE_SOURCES, PHD_UNIVERSITIES, feeFor, UNIVERSITY_PROFILES, buildProgramRows, degreesFor,
  normalizeStudyMode, programsForFaculty,
} from '../db/enrichment.js';

const { universities } = JSON.parse(fs.readFileSync(new URL('../db/data/prague_universities_en.json', import.meta.url), 'utf8'));
const FIELDS = new Set(['IT & Computer Science', 'Economics & Business', 'Engineering & Technology', 'Medicine & Health',
  'Arts & Design', 'Law & Public Policy', 'Social Sciences & Humanities', 'Natural Sciences', 'Agriculture & Environment']);
const MODES = new Set(['Full-time', 'Part-time / Combined', 'Online']);
const rowsFor = (u, i) => buildProgramRows({ id: i + 1, name: u.name, type: u.type },
  (u.faculties ?? []).map((f, j) => ({ id: (i + 1) * 100 + j, name: f.name })));

test('law faculty gets law programs, never medicine', () => {
  const p = programsForFaculty('Faculty of Law');
  assert.ok(p.some((x) => x.name === 'Law'));
  assert.ok(p.every((x) => x.field !== 'Medicine & Health'));
});

test('medical faculty offers long-cycle General Medicine', () => {
  const gm = programsForFaculty('First Faculty of Medicine').find((x) => x.name === 'General Medicine');
  assert.ok(gm);
  assert.equal(gm.longCycle, true);
});

test('art history department stays in arts/humanities', () => {
  const p = programsForFaculty('Department of Art History and Theory');
  assert.ok(p.length > 0);
  assert.ok(p.every((x) => ['Arts & Design', 'Social Sciences & Humanities'].includes(x.field)));
});

test('degree ladder respects PhD accreditation', () => {
  assert.deepEqual(degreesFor('Pan-European University', false), ['Bachelor', 'Master']);
  assert.deepEqual(degreesFor('Charles University', true), ['Master', 'Doctoral']);
  assert.equal(PHD_UNIVERSITIES.size, 11);
});

test('every generated row has valid, rule-consistent values', () => {
  universities.forEach((u, i) => {
    for (const r of rowsFor(u, i)) {
      assert.ok(['Bachelor', 'Master', 'Doctoral'].includes(r.degree_level), r.name);
      if (r.degree_level === 'Doctoral') assert.ok(PHD_UNIVERSITIES.has(u.name), `${u.name} has PhD`);
      assert.ok(['Czech', 'English'].includes(r.language));
      assert.ok(MODES.has(r.study_mode), r.study_mode);
      assert.ok(FIELDS.has(r.field_of_study), r.field_of_study);
      assert.ok(Array.isArray(r.tags) && r.tags.length > 0);
      const isPublic = u.type === 'Public' || u.type === 'State';
      if (isPublic && r.language === 'Czech') assert.equal(r.tuition_fee_eur, 0, r.name);
      assert.ok(r.tuition_fee_eur >= 0 && r.tuition_fee_eur <= 25000, `${r.name} ${r.tuition_fee_eur}`);
      if (!isPublic) assert.ok(r.tuition_fee_eur > 0, `${u.name} ${r.name} private programs are never free`);
    }
  });
});

test('every accredited university gets at least one PhD row', () => {
  universities.forEach((u, i) => {
    if (PHD_UNIVERSITIES.has(u.name)) assert.ok(rowsFor(u, i).some((r) => r.degree_level === 'Doctoral'), u.name);
  });
});

test('output is deterministic and has no duplicate (faculty, name)', () => {
  universities.forEach((u, i) => {
    const a = rowsFor(u, i);
    assert.equal(JSON.stringify(a), JSON.stringify(rowsFor(u, i)));
    const keys = a.map((r) => `${r.faculty_id}|${r.name}`);
    assert.equal(new Set(keys).size, keys.length, u.name);
  });
});

test('bachelor-only colleges get only Bachelor rows; ARCHIP is English-taught', () => {
  const byName = (n) => { const i = universities.findIndex((u) => u.name === n); return rowsFor(universities[i], i); };
  for (const n of ['Art & Design Institute', 'Medical College', 'College of Physical Education and Sport Palestra']) {
    const rows = byName(n);
    assert.ok(rows.length > 0 && rows.every((r) => r.degree_level === 'Bachelor'), n);
  }
  assert.ok(byName('Architectural Institute in Prague').every((r) => r.language === 'English'));
});

test('every program is offered full-time; private schools also offer combined study', () => {
  universities.forEach((u, i) => {
    const rows = rowsFor(u, i);
    for (const level of ['Bachelor', 'Master']) {
      const lvl = rows.filter((r) => r.degree_level === level);
      if (lvl.length) assert.ok(lvl.some((r) => r.study_mode === 'Full-time'), `${u.name} ${level} full-time`);
    }
    if (u.type === 'Private' && rows.some((r) => r.degree_level === 'Master')) {
      assert.ok(rows.some((r) => r.degree_level === 'Master' && r.study_mode === 'Part-time / Combined'), `${u.name} combined`);
    }
  });
  const vse = universities.findIndex((u) => u.name === 'Prague University of Economics and Business');
  assert.ok(rowsFor(universities[vse], vse).some((r) => r.degree_level === 'Master' && r.study_mode === 'Full-time'
    && r.field_of_study === 'Economics & Business'));
});

test('study mode normalization', () => {
  assert.equal(normalizeStudyMode('Combined'), 'Part-time / Combined');
  assert.equal(normalizeStudyMode('Distance'), 'Online');
  assert.equal(normalizeStudyMode('x'), 'Full-time');
});

test('profiles exist for all 26 universities', () => {
  assert.equal(Object.keys(UNIVERSITY_PROFILES).length, 26);
  for (const u of universities) {
    const p = UNIVERSITY_PROFILES[u.name];
    assert.ok(p, u.name);
    assert.ok(p.note && p.district);
    assert.match(p.website, /^https:\/\//);
  }
});

test('fees follow the figures checked on school price lists', () => {
  const fee = (uniName, uniType, o) => feeFor({ uniName, uniType, language: 'English', field: 'Economics & Business', faculty: '', degree: 'Bachelor', name: '', ...o });
  assert.equal(fee('Charles University', 'Public', { field: 'Medicine & Health', faculty: 'First Faculty of Medicine', name: 'General Medicine', degree: 'Master' }), 24250);
  assert.equal(fee('Charles University', 'Public', { field: 'Medicine & Health', faculty: 'Third Faculty of Medicine', name: 'General Medicine', degree: 'Master' }), 17140);
  assert.equal(fee('Czech Technical University in Prague', 'Public', { faculty: 'Faculty of Electrical Engineering' }), 4490);
  assert.equal(fee('Czech Technical University in Prague', 'Public', { faculty: 'Faculty of Electrical Engineering', degree: 'Master' }), 5390);
  assert.equal(fee('Prague University of Economics and Business', 'Public', {}), 5000);
  assert.equal(fee('University of Chemistry and Technology, Prague', 'Public', { faculty: 'Faculty of Chemical Technology' }), 3450);
  assert.equal(fee('Academy of Arts, Architecture and Design in Prague', 'Public', { degree: 'Master' }), 7300);
  assert.equal(fee('Metropolitan University Prague', 'Private', {}), 3540);
  assert.equal(fee('Metropolitan University Prague', 'Private', { language: 'Czech' }), 2710);
  assert.equal(fee('Anglo-American University', 'Private', {}), 10240);
  assert.equal(fee('University of New York in Prague', 'Private', {}), 10550);
  assert.equal(fee('Architectural Institute in Prague', 'Private', {}), 8600);
  assert.equal(fee('Czech Technical University in Prague', 'Public', { language: 'Czech' }), 0);
});

test('fees by degree and programme', () => {
  const fee = (uniName, language, degree, o = {}) =>
    feeFor({ uniType: 'Private', uniName, language, degree, field: 'Economics & Business', ...o });
  assert.equal(fee('NEWTON University', 'Czech', 'Bachelor'), 2850);
  assert.equal(fee('NEWTON University', 'Czech', 'Master'), 3260);
  assert.equal(fee('NEWTON University', 'Czech', 'Bachelor', { name: 'Business Leadership' }), 6120);
  assert.equal(fee('NEWTON University', 'English', 'Bachelor'), 4450);
  assert.equal(fee('NEWTON University', 'English', 'Master'), 5630);
  assert.equal(fee('University of Finance and Administration', 'Czech', 'Master'), 3020);
  assert.equal(fee('Czech Technical University in Prague', 'English', 'Doctoral', { uniType: 'Public' }), 40);
  assert.equal(fee('University of Chemistry and Technology, Prague', 'English', 'Doctoral', { uniType: 'Public' }), 0);
  assert.equal(fee('Czech University of Life Sciences Prague', 'English', 'Bachelor',
    { uniType: 'Public', faculty: 'Faculty of Environmental Sciences' }), 510);
  const palestra = 'College of Physical Education and Sport Palestra';
  assert.equal(fee(palestra, 'Czech', 'Bachelor', { name: 'Physiotherapy (Combined)' }), 3260);
  assert.equal(fee(palestra, 'Czech', 'Bachelor', { name: 'Physical Education and Sport' }), 2810);
  assert.equal(fee('Metropolitan University Prague', 'Czech', 'Bachelor', { name: 'Psychology' }), 3540);
  assert.equal(fee('Metropolitan University Prague', 'Czech', 'Master', { name: 'Psychology (Master)' }), 2710);
});

test('programmes follow what the schools offer', () => {
  const rows = (name) => {
    const i = universities.findIndex((u) => u.name === name);
    return rowsFor(universities[i], i);
  };
  assert.ok(rows('Prague College of Psychosocial Studies').every((r) => r.language === 'Czech'));
  const leadership = rows('NEWTON University').filter((r) => r.name.startsWith('Business Leadership'));
  assert.ok(leadership.length > 0);
  assert.ok(leadership.every((r) => r.language === 'Czech' && r.study_mode === 'Full-time'));
  assert.ok(rows('Unicorn University').some((r) => r.name === 'Business Management'));
});

test('majors_seed.sql hardcodes ids only for the public universities', () => {
  const sql = fs.readFileSync(new URL('../db/data/majors_seed.sql', import.meta.url), 'utf8');
  const ids = [...sql.matchAll(/^\((\d+), /gm)].map((m) => Number(m[1]));
  assert.ok(ids.length > 0);
  assert.ok(ids.every((id) => id >= 1 && id <= 8), 'look other universities up by name');
});

test('every university has a fee source: official or estimate', () => {
  for (const u of universities) assert.ok(['official', 'estimate'].includes(FEE_SOURCES[u.name]), u.name);
  assert.equal(FEE_SOURCES['Prague University of Economics and Business'], 'official');
  assert.equal(FEE_SOURCES['Pan-European University'], 'estimate');
});
