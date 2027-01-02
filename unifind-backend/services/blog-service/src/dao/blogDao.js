import { query } from '@unifind/shared/db';
import { escapeLike } from '@unifind/shared/validate';

// The university id is looked up by name, so posts stay linked after a re-seed.
const POST_COLUMNS = `p.id, p.title, p.topic, p.university_name AS "universityName", un.id AS "universityId",
  p.author_id AS "authorId", u.display_name AS "author", p.created_at AS "createdAt",
  (SELECT COUNT(*)::int FROM blog_comment c WHERE c.post_id = p.id) AS "commentCount"`;
const POST_FROM = `FROM blog_post p
  JOIN app_user u ON u.id = p.author_id
  LEFT JOIN university un ON un.name = p.university_name`;

export async function universityName(id) {
  return (await query('SELECT name FROM university WHERE id = $1', [id])).rows[0]?.name ?? null;
}

export async function listPosts({ topic, universityId, q }, { limit, offset }) {
  const where = [`p.status = 'published'`];
  const args = [];
  const add = (sql, value) => { args.push(value); where.push(sql.replaceAll('?', `$${args.length}`)); };
  if (topic) add('p.topic = ?', topic);
  if (universityId) add('un.id = ?', universityId);
  if (q) add('(p.title ILIKE ? OR p.body ILIKE ?)', `%${escapeLike(q)}%`);
  const filter = `WHERE ${where.join(' AND ')}`;
  const total = (await query(`SELECT COUNT(*)::int AS n ${POST_FROM} ${filter}`, args)).rows[0].n;
  const { rows } = await query(
    `SELECT ${POST_COLUMNS}, LEFT(p.body, 280) AS excerpt, LENGTH(p.body) > 280 AS truncated
       ${POST_FROM} ${filter}
      ORDER BY p.created_at DESC, p.id DESC LIMIT $${args.length + 1} OFFSET $${args.length + 2}`,
    [...args, limit, offset]);
  return { items: rows, total };
}

export async function getPost(id) {
  const post = (await query(
    `SELECT ${POST_COLUMNS}, p.body ${POST_FROM} WHERE p.id = $1 AND p.status = 'published'`, [id])).rows[0];
  if (!post) return null;
  const { rows: comments } = await query(
    `SELECT c.id, c.body, c.author_id AS "authorId", u.display_name AS "author", c.created_at AS "createdAt"
       FROM blog_comment c JOIN app_user u ON u.id = c.author_id
      WHERE c.post_id = $1 ORDER BY c.created_at, c.id`, [id]);
  return { ...post, comments };
}

export async function recentCount(table, userId) {
  const name = table === 'comment' ? 'blog_comment' : 'blog_post';
  return (await query(
    `SELECT COUNT(*)::int AS n FROM ${name} WHERE author_id = $1 AND created_at > now() - interval '1 hour'`,
    [userId])).rows[0].n;
}

export async function createPost(client, { authorId, title, body, topic, universityName: uni }) {
  const { rows } = await client.query(
    `INSERT INTO blog_post (author_id, title, body, topic, university_name) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [authorId, title, body, topic, uni]);
  return rows[0];
}

export async function createComment(client, { postId, authorId, body }) {
  const { rows } = await client.query(
    `INSERT INTO blog_comment (post_id, author_id, body) VALUES ($1,$2,$3)
     RETURNING id, body, author_id AS "authorId", created_at AS "createdAt"`,
    [postId, authorId, body]);
  return rows[0];
}

export async function postOwner(id) {
  return (await query('SELECT author_id, status FROM blog_post WHERE id = $1', [id])).rows[0] ?? null;
}

export async function commentOwner(id) {
  return (await query('SELECT author_id, post_id FROM blog_comment WHERE id = $1', [id])).rows[0] ?? null;
}

export const deletePost = (client, id) => client.query('DELETE FROM blog_post WHERE id = $1', [id]);
export const deleteComment = (client, id) => client.query('DELETE FROM blog_comment WHERE id = $1', [id]);
export const hidePost = (client, id) =>
  client.query(`UPDATE blog_post SET status = 'hidden', updated_at = now() WHERE id = $1`, [id]);
