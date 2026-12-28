// All data access lives here. Connects to the backend API at http://localhost:3000
// Falls back to mock data from src/data/prague_universities_en.json if backend is unavailable.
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
 * Returns null if not found. Falls back to mock data if backend unavailable.
 */
export const getUniversity = async (id) => {
  try {
    const res = await fetch(`${API_BASE}/university/${id}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const u = await res.json();
    // Transform backend response to match frontend expectations
    return {
      ...u,
      unit_count: u.unitCount,
      unitLabel: u.type === 'University-type' ? "faculties" : "units",
      has_faculties: u.type === 'University-type',
    };
  } catch (err) {
    console.warn('Backend unavailable, using mock data:', err.message);
    return mockUniversities.find((u) => u.id === Number(id)) || null;
  }
};

/**
 * Fetch reviews for a university from backend API.
 * Falls back to in-memory store for demo purposes.
 */
const reviewStore = new Map(); // Fallback for when backend is unavailable

export const getReviews = async (universityId) => {
  try {
    const res = await fetch(`${API_BASE}/review/list?universityId=${universityId}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data.items || data.reviews || [];
  } catch (err) {
    console.warn('Reviews API unavailable, using memory store:', err.message);
    return reviewStore.get(Number(universityId)) || [];
  }
};

/**
 * Post a review for a university.
 * Requires authentication in production.
 */
export const postReview = async (universityId, review) => {
  try {
    const res = await fetch(`${API_BASE}/review/create`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ universityId, rating: review.rating, comment: review.text }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn('Review submission failed, storing in memory:', err.message);
    reviewStore.set(Number(universityId), [review, ...getReviews(universityId)]);
    return Promise.resolve(review);
  }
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
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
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
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok && res.status !== 204) throw new Error(`HTTP ${res.status}`);
  return true;
};

/**
 * Check if a university is in user's favorites (requires authentication)
 */
export const checkFavorite = async (universityId) => {
  const res = await fetch(`${API_BASE}/university/favorites/${universityId}/check`, {
    headers: getAuthHeaders()
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
};

/**
 * Get all favorite universities for current user
 */
export const getFavorites = async ({ signal } = {}) => {
  const res = await fetch(`${API_BASE}/university/favorites?pageSize=50`, {
    headers: getAuthHeaders(), signal
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
};
