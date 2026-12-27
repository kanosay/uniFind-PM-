import { query } from '@unifind/shared/db';
import { escapeLike } from '@unifind/shared/validate';

// Aggregates joined once per query instead of correlated subqueries per row.
const AGG_JOINS = `
  LEFT JOIN (SELECT university_id, COUNT(*)::int AS n FROM faculty GROUP BY university_id) fc ON fc.university_id = u.id
  LEFT JOIN (SELECT university_id, COUNT(*)::int AS n, MIN(tuition_fee_eur) AS min_fee, MAX(tuition_fee_eur) AS max_fee,
                    bool_or(degree_level = 'Bachelor') AS has_b, bool_or(degree_level = 'Master') AS has_m,
                    bool_or(degree_level = 'Doctoral') AS has_d,
                    array_agg(DISTINCT language ORDER BY language) AS langs,
                    array_agg(DISTINCT field_of_study ORDER BY field_of_study) FILTER (WHERE field_of_study IS NOT NULL) AS fields
               FROM major GROUP BY university_id) mc ON mc.university_id = u.id
  LEFT JOIN (SELECT university_id, MIN(rank_position) AS best FROM ranking_entry GROUP BY university_id) rk ON rk.university_id = u.id
  LEFT JOIN (SELECT university_id, ROUND(AVG(rating), 2)::float AS avg, COUNT(*)::int AS n FROM review GROUP BY university_id) rs ON rs.university_id = u.id`;
const AGG_COLS = `COALESCE(fc.n, 0) AS "unitCount", COALESCE(mc.n, 0) AS "majorCount", mc.min_fee AS "minTuitionFee",
  mc.max_fee AS "maxTuitionFee", COALESCE(mc.langs, '{}') AS languages, COALESCE(mc.fields, '{}') AS "fieldsOfStudy",
  array_remove(ARRAY[CASE WHEN mc.has_b THEN 'Bachelor' END, CASE WHEN mc.has_m THEN 'Master' END,
                     CASE WHEN mc.has_d THEN 'PhD' END], NULL) AS "degreeLevels",
  rk.best AS "bestGlobalRank", rs.avg AS "averageRating", COALESCE(rs.n, 0) AS "reviewCount"`;

const SORTS = {
  name: 'u.name ASC', name_asc: 'u.name ASC', name_desc: 'u.name DESC',
  units: '"unitCount" DESC', units_desc: '"unitCount" ASC',
  rating: '"averageRating" DESC NULLS LAST', rating_desc: '"averageRating" ASC NULLS LAST',
  ranking: '"bestGlobalRank" ASC NULLS LAST', fee_asc: '"minTuitionFee" ASC NULLS LAST',
};
export const isValidSort = (s) => Object.hasOwn(SORTS, s);

// The DB stores 'Doctoral' (schema CHECK); the UI calls it 'PhD'.
const degreeValues = (d) => (['phd', 'doctoral'].includes(d.toLowerCase()) ? ['doctoral'] : [d.toLowerCase()]);

/**
 * Filtered, sorted, paginated list. Filters: q (university, faculty or major name), type, category, city, major,
 * language, degree, studyMode, maxFee, minRating, entranceExam, fieldOfStudy. Major filters must all hold for the same major.
 */
export async function list({ q, type, category, city, major, language, degree, studyMode, maxFee, minRating, entranceExam, fieldOfStudy, sort = 'name', order, limit, offset }) {
  const params = [];
  const p = (v) => (params.push(v), `$${params.length}`);
  const where = [];

  if (q) {
    const like = p(`%${escapeLike(q)}%`);
    where.push(`(u.name ILIKE ${like} OR u.abbreviation ILIKE ${like}
      OR EXISTS (SELECT 1 FROM faculty f WHERE f.university_id = u.id AND (f.name ILIKE ${like} OR f.abbreviation ILIKE ${like}))
      OR EXISTS (SELECT 1 FROM major m WHERE m.university_id = u.id AND m.name ILIKE ${like}))`);
  }
  if (type) where.push(`lower(u.type) = lower(${p(type)})`);
  if (category) where.push(`lower(u.category) = lower(${p(category)})`);
  if (city) where.push(`EXISTS (SELECT 1 FROM faculty f WHERE f.university_id = u.id AND f.city ILIKE ${p(`%${escapeLike(city)}%`)})`);
  if (minRating !== undefined) where.push(`rs.avg >= ${p(minRating)}`);

  const majorConds = [];
  if (major) majorConds.push(`m.name ILIKE ${p(`%${escapeLike(major)}%`)}`);
  if (language) majorConds.push(`lower(m.language) = lower(${p(language)})`);
  if (degree) majorConds.push(`lower(m.degree_level) = ANY(${p(degreeValues(degree))})`);
  if (studyMode) majorConds.push(`lower(m.study_mode) = lower(${p(studyMode)})`);
  if (entranceExam) majorConds.push(`lower(m.entrance_exam) = lower(${p(entranceExam)})`);
  if (fieldOfStudy) majorConds.push(`lower(m.field_of_study) = lower(${p(fieldOfStudy)})`);
  if (maxFee !== undefined) majorConds.push(`m.tuition_fee_eur <= ${p(maxFee)}`);
  if (majorConds.length) where.push(`EXISTS (SELECT 1 FROM major m WHERE m.university_id = u.id AND ${majorConds.join(' AND ')})`);

  const orderBy = sort === 'name' && order?.toLowerCase() === 'desc' ? SORTS.name_desc : SORTS[sort] ?? SORTS.name;
  const { rows } = await query(
    `SELECT u.*, ${AGG_COLS}, COUNT(*) OVER()::int AS "__total"
       FROM university u ${AGG_JOINS}
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
      ORDER BY ${orderBy}, u.name ASC
      LIMIT ${p(limit)} OFFSET ${p(offset)}`,
    params,
  );
  // COUNT(*) OVER() is absent when the page is empty; fall back to a count query only then.
  let total = rows[0]?.__total;
  if (total === undefined) {
    total = offset === 0 ? 0 : (await query(
      `SELECT COUNT(*)::int AS n FROM university u ${AGG_JOINS} ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`,
      params.slice(0, -2))).rows[0].n;
  }
  return { items: rows.map(({ __total, ...u }) => u), total };
}

export async function getById(id) {
  const { rows } = await query(
    `SELECT u.*,
            (SELECT COUNT(*)::int FROM faculty f WHERE f.university_id = u.id) AS "unitCount",
            (SELECT COUNT(*)::int FROM major m WHERE m.university_id = u.id)   AS "majorCount",
            (SELECT MIN(m.tuition_fee_eur) FROM major m WHERE m.university_id = u.id AND m.tuition_fee_eur IS NOT NULL) AS "minTuitionFee",
            (SELECT MIN(e.rank_position) FROM ranking_entry e WHERE e.university_id = u.id) AS "bestGlobalRank",
            rs."averageRating",
            rs."reviewCount"
     FROM university u
     LEFT JOIN (
       SELECT university_id, ROUND(AVG(rating), 2)::float AS "averageRating", COUNT(id)::int AS "reviewCount"
       FROM review
       GROUP BY university_id
     ) rs ON rs.university_id = u.id
     WHERE u.id = $1`,
    [id]
  );
  if (!rows[0]) return null;
  const [faculties, majors] = await Promise.all([
    query(
      `SELECT id, name, abbreviation, city, unit_type AS "unitType"
         FROM faculty WHERE university_id = $1 ORDER BY unit_type <> 'Faculty', name`, [id]),
    query(
      `SELECT id, name, CASE degree_level WHEN 'Doctoral' THEN 'PhD' ELSE degree_level END AS "degreeLevel", language, study_mode AS "studyMode",
              tuition_fee_eur AS "tuitionFeeEur", entrance_exam AS "entranceExam", field_of_study AS "fieldOfStudy", faculty_id AS "facultyId"
         FROM major WHERE university_id = $1 ORDER BY name`, [id]),
  ]);
  return { ...rows[0], faculties: faculties.rows, majors: majors.rows };
}

/** Search by university name/abbreviation, faculty/unit name or major name. */
export async function search(term, { limit, offset }) {
  const like = `%${escapeLike(term)}%`;
  const where = `
    WHERE u.name ILIKE $1 OR u.abbreviation ILIKE $1
       OR EXISTS (SELECT 1 FROM faculty f WHERE f.university_id = u.id AND (f.name ILIKE $1 OR f.abbreviation ILIKE $1))
       OR EXISTS (SELECT 1 FROM major m   WHERE m.university_id = u.id AND m.name ILIKE $1)`;
  const total = (await query(`SELECT COUNT(*)::int AS n FROM university u ${where}`, [like])).rows[0].n;
  const { rows } = await query(
    `SELECT u.*,
            (SELECT COUNT(*)::int FROM faculty f WHERE f.university_id = u.id) AS "unitCount",
            (SELECT COUNT(*)::int FROM major m WHERE m.university_id = u.id)   AS "majorCount",
            (SELECT MIN(m.tuition_fee_eur) FROM major m WHERE m.university_id = u.id AND m.tuition_fee_eur IS NOT NULL) AS "minTuitionFee",
            (SELECT MIN(e.rank_position) FROM ranking_entry e WHERE e.university_id = u.id) AS "bestGlobalRank",
            rs."averageRating",
            rs."reviewCount",
            ARRAY(SELECT f.name FROM faculty f WHERE f.university_id = u.id AND f.name ILIKE $1 ORDER BY f.name LIMIT 5) AS "matchedUnits",
            ARRAY(SELECT m.name FROM major m   WHERE m.university_id = u.id AND m.name ILIKE $1 ORDER BY m.name LIMIT 5) AS "matchedMajors"
     FROM university u
     LEFT JOIN (
       SELECT university_id, ROUND(AVG(rating), 2)::float AS "averageRating", COUNT(id)::int AS "reviewCount"
       FROM review
       GROUP BY university_id
     ) rs ON rs.university_id = u.id
     ${where}
     ORDER BY (lower(u.name) = lower($2)) DESC, (u.name ILIKE $1) DESC, u.name
     LIMIT $3 OFFSET $4`,
    [like, term, limit, offset],
  );
  return { items: rows, total };
}

export async function getManyForCompare(ids) {
  const { rows } = await query(
    `SELECT u.*,
            (SELECT COUNT(*)::int FROM faculty f WHERE f.university_id = u.id) AS "unitCount",
            (SELECT COUNT(*)::int FROM major m WHERE m.university_id = u.id)   AS "majorCount",
            (SELECT MIN(m.tuition_fee_eur) FROM major m WHERE m.university_id = u.id AND m.tuition_fee_eur IS NOT NULL) AS "minTuitionFee",
            (SELECT MIN(e.rank_position) FROM ranking_entry e WHERE e.university_id = u.id) AS "bestGlobalRank",
            rs."averageRating",
            rs."reviewCount",
            (SELECT COALESCE(jsonb_object_agg(unit_type, n), '{}') FROM
               (SELECT unit_type, COUNT(*)::int AS n FROM faculty f WHERE f.university_id = u.id GROUP BY unit_type) t) AS "unitTypes",
            (SELECT COALESCE(jsonb_agg(jsonb_build_object('source', s.code, 'year', e.year, 'rank', e.rank_position, 'band', e.rank_band)
                     ORDER BY s.code, e.year DESC), '[]')
               FROM ranking_entry e JOIN ranking_source s ON s.id = e.source_id WHERE e.university_id = u.id) AS rankings
     FROM university u
     LEFT JOIN (
       SELECT university_id, ROUND(AVG(rating), 2)::float AS "averageRating", COUNT(id)::int AS "reviewCount"
       FROM review
       GROUP BY university_id
     ) rs ON rs.university_id = u.id
     WHERE u.id = ANY($1::int[])`,
    [ids],
  );
  // keep the order requested by the client
  return ids.map((id) => rows.find((r) => r.id === id)).filter(Boolean);
}
