import { query } from '@unifind/shared/db';
import { escapeLike } from '@unifind/shared/validate';

/**
 * Filtered, sorted, paginated list. Filters: q, type, category, city, major, language, degree, studyMode, maxFee, minRating, entranceExam, fieldOfStudy.
 * Sorting: name_asc, name_desc, units, units_desc, rating, rating_desc, ranking, fee_asc.
 */
export async function list({ q, type, category, city, major, language, degree, studyMode, maxFee, minRating, entranceExam, fieldOfStudy, sort = 'name', order, limit, offset }) {
  const params = [];
  const p = (v) => (params.push(v), `$${params.length}`);
  const where = [];

  if (q) where.push(`(u.name ILIKE ${p(`%${escapeLike(q)}%`)} OR u.abbreviation ILIKE $${params.length})`);
  if (type) where.push(`lower(u.type) = lower(${p(type)})`);
  if (category) where.push(`lower(u.category) = lower(${p(category)})`);
  if (city) where.push(`EXISTS (SELECT 1 FROM faculty f WHERE f.university_id = u.id AND f.city ILIKE ${p(`%${escapeLike(city)}%`)})`);

  const majorConds = [];
  if (major) majorConds.push(`m.name ILIKE ${p(`%${escapeLike(major)}%`)}`);
  if (language) majorConds.push(`lower(m.language) = lower(${p(language)})`);
  if (degree) majorConds.push(`lower(m.degree_level) = lower(${p(degree)})`);
  if (studyMode) majorConds.push(`lower(m.study_mode) = lower(${p(studyMode)})`);
  if (entranceExam) majorConds.push(`lower(m.entrance_exam) = lower(${p(entranceExam)})`);
  if (fieldOfStudy) majorConds.push(`lower(m.field_of_study) = lower(${p(fieldOfStudy)})`);
  if (maxFee !== undefined) majorConds.push(`m.tuition_fee_eur <= ${p(maxFee)}`);
  if (majorConds.length) where.push(`EXISTS (SELECT 1 FROM major m WHERE m.university_id = u.id AND ${majorConds.join(' AND ')})`);

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  // CTE for base university data + min tuition fee
  const baseCte = `
    WITH uni_base AS (
      SELECT u.*,
             (SELECT COUNT(*)::int FROM faculty f WHERE f.university_id = u.id) AS "unitCount",
             (SELECT COUNT(*)::int FROM major m WHERE m.university_id = u.id)   AS "majorCount",
             (SELECT MIN(m.tuition_fee_eur) FROM major m WHERE m.university_id = u.id AND m.tuition_fee_eur IS NOT NULL) AS "minTuitionFee",
             (SELECT MIN(e.rank_position) FROM ranking_entry e WHERE e.university_id = u.id) AS "bestGlobalRank"
      FROM university u
      ${whereSql}
    ),
    review_stats AS (
      SELECT r.university_id,
             ROUND(AVG(r.rating), 2)::float AS "averageRating",
             COUNT(r.id)::int AS "reviewCount"
      FROM review r
      GROUP BY r.university_id
    )`;

  // Total count (before minRating filter)
  const { rows: totalRows } = await query(
    `${baseCte} SELECT COUNT(*)::int AS n FROM uni_base`,
    params,
  );
  const total = totalRows[0].n;

  const sortKey = sort === 'fee_asc' ? 'fee_asc' : sort;
  const defaultDir = sort === 'name' || sort === 'name_asc' || sort === 'ranking' ? 'ASC' : 'DESC';
  const dir = order ? (order.toLowerCase() === 'desc' ? 'DESC' : 'ASC') : defaultDir;
  const orderBy = sortKey === 'name_desc' ? 'ub.name DESC' :
                  sortKey === 'fee_asc' ? 'ub."minTuitionFee" ASC NULLS LAST' :
                  sortKey === 'name' ? `ub.name ${dir}` :
                  sortKey === 'name_asc' ? 'ub.name ASC' :
                  sortKey === 'units' ? 'ub."unitCount" DESC' :
                  sortKey === 'units_desc' ? 'ub."unitCount" DESC' :
                  sortKey === 'rating' ? 'rs."averageRating" DESC' :
                  sortKey === 'rating_desc' ? 'rs."averageRating" DESC' :
                  sortKey === 'ranking' ? 'ub."bestGlobalRank" ASC NULLS LAST' :
                  `ub.name ${dir}`;

  // Build WHERE clause for minRating filter (applied to review_stats)
  let whereMinRating = '';
  if (minRating !== undefined) {
    whereMinRating = `AND rs."averageRating" >= ${p(minRating)}`;
  }

  const { rows } = await query(
    `${baseCte}
     SELECT ub.*,
            COALESCE(rs."averageRating", NULL) AS "averageRating",
            COALESCE(rs."reviewCount", 0) AS "reviewCount"
     FROM uni_base ub
     LEFT JOIN review_stats rs ON rs.university_id = ub.id
     WHERE 1=1 ${whereMinRating}
     ORDER BY ${orderBy}, ub.name ASC
     LIMIT ${p(limit)} OFFSET ${p(offset)}`,
    params,
  );
  return { items: rows, total };
}

export const isValidSort = (s) => {
  const valid = ['name', 'name_asc', 'name_desc', 'units', 'units_desc', 'rating', 'rating_desc', 'ranking', 'fee_asc'];
  return valid.includes(s);
};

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
      `SELECT id, name, degree_level AS "degreeLevel", language, study_mode AS "studyMode",
              tuition_fee_eur AS "tuitionFeeEur", entrance_exam AS "entranceExam", faculty_id AS "facultyId"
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
