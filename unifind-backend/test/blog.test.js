// Student blog end-to-end, against a RUNNING stack (npm run dev) with a migrated + seeded DB.
import assert from 'node:assert/strict';
import { test } from 'node:test';

const BASE = process.env.BASE_URL || 'http://localhost:3000';
const call = async (path, { method = 'GET', body, token } = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
};
const register = async (name) => (await call('/api/auth/register', {
  method: 'POST', body: { email: `${name}${Date.now()}@example.com`, password: 'password123', displayName: name },
})).body.token;

const marker = `blogtest${Date.now()}`;
const draft = { title: `Admission ${marker}`, body: 'I applied from abroad and this is how the process went.', topic: 'admission', universityId: 1 };
let author;
let other;
let postId;

test('blog: posting needs a login and valid fields', async () => {
  author = await register('blogauthor');
  other = await register('blogother');
  assert.equal((await call('/api/blog/create', { method: 'POST', body: draft })).status, 401);
  for (const bad of [{ title: 'Hi' }, { body: 'short' }, { topic: 'spam' }, { title: '      ' }]) {
    assert.equal((await call('/api/blog/create', { method: 'POST', token: author, body: { ...draft, ...bad } })).status, 400);
  }
  assert.equal((await call('/api/blog/create', { method: 'POST', token: author, body: { ...draft, universityId: 9999 } })).status, 404);
  const ok = await call('/api/blog/create', { method: 'POST', token: author, body: draft });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.universityName, 'Charles University');
  postId = ok.body.id;
});

test('blog: anyone can read and filter posts, without seeing e-mails', async () => {
  const list = await call(`/api/blog/list?topic=admission&universityId=1&q=${marker}`);
  assert.equal(list.body.total, 1);
  assert.equal(list.body.items[0].author, 'blogauthor');
  assert.equal((await call(`/api/blog/list?topic=costs&q=${marker}`)).body.total, 0);
  assert.equal((await call('/api/blog/list?topic=nonsense')).status, 400);
  const post = await call(`/api/blog/${postId}`);
  assert.equal(post.body.body, draft.body);
  assert.doesNotMatch(JSON.stringify(post.body), /@example\.com/);
});

test('blog: comments, and only the author can delete', async () => {
  assert.equal((await call(`/api/blog/${postId}/comment`, { method: 'POST', body: { body: 'Hi' } })).status, 401);
  const comment = await call(`/api/blog/${postId}/comment`, { method: 'POST', token: other, body: { body: 'How hard was the exam?' } });
  assert.equal(comment.status, 201);
  assert.equal((await call(`/api/blog/${postId}`)).body.comments.length, 1);
  assert.equal((await call(`/api/blog/comment/${comment.body.id}`, { method: 'DELETE', token: author })).status, 403);
  assert.equal((await call(`/api/blog/comment/${comment.body.id}`, { method: 'DELETE', token: other })).status, 204);
  assert.equal((await call(`/api/blog/${postId}`, { method: 'DELETE', token: other })).status, 403);
  assert.equal((await call(`/api/blog/${postId}/hide`, { method: 'POST', token: other })).status, 403);
  assert.equal((await call(`/api/blog/${postId}`, { method: 'DELETE', token: author })).status, 204);
  assert.equal((await call(`/api/blog/${postId}`)).status, 404);
});

test('blog: at most 5 posts per hour per account', async () => {
  const spammer = await register('blogspam');
  const codes = [];
  for (let i = 0; i < 6; i++) {
    const r = await call('/api/blog/create', { method: 'POST', token: spammer, body: { ...draft, title: `Post number ${i}` } });
    codes.push(r.status);
    if (r.status === 201) await call(`/api/blog/${r.body.id}/comment`, { method: 'POST', token: spammer, body: { body: 'x' } });
  }
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429]);
});
