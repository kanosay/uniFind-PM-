# UniFind – Future Task List (Post-Sprint 2)

> Generated from QA Test Execution Report (2026-12-03)
> Pass Rate: 73.8% | 6 Critical/High bugs | 3 Blocked test cases

---

## 🔴 Critical (Block Release)

### 1. Fix Google OAuth `/auth/google` 404
- **File:** `unifind-backend/services/auth-service/src/index.js`
- **Problem:** Route defined in `routes.js:52` but returns 404 on both gateway (3000) and auth-service (3001)
- **Root Cause:** `bootstrapService` mount path mismatch — check if router mounted under `/auth`
- **Verify:** `curl -X POST http://localhost:3001/auth/google -d '{"credential":"test"}'` should NOT return `{"code":"NOT_FOUND"}`
- **Effort:** 1–2 hrs

### 2. Align Review API Endpoints (Frontend ↔ Backend)
- **Files:** 
  - `uni/unifind-frontend 3/src/api.js` (lines 72–102)
  - `unifind-backend/services/rating-service/src/routes.js`
- **Current Mismatch:**
  | Frontend Calls | Backend Exposes |
  |----------------|-----------------|
  | `GET /rating/:id/reviews` | `GET /review/list?universityId=` |
  | `POST /rating/:id/review` | `POST /review/create` |
- **Fix:** Update `api.js` to use correct endpoints + add auth headers to POST
- **Effort:** 30 min

---

## 🟡 High (Should Fix Before Demo)

### 3. Fix CareerTest.jsx Hardcoded API_BASE
- **File:** `uni/unifind-frontend 3/src/pages/CareerTest.jsx:4`
- **Change:** `const API_BASE = "http://localhost:3000/api"` → `import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api"`
- **Effort:** 5 min + rebuild

### 4. Auto-Open Login Modal on Protected Actions
- **Context:** "Save" / "Post Review" buttons show toast "Please log in" but don't open modal
- **Files:** `UniversityDetail.jsx` (lines 72–98, 50–70), `AuthContext.jsx` (add `openLoginModal()`)
- **UX:** Click "Save" → if not authenticated → open AuthModal with `initialMode='login'` → on success → retry action
- **Effort:** 1–2 hrs

### 5. Debounce/Cache Review Fetches in Sort
- **File:** `uni/unifind-frontend 3/src/pages/UniversityList.jsx:30`
- **Problem:** `getReviews(id)` called inside sort comparator → 26+ parallel requests per sort change
- **Fix:** Pre-fetch all reviews once via `Promise.all` or add in-memory cache in `api.js`
- **Effort:** 30 min

---

## 🟢 Medium (Nice to Have)

### 6. Global Error Boundary + Friendly Error Toasts
- **Files:** New `ErrorBoundary.jsx`, enhance `AuthContext`/`api.js` error handling
- **Scope:** Catch network errors, 5xx, malformed JSON → show user-friendly toast (not console only)
- **Effort:** 1–2 hrs

### 7. Production Google OAuth Integration
- **Frontend:** Add `@react-oauth/google` or Google Identity Services script
- **Backend:** Set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env`
- **Dev Fallback:** Fix mock token format (needs `email`, `name`, `sub` in payload)
- **Effort:** 2–3 hrs

### 8. Fix Dev Mock Google Token Format
- **File:** `uni/unifind-frontend 3/src/components/AuthModal.jsx:37–44`
- **Current:** Payload missing `email`, `name`, `sub` fields
- **Expected by backend (routes.js:75–78):**
  ```json
  { "sub": "123", "email": "test@student.local", "name": "Test Student", "given_name": "Test" }
  ```
- **Effort:** 15 min

---

## 📋 Verification Checklist (Run After Fixes)

| Test | Command / Action | Expected |
|------|------------------|----------|
| Google OAuth works | `curl -X POST http://localhost:3001/auth/google -d '{"credential":"<valid-jwt>"}'` | Returns `{user, token}` |
| Reviews load | Open `/universities/1` → check Reviews section | Shows reviews or "No reviews yet" |
| Post review | Login → submit review on detail page | Review appears, average updates |
| Save favorite | Login → click ☆ Save → refresh | Shows ★ Saved |
| Career Test | Run `npm run build` in frontend → `/test` | No console errors, works |
| Sort by rating | Home → Sort: "Student rating" | No N+1 network storm in DevTools |

---

## 🗂️ File Reference Map

```
unifind-backend/
├── services/auth-service/
│   ├── src/index.js          # ← Check bootstrapService mount path
│   ├── src/routes.js         # ← /auth/google defined here
│   └── package.json          # ← google-auth-library v9 present
├── services/rating-service/
│   └── src/routes.js         # ← /review/list, /review/create
├── gateway/src/index.js      # ← Proxy rules for /api/auth/*, /api/review/*
└── shared/src/service.js     # ← bootstrapService implementation

uni/unifind-frontend 3/src/
├── api.js                    # ← Review endpoints WRONG (fix lines 72–102)
├── pages/
│   ├── CareerTest.jsx        # ← Hardcoded API_BASE (line 4)
│   ├── UniversityDetail.jsx  # ← Save/Review handlers
│   └── UniversityList.jsx    # ← N+1 review fetch in sort (line 30)
├── components/
│   └── AuthModal.jsx         # ← Mock Google token format (lines 37–44)
└── AuthContext.jsx           # ← Add openLoginModal() helper
```

---

## 📝 Notes for Next Session

1. **Start with auth-service debugging** — add `console.log('[auth] mounted /auth/google')` in routes.js to confirm mount
2. **Check gateway proxy order** — auth route is first in `routes` array (line 14), should match before university
3. **Frontend rebuild required** after any `api.js` or `CareerTest.jsx` changes
4. **Database seeded** with 26 universities, 141 faculties, 104 majors, 15 test questions, admin user
5. **Run commands:**
   ```bash
   # Backend (terminal 1)
   cd Ufind/unifind-backend && npm run dev
   
   # Frontend (terminal 2)  
   cd "Ufind/uni/unifind-frontend 3" && npm run dev
   ```

---

*Last updated: 2026-12-03 | Next review: after Critical fixes deployed*