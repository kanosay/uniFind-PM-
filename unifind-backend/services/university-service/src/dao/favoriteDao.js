import { query } from '@unifind/shared/db';

/** Add a university to user's favorites */
export async function addFavorite(userId, universityId) {
  const { rows } = await query(
    `INSERT INTO user_favorite (user_id, university_id) VALUES ($1, $2)
     ON CONFLICT (user_id, university_id) DO NOTHING
     RETURNING user_id, university_id, created_at AS "createdAt"`,
    [userId, universityId]
  );
  return rows[0] || null;
}

/** Remove a university from user's favorites */
export async function removeFavorite(userId, universityId) {
  await query(
    `DELETE FROM user_favorite WHERE user_id = $1 AND university_id = $2`,
    [userId, universityId]
  );
}

/** Check if a university is in user's favorites */
export async function isFavorite(userId, universityId) {
  const { rows } = await query(
    `SELECT 1 FROM user_favorite WHERE user_id = $1 AND university_id = $2`,
    [userId, universityId]
  );
  return rows.length > 0;
}

/** Get all favorite university IDs for a user */
export async function getFavoriteIds(userId) {
  const { rows } = await query(
    `SELECT university_id FROM user_favorite WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId]
  );
  return rows.map(r => r.university_id);
}

/** Get favorite universities with full details for a user */
export async function getFavorites(userId, { limit, offset } = {}) {
  const params = [userId];
  let sql = `
    SELECT u.id, u.name, u.abbreviation, u.type, u.category, u.address, u.website, u.note,
           (SELECT COUNT(*)::int FROM faculty f WHERE f.university_id = u.id) AS "unitCount",
           (SELECT COUNT(*)::int FROM major m WHERE m.university_id = u.id) AS "majorCount",
           (SELECT ROUND(AVG(r.rating), 2)::float FROM review r WHERE r.university_id = u.id) AS "averageRating",
           uf.created_at AS "favoritedAt"
    FROM user_favorite uf
    JOIN university u ON u.id = uf.university_id
    WHERE uf.user_id = $1
    ORDER BY uf.created_at DESC
  `;
  if (limit) {
    params.push(limit);
    sql += ` LIMIT $${params.length}`;
  }
  if (offset) {
    params.push(offset);
    sql += ` OFFSET $${params.length}`;
  }
  const { rows } = await query(sql, params);
  return rows;
}