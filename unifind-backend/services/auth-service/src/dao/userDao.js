import { query } from '@unifind/shared/db';

const PUBLIC = 'id, email, display_name AS "displayName", role, created_at AS "createdAt"';
const PUBLIC_WITH_GOOGLE = `${PUBLIC}, google_id AS "googleId"`;

export async function create({ email, passwordHash, displayName, role = 'student', googleId = null }) {
  const { rows } = await query(
    `INSERT INTO app_user (email, password_hash, display_name, role, google_id) VALUES ($1,$2,$3,$4,$5) RETURNING ${PUBLIC}`,
    [email, passwordHash, displayName, role, googleId],
  );
  return rows[0];
}

export async function findByEmailWithHash(email) {
  const { rows } = await query(`SELECT ${PUBLIC_WITH_GOOGLE}, password_hash AS "passwordHash" FROM app_user WHERE email = $1`, [email]);
  return rows[0] ?? null;
}

export async function findById(id) {
  const { rows } = await query(`SELECT ${PUBLIC_WITH_GOOGLE} FROM app_user WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function linkGoogleId(userId, googleId) {
  await query(`UPDATE app_user SET google_id = $1 WHERE id = $2`, [googleId, userId]);
}
