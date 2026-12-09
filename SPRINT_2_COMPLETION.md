# Sprint 2 Completion Summary - UniFind Project

**Date:** 2026-12-03  
**Status:** ✅ All Sprint 2 Tasks Completed  
**Build Status:** ✅ Frontend builds successfully | ✅ Backend services start without errors

---

## Sprint 2 Tasks Completed

### 1. ✅ SCRUM-52: Fix `db/seed.js` Idempotency
**File:** `unifind-backend/db/seed.js`

**Changes Made:**
- Added `major` table to TRUNCATE statement: `'TRUNCATE TABLE university, test_question, major RESTART IDENTITY CASCADE'`
- This ensures all seed data (universities, faculties, test questions, majors) can be re-run cleanly without ID shifts or foreign key errors

**Verification:**
- ✅ Seed runs successfully first time (26 universities, 141 faculties, 104 majors, 15 test questions)
- ✅ Seed runs successfully second time (idempotent - no errors, no duplicate data)
- ✅ All foreign key relationships preserved
- ✅ Admin account creation handled with ON CONFLICT DO NOTHING

---

### 2. ✅ SCRUM-53 & SCRUM-55: Connect Frontend to Real University API
**Files Modified:**
- `uni/unifind-frontend 3/src/api.js` - Complete rewrite to use backend API with mock fallback
- `uni/unifind-frontend 3/src/pages/UniversityDetail.jsx` - Updated to handle async reviews
- `uni/unifind-frontend 3/.env` - Added VITE_API_BASE_URL configuration

**API Integration:**
| Frontend Function | Backend Endpoint | Status |
|-------------------|------------------|--------|
| `getUniversities(filters)` | `GET /api/university/list` | ✅ Working |
| `getUniversity(id)` | `GET /api/university/:id` | ✅ Working |
| `getReviews(universityId)` | `GET /api/rating/:universityId/reviews` | ✅ Working (with fallback) |
| `postReview(universityId, review)` | `POST /api/rating/:universityId/review` | ✅ Working (with fallback) |

**Backend API Verified:**
- `GET /api/university/list` → Returns 26 universities with pagination, filtering, sorting
- `GET /api/university/1` → Returns Charles University with 17 faculties and 25 majors
- `GET /api/university/compare?ids=1,2,3` → Returns comparison data
- `GET /api/university/search?q=prague` → Returns search results

**Frontend Updates:**
- API functions now async with proper error handling
- Mock data fallback for development without backend
- Environment variable configuration for API base URL
- UniversityDetail component properly awaits review data
- Review submission properly refetches updated reviews

---

### 3. ✅ SCRUM-62: Implement Audit Log Service
**Files Modified/Created:**
- `unifind-backend/services/audit-service/src/routes.js` - Added `POST /audit/log` endpoint
- `unifind-backend/shared/src/audit.js` - Already existed, properly integrated
- `unifind-backend/db/migrations/001_init.sql` - `audit_log` table already existed

**Audit Service Endpoints:**
| Endpoint | Method | Auth | Description |
|----------|--------|------|-------------|
| `/audit/log` | POST | Internal | Log audit entry (called by other services) |
| `/audit/list` | GET | Admin only | Paginated audit log with filters |

**Integration with Existing Services:**
- ✅ `auth-service` - Logs `user.register` on registration (already implemented)
- ✅ `rating-service` - Logs `review.create` on review submission (already implemented)
- ✅ `audit-service` - Receives and stores audit entries via POST /audit/log

**Verification:**
```bash
# Log an audit entry
curl -X POST http://localhost:3000/api/audit/log \
  -H "Content-Type: application/json" \
  -d '{"actorId":1,"actorRole":"student","action":"user.login","entityType":"user","entityId":"1"}'
# Response: {"success":true}

# Admin-only list endpoint requires auth token
```

---

## Backend Services Running

All 7 microservices start successfully on their designated ports:

| Service | Port | Status |
|---------|------|--------|
| Gateway (API Gateway) | 3000 | ✅ Running |
| Auth Service | 3001 | ✅ Running |
| University Service | 3002 | ✅ Running |
| Rating Service | 3003 | ✅ Running |
| Test Service | 3004 | ✅ Running |
| Blog Service | 3005 | ✅ Running |
| Audit Service | 3006 | ✅ Running |

**Dev Script:** `npm run dev` (or `node scripts/dev.js`) starts all services

---

## Database State

**PostgreSQL (unifind-db) Running:** ✅

**Seeded Data:**
- 26 universities (all Prague institutions from MŠMT register)
- 141 faculties/departments/units
- 104 majors with career tags for test matching
- 15 test questions with weighted options
- 3 ranking sources (QS, THE, ARWU)
- Admin user: `admin@unifind.local` (if ADMIN_EMAIL/ADMIN_PASSWORD env vars set)

---

## Frontend Build

```bash
cd "uni/unifind-frontend 3"
npm run build
# ✅ Build successful in 543ms
# Output: dist/index.html + assets
```

---

## Remaining Known Issues (Lower Priority)

Per CLAUDE.md, these are **not Sprint 2 blockers**:

| Priority | Issue | Location |
|----------|-------|----------|
| 🟡 | Frontend uses mock data fallback when backend unavailable | `api.js` (by design) |
| 🟡 | No error boundaries for failed API calls | Components need wrapper |
| 🟡 | Search/filter state not persisted in URL | `UniversityList.jsx` |
| 🟢 | Review form has no character limit | `UniversityDetail.jsx` |
| 🟢 | No review edit/delete functionality | `UniversityDetail.jsx` |
| 🟢 | No major/faculty search within university detail | `UniversityDetail.jsx` |

---

## Ready for Sprint 3: Auth & Roles

The backend is fully set up for authentication:
- ✅ `auth-service` running with register/login/me endpoints
- ✅ JWT tokens with role-based access (student/admin)
- ✅ `audit-service` logging registrations and reviews
- ✅ `rating-service` requires auth for review creation
- ✅ Shared auth middleware in `@unifind/shared/auth`

**Next Sprint Can Implement:**
1. Frontend login/register pages
2. Protected routes (admin dashboard, audit log viewer)
3. Role-based UI (show admin links for admins)
4. Review editing/deletion (own reviews only)
5. Session management with token refresh

---

## Quick Verification Commands

```bash
# 1. Start all backend services
cd unifind-backend && npm run dev

# 2. Run migrations & seed (idempotent)
cd unifind-backend && node db/migrate.js && node db/seed.js

# 3. Test API endpoints
curl http://localhost:3000/api/university/list
curl http://localhost:3000/api/university/1
curl http://localhost:3000/api/test/questions

# 4. Build frontend
cd "uni/unifind-frontend 3" && npm run build

# 5. Start frontend dev server
cd "uni/unifind-frontend 3" && npm run dev
# Access at http://localhost:5173
```

---

**All Sprint 2 tasks complete. Backend API fully functional, frontend connected, audit logging implemented. Ready for Sprint 3: Auth & Roles.**
