// End-to-end smoke test against a RUNNING stack (npm run dev) with a migrated + seeded DB.
//   BASE_URL=http://localhost:3000 npm test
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
const email = `smoke${Date.now()}@example.com`;
let token;

test('gateway health aggregates all services', async () => {
  const r = await call('/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.services.length, 6);
});

test('GET /university/list returns seeded universities with paging', async () => {
  const r = await call('/api/university/list?pageSize=5');
  assert.equal(r.status, 200);
  assert.equal(r.body.total, 26);
  assert.equal(r.body.items.length, 5);
});

test('filtering, sorting and empty state', async () => {
  const pub = await call('/api/university/list?type=public&pageSize=100');
  assert.equal(pub.body.total, 8);
  const empty = await call('/api/university/list?q=zzzzzz');
  assert.deepEqual(empty.body.items, []);
  const bad = await call('/api/university/list?sort=nonsense');
  assert.equal(bad.status, 400);
});

test('GET /university/:id returns faculties; unknown id is 404', async () => {
  const list = await call('/api/university/list?q=Charles');
  const id = list.body.items[0].id;
  const r = await call(`/api/university/${id}`);
  assert.equal(r.body.faculties.length, 17);
  assert.equal((await call('/api/university/999999')).status, 404);
  assert.equal((await call('/api/university/abc')).status, 400);
});

test('search and compare', async () => {
  const s = await call('/api/university/search?q=Faculty of Law');
  assert.ok(s.body.total >= 1);
  const c = await call('/api/university/compare?ids=1,2');
  assert.equal(c.body.items.length, 2);
  assert.equal((await call('/api/university/compare?ids=1')).status, 400);
});

test('register, login, me', async () => {
  const reg = await call('/api/auth/register', { method: 'POST', body: { email, password: 'password123', displayName: 'Smoke' } });
  assert.equal(reg.status, 201);
  assert.equal((await call('/api/auth/register', { method: 'POST', body: { email, password: 'password123', displayName: 'x' } })).status, 409);
  assert.equal((await call('/api/auth/login', { method: 'POST', body: { email, password: 'wrongwrong' } })).status, 401);
  const login = await call('/api/auth/login', { method: 'POST', body: { email, password: 'password123' } });
  token = login.body.token;
  assert.equal((await call('/api/auth/me', { token })).body.user.email, email);
});

test('rating + review flow (one review per user)', async () => {
  const before = await call('/api/university/1/rating');
  assert.equal(before.status, 200);
  assert.equal(before.body.rankedGlobally, false);
  assert.equal((await call('/api/review/create', { method: 'POST', body: { universityId: 1, rating: 5 } })).status, 401);
  const ok = await call('/api/review/create', { method: 'POST', token, body: { universityId: 1, rating: 4, comment: 'Good' } });
  assert.equal(ok.status, 201);
  assert.equal((await call('/api/review/create', { method: 'POST', token, body: { universityId: 1, rating: 5 } })).status, 409);
  assert.equal((await call('/api/review/create', { method: 'POST', token, body: { universityId: 2, rating: 9 } })).status, 400);
  const after = await call('/api/university/1/rating');
  assert.ok(after.body.reviewCount >= 1);
  // The review UI relies on these field names.
  const list = await call('/api/review/list?universityId=1&pageSize=50');
  const mine = list.body.items.find((r) => r.id === ok.body.id);
  assert.equal(mine.comment, 'Good');
  assert.ok(mine.author && mine.createdAt);
});

test('audit list is admin-only; blog list is public; career test serves 15 questions', async () => {
  assert.equal((await call('/api/audit/list')).status, 401);
  assert.equal((await call('/api/audit/list', { token })).status, 403);
  assert.equal((await call('/api/blog/list')).status, 200);
  assert.equal((await call('/api/test/questions')).body.questions.length, 15);
});

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const mockGoogle = (claims) => `${b64url({ alg: 'RS256', typ: 'JWT' })}.${b64url(claims)}.sig`;

test('google login for an existing password user does not leak the hash', async () => {
  const e = `g${Date.now()}@example.com`;
  await call('/api/auth/register', { method: 'POST', body: { email: e, password: 'password123', displayName: 'G' } });
  const r = await call('/api/auth/google', { method: 'POST', body: { credential: mockGoogle({ sub: `g-${Date.now()}`, email: e, name: 'G', email_verified: true }) } });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  assert.equal(r.body.user.passwordHash, undefined);
  assert.equal(r.body.user.email, e);
});

test('google login cannot take over a password account with an unverified email', async () => {
  const e = `gu${Date.now()}@example.com`;
  await call('/api/auth/register', { method: 'POST', body: { email: e, password: 'password123', displayName: 'U' } });
  const r = await call('/api/auth/google', { method: 'POST', body: { credential: mockGoogle({ sub: `gu-${Date.now()}`, email: e, name: 'U', email_verified: false }) } });
  assert.equal(r.status, 403);
  assert.equal(r.body.token, undefined);
});

test('google-only account gets a clear message on password login', async () => {
  const e = `go${Date.now()}@example.com`;
  await call('/api/auth/google', { method: 'POST', body: { credential: mockGoogle({ sub: `go-${Date.now()}`, email: e, name: 'Go', email_verified: true }) } });
  const r = await call('/api/auth/login', { method: 'POST', body: { email: e, password: 'whatever1' } });
  assert.equal(r.status, 401);
  assert.match(r.body.error.message, /Google/);
});

test('CORS allows a dev localhost port', async () => {
  const res = await fetch(`${BASE}/api/health`, { headers: { Origin: 'http://localhost:5174' }, signal: AbortSignal.timeout(5000) });
  assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5174');
});

const ids = (r) => r.body.items.map((u) => u.id).sort((a, b) => a - b);

test('list without paging params returns all 26 universities', async () => {
  const r = await call('/api/university/list');
  assert.equal(r.body.total, 26);
  assert.equal(r.body.items.length, 26);
});

test('q also matches faculty and major names', async () => {
  const pharm = await call('/api/university/list?q=Faculty%20of%20Pharmacy');
  assert.ok(pharm.body.items.some((u) => u.name === 'Charles University'));
  assert.ok((await call('/api/university/list?q=Informatics')).body.total >= 1);
});

test('degree PhD and Doctoral are aliases', async () => {
  const phd = await call('/api/university/list?degree=PhD');
  const doc = await call('/api/university/list?degree=Doctoral');
  assert.ok(phd.body.total > 0);
  assert.deepEqual(ids(phd), ids(doc));
  assert.ok(!phd.body.items.some((u) => u.name === 'Pan-European University'));
});

test('minRating is reflected in total', async () => {
  const r = await call('/api/university/list?minRating=4&pageSize=100');
  assert.equal(r.body.total, r.body.items.length);
  assert.ok(r.body.items.every((u) => u.averageRating >= 4));
});

test('sort directions: units vs units_desc, rating vs rating_desc', async () => {
  const most = (await call('/api/university/list?sort=units')).body.items;
  const fewest = (await call('/api/university/list?sort=units_desc')).body.items;
  assert.ok(most[0].unitCount >= most.at(-1).unitCount);
  assert.ok(fewest[0].unitCount <= fewest.at(-1).unitCount);
  const low = (await call('/api/university/list?sort=rating_desc')).body.items.filter((u) => u.averageRating != null);
  assert.ok(low.length === 0 || low[0].averageRating <= low.at(-1).averageRating);
});

test('combined filters', async () => {
  const med = await call('/api/university/list?language=English&fieldOfStudy=Medicine%20%26%20Health&maxFee=16000&degree=Master');
  assert.ok(med.body.items.some((u) => u.name === 'Charles University'));
  const free = await call('/api/university/list?language=Czech&type=Public&maxFee=0');
  assert.equal(free.body.total, 8);
  // Bachelor only: some public doctoral programmes in English cost next to nothing (CTU 40 EUR, UCT free).
  const none = await call('/api/university/list?language=English&maxFee=100&degree=Bachelor');
  assert.equal(none.body.total, 0);
});

test('list items carry degree levels, languages and fee range for the cards', async () => {
  const items = (await call('/api/university/list')).body.items;
  const uk = items.find((u) => u.name === 'Charles University');
  const peu = items.find((u) => u.name === 'Pan-European University');
  assert.deepEqual(uk.degreeLevels, ['Bachelor', 'Master', 'PhD']);
  assert.ok(!peu.degreeLevels.includes('PhD'));
  assert.deepEqual(uk.languages, ['Czech', 'English']);
  assert.equal(uk.minTuitionFee, 0);
  assert.ok(uk.maxTuitionFee > 0);
});

test('detail majors use PhD and expose field of study and study mode', async () => {
  const uk = (await call('/api/university/list?q=Charles')).body.items[0];
  const majors = (await call(`/api/university/${uk.id}`)).body.majors;
  assert.ok(majors.some((m) => m.degreeLevel === 'PhD'));
  assert.ok(!majors.some((m) => m.degreeLevel === 'Doctoral'));
  assert.ok(majors.every((m) => m.fieldOfStudy && m.studyMode));
});

test('favorites flow: add, list, check, remove', async () => {
  const e = `fav${Date.now()}@example.com`;
  const { body } = await call('/api/auth/register', { method: 'POST', body: { email: e, password: 'password123', displayName: 'F' } });
  const t = body.token;
  assert.equal((await call('/api/university/favorites')).status, 401);
  assert.equal((await call('/api/university/favorites', { method: 'POST', token: t, body: { universityId: 1 } })).status, 201);
  const list = await call('/api/university/favorites?pageSize=50', { token: t });
  assert.equal(list.body.total, 1);
  assert.equal(list.body.items[0].id, 1);
  assert.ok(list.body.items[0].name);
  assert.equal((await call('/api/university/favorites/1/check', { token: t })).body.isFavorite, true);
  assert.equal((await call('/api/university/favorites/1', { method: 'DELETE', token: t })).status, 204);
  assert.equal((await call('/api/university/favorites', { token: t })).body.total, 0);
});
