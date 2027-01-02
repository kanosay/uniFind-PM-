// All data access lives here. Connects to the backend API at http://localhost:3000
// University reads fall back to src/data/prague_universities_en.json if the backend is unavailable.
import raw from "./data/prague_universities_en.json";

export const meta = raw.meta;

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";

// Mock data as fallback
const mockUniversities = raw.universities.map((u, i) => ({
  ...u,
  id: i + 1,
  unitLabel: u.has_faculties ? "faculties" : "units",
  has_faculties: u.has_faculties,
}));

// UI filter keys → backend query params (GET /university/list).
const LIST_PARAMS = {
  search: "q", type: "type", category: "category", fieldOfStudy: "fieldOfStudy", language: "language",
  degree: "degree", studyMode: "studyMode", maxFee: "maxFee", minRating: "minRating", sortBy: "sort",
};

const toCard = (u) => ({
  ...u,
  unit_count: u.unitCount ?? u.unit_count,
  unitLabel: u.category === "University-type" || u.has_faculties ? "faculties" : "units",
  has_faculties: u.category === "University-type" || !!u.has_faculties,
});

/** Error for a non-2xx API response; keeps the HTTP status and the server's message. */
const apiError = async (res) => {
  const data = await res.json().catch(() => ({}));
  const err = new Error(data?.error?.message || `HTTP ${res.status}`);
  err.status = res.status;
  return err;
};

/** Offline fallback: filter the bundled JSON (university-level fields only). */
function mockList(filters) {
  const q = filters.search?.toLowerCase();
  const items = mockUniversities.filter((u) =>
    (!q || u.name.toLowerCase().includes(q) || u.abbreviation?.toLowerCase().includes(q) ||
      u.faculties?.some((f) => f.name.toLowerCase().includes(q))) &&
    (!filters.type || u.type === filters.type) &&
    (!filters.category || u.category === filters.category));
  return { items: items.map(toCard), total: items.length, fromMock: true };
}

/**
 * List universities. Returns { items, total, fromMock }.
 * Pass { signal } to cancel; an aborted request rejects with AbortError (no mock fallback).
 */
export const getUniversities = async (filters = {}, { signal } = {}) => {
  const params = new URLSearchParams();
  for (const [key, param] of Object.entries(LIST_PARAMS)) {
    const v = filters[key];
    if (v !== undefined && v !== null && v !== "") params.append(param, v);
  }
  try {
    const qs = params.toString(); // not params.size: unsupported before Safari 17 / Chrome 113 (would drop every filter)
    const res = await fetch(`${API_BASE}/university/list${qs ? `?${qs}` : ""}`, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return { items: data.items.map(toCard), total: data.total, fromMock: false };
  } catch (err) {
    if (err.name === "AbortError") throw err;
    console.warn("Backend unavailable, using bundled data:", err.message);
    return mockList(filters);
  }
};

/**
 * Fetch single university by ID from backend API.
 * Returns null if not found. If the backend fails, returns the bundled copy marked `offline: true`
 * (no programmes or ratings), so the page can say so; throws when there is no copy either.
 */
export const getUniversity = async (id) => {
  try {
    const res = await fetch(`${API_BASE}/university/${id}`);
    if (res.status === 404 || res.status === 400) return null;
    if (!res.ok) throw await apiError(res);
    return toCard(await res.json());
  } catch (err) {
    console.warn('Backend unavailable, using bundled data:', err.message);
    const copy = mockUniversities.find((u) => u.id === Number(id));
    if (!copy) throw err;
    return { ...toCard(copy), offline: true };
  }
};

/** Newest reviews of a university: [{ id, rating, comment, author, createdAt }]. */
export const getReviews = async (universityId) => {
  const res = await fetch(`${API_BASE}/review/list?universityId=${universityId}&pageSize=50`);
  if (!res.ok) throw await apiError(res);
  return (await res.json()).items ?? [];
};

/** Post a review (logged-in users only). Rejects with err.status 401, 409, … on failure. */
export const postReview = async (universityId, review) => {
  const res = await fetch(`${API_BASE}/review/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ universityId, rating: review.rating, comment: review.text }),
  });
  if (!res.ok) throw await apiError(res);
  return await res.json();
};

export const averageRating = (reviews) =>
  reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : null;

/**
 * Get auth token from localStorage
 */
const getAuthHeaders = () => {
  const token = localStorage.getItem('unifind_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
};

/**
 * Add a university to user's favorites (requires authentication)
 */
export const addFavorite = async (universityId) => {
  const res = await fetch(`${API_BASE}/university/favorites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
    body: JSON.stringify({ universityId })
  });
  if (!res.ok) throw await apiError(res);
  return await res.json();
};

/**
 * Remove a university from user's favorites (requires authentication)
 */
export const removeFavorite = async (universityId) => {
  const res = await fetch(`${API_BASE}/university/favorites/${universityId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) throw await apiError(res);
  return true;
};

/**
 * Check if a university is in user's favorites (requires authentication)
 */
export const checkFavorite = async (universityId) => {
  const res = await fetch(`${API_BASE}/university/favorites/${universityId}/check`, {
    headers: getAuthHeaders()
  });
  if (!res.ok) throw await apiError(res);
  return await res.json();
};

/**
 * Get all favorite universities for current user
 */
export const getFavorites = async ({ signal } = {}) => {
  const res = await fetch(`${API_BASE}/university/favorites?pageSize=50`, {
    headers: getAuthHeaders(), signal
  });
  if (!res.ok) throw await apiError(res);
  return await res.json();
};

// ── Student blog ──
const blogRequest = async (path, { method = 'GET', body, signal } = {}) => {
  const res = await fetch(`${API_BASE}/blog${path}`, {
    method,
    signal,
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...getAuthHeaders() },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw await apiError(res);
  return res.status === 204 ? null : res.json();
};

/** Published posts, newest first: { items, total, page, pageSize }. */
export const getPosts = (filters = {}, { signal } = {}) => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(filters)) if (v) params.append(k, v);
  return blogRequest(`/list?${params.toString()}`, { signal });
};
export const getPost = (id, { signal } = {}) => blogRequest(`/${encodeURIComponent(id)}`, { signal });
export const createPost = (post) => blogRequest('/create', { method: 'POST', body: post });
export const deletePost = (id) => blogRequest(`/${id}`, { method: 'DELETE' });
export const addComment = (postId, body) => blogRequest(`/${postId}/comment`, { method: 'POST', body: { body } });
export const deleteComment = (id) => blogRequest(`/comment/${id}`, { method: 'DELETE' });
