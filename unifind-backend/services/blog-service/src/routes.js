import { Router } from 'express';
import { writeAudit } from '@unifind/shared/audit';
import { authenticate, requireRole, ROLES } from '@unifind/shared/auth';
import { withTransaction } from '@unifind/shared/db';
import { badRequest, forbidden, HttpError, notFound } from '@unifind/shared/errors';
import { parseId, parsePaging, requireString } from '@unifind/shared/validate';
import * as dao from './dao/blogDao.js';

export const router = Router();

export const TOPICS = ['admission', 'exams', 'student-life', 'costs'];
const HOURLY_LIMIT = { post: 5, comment: 30 };

const parseTopic = (value) => {
  if (!TOPICS.includes(value)) throw badRequest(`topic must be one of: ${TOPICS.join(', ')}`);
  return value;
};

// Public content written by users: cap how fast one account can post.
async function checkRate(kind, userId) {
  if ((await dao.recentCount(kind, userId)) >= HOURLY_LIMIT[kind]) {
    throw new HttpError(429, 'TOO_MANY_REQUESTS', `You can add ${HOURLY_LIMIT[kind]} ${kind}s per hour. Please try later.`);
  }
}

const canDelete = (user, ownerId) => user.role === ROLES.ADMIN || Number(user.id) === ownerId;

// GET /blog/list?topic=&universityId=&q=&page=&pageSize=
router.get('/list', async (req, res) => {
  const { page, pageSize, offset } = parsePaging(req.query, { defaultSize: 10, maxSize: 50 });
  const filters = {
    topic: req.query.topic ? parseTopic(req.query.topic) : undefined,
    universityId: req.query.universityId ? parseId(req.query.universityId, 'universityId') : undefined,
    q: typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : undefined,
  };
  res.json({ ...(await dao.listPosts(filters, { limit: pageSize, offset })), page, pageSize });
});

// GET /blog/:id – post + comments
router.get('/:id', async (req, res) => {
  const post = await dao.getPost(parseId(req.params.id));
  if (!post) throw notFound('Post not found');
  res.json(post);
});

// POST /blog/create
router.post('/create', authenticate, async (req, res) => {
  const title = requireString(req.body, 'title', { min: 5, max: 120 });
  const body = requireString(req.body, 'body', { min: 30, max: 10000 });
  const topic = parseTopic(req.body?.topic);
  let universityName = null;
  if (req.body?.universityId !== undefined && req.body.universityId !== null && req.body.universityId !== '') {
    universityName = await dao.universityName(parseId(req.body.universityId, 'universityId'));
    if (!universityName) throw notFound('University not found');
  }
  await checkRate('post', req.user.id);
  const created = await withTransaction(async (client) => {
    const post = await dao.createPost(client, { authorId: req.user.id, title, body, topic, universityName });
    await writeAudit({ actor: req.user, action: 'blog.create', entityType: 'blog_post', entityId: post.id, details: { topic } }, client);
    return post;
  });
  res.status(201).json(await dao.getPost(created.id));
});

// POST /blog/:id/comment
router.post('/:id/comment', authenticate, async (req, res) => {
  const postId = parseId(req.params.id);
  const body = requireString(req.body, 'body', { min: 1, max: 2000 });
  const post = await dao.postOwner(postId);
  if (!post || post.status !== 'published') throw notFound('Post not found');
  await checkRate('comment', req.user.id);
  const comment = await withTransaction(async (client) => {
    const created = await dao.createComment(client, { postId, authorId: req.user.id, body });
    await writeAudit({ actor: req.user, action: 'blog.comment', entityType: 'blog_comment', entityId: created.id, details: { postId } }, client);
    return created;
  });
  res.status(201).json(comment);
});

// DELETE /blog/comment/:id – author or admin
router.delete('/comment/:id', authenticate, async (req, res) => {
  const id = parseId(req.params.id);
  const comment = await dao.commentOwner(id);
  if (!comment) throw notFound('Comment not found');
  if (!canDelete(req.user, comment.author_id)) throw forbidden('You can only delete your own comments');
  await withTransaction(async (client) => {
    await dao.deleteComment(client, id);
    await writeAudit({ actor: req.user, action: 'blog.comment.delete', entityType: 'blog_comment', entityId: id }, client);
  });
  res.status(204).end();
});

// DELETE /blog/:id – author or admin
router.delete('/:id', authenticate, async (req, res) => {
  const id = parseId(req.params.id);
  const post = await dao.postOwner(id);
  if (!post) throw notFound('Post not found');
  if (!canDelete(req.user, post.author_id)) throw forbidden('You can only delete your own posts');
  await withTransaction(async (client) => {
    await dao.deletePost(client, id);
    await writeAudit({ actor: req.user, action: 'blog.delete', entityType: 'blog_post', entityId: id }, client);
  });
  res.status(204).end();
});

// POST /blog/:id/hide – admin moderation
router.post('/:id/hide', authenticate, requireRole(ROLES.ADMIN), async (req, res) => {
  const id = parseId(req.params.id);
  if (!(await dao.postOwner(id))) throw notFound('Post not found');
  await withTransaction(async (client) => {
    await dao.hidePost(client, id);
    await writeAudit({ actor: req.user, action: 'blog.hide', entityType: 'blog_post', entityId: id }, client);
  });
  res.status(204).end();
});
