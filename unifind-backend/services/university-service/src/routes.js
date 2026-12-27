import { Router } from 'express';
import { authenticate } from '@unifind/shared/auth';
import { badRequest, notFound } from '@unifind/shared/errors';
import { parseId, parsePaging, requireString } from '@unifind/shared/validate';
import { query } from '@unifind/shared/db';
import * as dao from './dao/universityDao.js';
import * as favDao from './dao/favoriteDao.js';

export const router = Router();
const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

// GET /university/list?q&type&category&fieldOfStudy&city&major&language&degree&studyMode&maxFee&minRating&entranceExam&sort&order&page&pageSize
router.get('/list', async (req, res) => {
  const { page, pageSize, offset } = parsePaging(req.query, { defaultSize: 100 });
  const sort = str(req.query.sort) ?? 'name';
  if (!dao.isValidSort(sort)) throw badRequest('sort must be one of: name, name_asc, name_desc, units, units_desc, rating, rating_desc, ranking, fee_asc');
  let maxFee;
  if (req.query.maxFee !== undefined) {
    maxFee = Number(req.query.maxFee);
    if (!Number.isFinite(maxFee) || maxFee < 0) throw badRequest('maxFee must be a number >= 0');
  }
  let minRating;
  if (req.query.minRating !== undefined) {
    minRating = Number(req.query.minRating);
    if (!Number.isFinite(minRating) || minRating < 0 || minRating > 5) throw badRequest('minRating must be a number between 0 and 5');
  }
  const { items, total } = await dao.list({
    q: str(req.query.q),
    type: str(req.query.type),
    category: str(req.query.category),
    city: str(req.query.city),
    major: str(req.query.major),
    language: str(req.query.language),
    degree: str(req.query.degree),
    studyMode: str(req.query.studyMode),
    maxFee,
    minRating,
    entranceExam: str(req.query.entranceExam),
    fieldOfStudy: str(req.query.fieldOfStudy),
    sort, order: str(req.query.order), limit: pageSize, offset,
  });
  // Empty array + total 0 => the UI shows the "No matching universities" state (PBS 10.4).
  res.json({ items, total, page, pageSize });
});

// GET /university/search?q=…  (name, abbreviation, faculty or major)
router.get('/search', async (req, res) => {
  const q = requireString(req.query, 'q', { min: 2, max: 100 });
  const { page, pageSize, offset } = parsePaging(req.query);
  const { items, total } = await dao.search(q, { limit: pageSize, offset });
  res.json({ items, total, page, pageSize, query: q });
});

// GET /university/compare?ids=1,2,3   (2–4 universities)
router.get('/compare', async (req, res) => {
  const ids = [...new Set(String(req.query.ids ?? '').split(',').filter(Boolean).map((v) => parseId(v, 'ids[]')))];
  if (ids.length < 2 || ids.length > 4) throw badRequest('ids must contain 2 to 4 distinct university ids');
  const items = await dao.getManyForCompare(ids);
  if (items.length !== ids.length) throw notFound('One or more universities were not found');
  res.json({ items });
});


// ───────────── Favorites (require authentication) ─────────────

// GET /university/favorites – list current user's favorite universities
router.get('/favorites', authenticate, async (req, res) => {
  const { page, pageSize, offset } = parsePaging(req.query, { defaultSize: 20, maxSize: 50 });
  const items = await favDao.getFavorites(req.user.id, { limit: pageSize, offset });
  const total = (await query(`SELECT COUNT(*)::int AS n FROM user_favorite WHERE user_id = $1`, [req.user.id])).rows[0].n;
  res.json({ items, total, page, pageSize });
});

// POST /university/favorites – add a university to favorites
router.post('/favorites', authenticate, async (req, res) => {
  const universityId = parseId(req.body?.universityId, 'universityId');
  const fav = await favDao.addFavorite(req.user.id, universityId);
  if (!fav) throw badRequest('Already in favorites or university not found');
  res.status(201).json(fav);
});

// DELETE /university/favorites/:universityId – remove a university from favorites
router.delete('/favorites/:universityId', authenticate, async (req, res) => {
  const universityId = parseId(req.params.universityId);
  await favDao.removeFavorite(req.user.id, universityId);
  res.status(204).send();
});

// GET /university/favorites/:universityId/check – check if a university is in favorites
router.get('/favorites/:universityId/check', authenticate, async (req, res) => {
  const universityId = parseId(req.params.universityId);
  const isFav = await favDao.isFavorite(req.user.id, universityId);
  res.json({ isFavorite: isFav });
});

// Registered last: a bare /:id would otherwise swallow /favorites (GET /favorites returned 400).
// GET /university/:id
router.get('/:id', async (req, res) => {
  const university = await dao.getById(parseId(req.params.id));
  if (!university) throw notFound('University not found');
  res.json(university);
});
