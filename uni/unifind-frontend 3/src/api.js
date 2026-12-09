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

/**
 * Fetch universities from backend API with optional filters.
 * Falls back to mock data if backend is unavailable.
 * Supports: q, type, category (field), city, major, language, degree, studyMode, maxFee, minRating, entranceExam, sort, order, page, pageSize
 */
export const getUniversities = async (filters = {}) => {
  try {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        // Map frontend param names to backend
        const backendKey = key === 'field' ? 'category' :
                           key === 'sortBy' ? 'sort' :
                           key === 'maxFee' ? 'maxFee' :
                           key === 'minRating' ? 'minRating' :
                           key === 'entranceExam' ? 'entranceExam' :
                           key === 'studyMode' ? 'studyMode' :
                           key === 'language' ? 'language' :
                           key === 'degree' ? 'degree' :
                           key === 'type' ? 'type' :
                           key === 'city' ? 'city' :
                           key === 'major' ? 'major' :
                           key === 'fieldOfStudy' ? 'fieldOfStudy' :
                           key === 'search' ? 'q' : key;
        params.append(backendKey, value);
      }
    });
    const url = `${API_BASE}/university/list${params.toString() ? `?${params}` : ''}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    // Transform backend response to match frontend expectations
    return data.items.map(u => ({
      ...u,
      unit_count: u.unitCount,
      unitLabel: u.type === 'University-type' ? "faculties" : "units",
      has_faculties: u.type === 'University-type',
    }));
  } catch (err) {
    console.warn('Backend unavailable, using mock data:', err.message);
    // Client-side fallback filtering for mock data
    let list = [...mockUniversities];
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(u => u.name.toLowerCase().includes(q) ||
        u.abbreviation?.toLowerCase().includes(q) ||
        u.faculties?.some(f => f.name.toLowerCase().includes(q)));
    }
    if (filters.type && filters.type !== 'All') list = list.filter(u => u.type === filters.type);
    if ((filters.field || filters.category) && filters.field !== 'All' && filters.category !== 'All') {
      const val = filters.field || filters.category;
      list = list.filter(u => u.category === val);
    }
    if (filters.fieldOfStudy) list = list.filter(u => u.majors?.some(m => m.field_of_study?.toLowerCase() === filters.fieldOfStudy.toLowerCase()));
    if (filters.language) list = list.filter(u => u.majors?.some(m => m.language?.toLowerCase() === filters.language.toLowerCase()));
    if (filters.degree) list = list.filter(u => u.majors?.some(m => m.degree_level?.toLowerCase() === filters.degree.toLowerCase()));
    if (filters.studyMode) list = list.filter(u => u.majors?.some(m => m.study_mode?.toLowerCase() === filters.studyMode.toLowerCase()));
    if (filters.maxFee !== undefined) list = list.filter(u => u.majors?.some(m => (m.tuition_fee_eur ?? 0) <= filters.maxFee));
    if (filters.entranceExam) list = list.filter(u => u.majors?.some(m => m.entrance_exam?.toLowerCase() === filters.entranceExam.toLowerCase()));
    if (filters.minRating !== undefined) list = list.filter(u => (u.averageRating ?? 0) >= filters.minRating);

    // Sort
    if (filters.sortBy) {
      const dir = filters.order === 'desc' ? -1 : 1;
      switch (filters.sortBy) {
        case 'name': case 'name_asc': list.sort((a,b) => dir * a.name.localeCompare(b.name)); break;
        case 'name_desc': list.sort((a,b) => -dir * a.name.localeCompare(b.name)); break;
        case 'units': list.sort((a,b) => dir * (b.unit_count - a.unit_count)); break;
        case 'units_desc': list.sort((a,b) => -dir * (b.unit_count - a.unit_count)); break;
        case 'rating': list.sort((a,b) => dir * ((b.averageRating ?? 0) - (a.averageRating ?? 0))); break;
        case 'rating_desc': list.sort((a,b) => -dir * ((b.averageRating ?? 0) - (a.averageRating ?? 0))); break;
        case 'ranking': list.sort((a,b) => dir * ((a.bestGlobalRank ?? 9999) - (b.bestGlobalRank ?? 9999))); break;
        case 'fee_asc': list.sort((a,b) => dir * ((a.minTuitionFee ?? 99999) - (b.minTuitionFee ?? 99999))); break;
      }
    }
    return list;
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
export const getFavorites = async () => {
  const res = await fetch(`${API_BASE}/university/favorites`, {
    headers: getAuthHeaders()
  });
  if (res.status === 401) throw new Error('UNAUTHORIZED');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
};
