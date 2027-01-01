# UniFind Project Documentation

**Last Updated:** 2026-11-19  
**Project:** University Finder for Prague Higher Education Institutions

## Project Overview

UniFind is a web application helping students discover and compare universities in Prague. It includes:

- **University Directory**: Search, filter, and browse Prague universities
- **University Profiles**: Detailed pages with faculties, programs, and student reviews
- **Side-by-Side Comparison**: Compare up to 3 universities
- **Career & Major Guidance Test**: 15-question assessment matching students to majors based on interests and preferences
- **Student Reviews & Ratings**: Community-driven feedback system

## Architecture

### Frontend
- **Location**: `uni/unifind-frontend 3/`
- **Stack**: React + Vite, React Router
- **Key Pages**:
  - `UniversityList.jsx` - Main directory with search/filters
  - `UniversityDetail.jsx` - University profile with reviews
  - `Compare.jsx` - Side-by-side comparison
  - `CareerTest.jsx` - 15-question assessment
  - `TestResults.jsx` - Top 3 major recommendations
- **Data Layer**: `api.js` - Currently uses mock JSON data from `data/prague_universities_en.json`

### Backend
- **Location**: `unifind-backend/`
- **Architecture**: Microservices with API Gateway
- **Services**:
  - `university-service` - University data, search, comparison
  - `test-service` - Career test questions and major matching algorithm
  - `rating-service` - Reviews and ratings
  - `auth-service` - User authentication
  - `blog-service` - Content management
  - `audit-service` - Activity logging
- **Database**: PostgreSQL 16
- **Shared Library**: `@unifind/shared` - DB connection, validation, error handling

### Database Schema
- **Location**: `unifind-backend/db/migrations/001_init.sql`
- **Key Tables**:
  - `university` - Institution records
  - `faculty` - Faculties/departments/units
  - `major` - Study programs with tags for test matching
  - `test_question` - 15 questions with weighted options (JSONB)
  - `review` - Student reviews (1 per user per university)
  - `ranking_entry` - Global rankings (QS, THE, ARWU)
  - `app_user` - User accounts
  - `audit_log` - Activity tracking

## Test Question Algorithm

The career test uses a tag-based scoring system:

1. **15 Questions** cover: problem-solving style, work environment, subject interests, teamwork preferences, decision-making, learning style, career motivations, structure vs flexibility, communication style, ethics, technology affinity, international orientation
2. **Each Option** has weighted tags (e.g., `{"analytical": 3, "technical": 2, "research": 2}`)
3. **Available Tags**: analytical, technical, research, creative, design, innovation, collaborative, communication, management, practical, engineering, business, humanities, arts, medical, science, leadership, law, journalism, entrepreneurship, teaching, social, international, architecture, computer_science, mathematics, economics, media
4. **Scoring Algorithm** (test-service/src/routes.js:46-90):
   - Accumulate tag scores from all user answers
   - Sort tags by score, take top 8
   - Query majors with overlapping tags using PostgreSQL array operators
   - Calculate match percentage: `(overlap_score / total_user_score) * 100`
   - Return top 3 majors with explanations

## Critical Bugs & Issues (TODO)

### 🔴 High Priority

- [ ] **Frontend-Backend Disconnect**: Frontend `api.js` uses mock JSON data instead of calling backend API endpoints
  - Affects: University list, university details, reviews
  - Location: `uni/unifind-frontend 3/src/api.js:24-26`
  - Fix: Replace `getUniversities()` and `getUniversity()` with actual fetch calls to `/api/university/list` and `/api/university/:id`

- [ ] **Hardcoded API URL**: No environment variable configuration for API base URL
  - Location: `uni/unifind-frontend 3/src/pages/CareerTest.jsx:4`
  - Current: `const API_BASE = "http://localhost:3000/api"`
  - Fix: Use `import.meta.env.VITE_API_BASE_URL` with `.env` file

- [ ] **Memory-Only Reviews**: Reviews stored in frontend memory, lost on page reload
  - Location: `api.js:17-22`
  - Backend endpoint exists but unused: `/api/rating/` (rating-service)
  - Fix: Replace `reviewStore` Map with actual POST/GET calls to rating-service

- [ ] **Missing Error Boundaries**: React components lack error boundary wrappers for failed API calls
  - Locations: `UniversityDetail.jsx:14-16`, `UniversityList.jsx:10`, `CareerTest.jsx:15-29`
  - Fix: Add error boundary component and wrap pages, handle promise rejections in useEffect

- [ ] **Race Condition in Add to Compare**: `onClick` handler adds university then navigates immediately
  - Location: `UniversityDetail.jsx:97`
  - Issue: `add(uni.id)` then `navigate("/compare")` may lose state update
  - Fix: Use `navigate("/compare", { state: { addId: uni.id } })` or await state update

### 🟡 Medium Priority

- [ ] **Duplicate Universities in Compare**: Same university can be selected in multiple comparison slots
  - Location: `Compare.jsx:28-36`
  - Fix: Filter out already-selected universities from dropdown options

- [ ] **Backend Compare Endpoint Unused**: Frontend doesn't call `/api/university/compare?ids=1,2,3`
  - Location: `Compare.jsx:8` - uses full `getUniversities()` instead
  - Fix: Call backend endpoint with selected IDs for optimized data fetching

- [ ] **Missing Foreign Key Validation**: Test results don't validate `universityId` exists before rendering links
  - Location: `TestResults.jsx:64, 74`
  - Issue: If major.universityId is invalid, links break with 404
  - Fix: Add frontend validation or backend JOIN constraint

- [ ] **Ambiguous Empty State**: "No results found" doesn't distinguish between session loss vs no matching majors
  - Location: `TestResults.jsx:28-39`
  - Backend returns `{recommendedMajors: []}` when no majors match tags (test-service routes.js:72)
  - Fix: Return error code or message field, update frontend to show "No matching majors found. Try retaking the test."

- [ ] **No Loading State Recovery**: Career test submission has no network error recovery
  - Location: `CareerTest.jsx:73-93`
  - Issue: `sessionStorage.setItem` happens before navigation (line 87), could corrupt state on network failure
  - Fix: Move sessionStorage write after successful response validation

### 🟢 Low Priority / Enhancements

- [ ] **Search/Filter State Not Persisted**: University list filters reset on page navigation
  - Consider: URL query params for bookmarkable searches

- [ ] **No Major/Faculty Search in University Detail**: Users can't search within university's programs
  - Consider: Add search box on detail page to filter faculties/majors

- [ ] **Review Form Has No Character Limit**: Text area has no validation for max length
  - Location: `UniversityDetail.jsx:93`
  - Consider: Add maxLength and character counter

- [ ] **No Review Edit/Delete**: Users cannot modify reviews after posting
  - Backend has constraint: 1 review per user per university (schema line 91)
  - Consider: Add edit/delete functionality or change-of-mind flow

## Fixed on branch fix/audit-auth-seed-filters (2026-12-27)

- Auth: Google login no longer returns `passwordHash`; Google-only accounts get a clear message on password login; CORS accepts a comma-separated `CORS_ORIGIN` and any localhost port in development; `AuthContext` keeps the token in state and only drops it on 401/403.
- Seed: `db/enrichment.js` holds deterministic rules (no randomness). Programs come from faculty names. The doctoral level is stored as `Doctoral` (schema CHECK constraint); the API shows `PhD` and the list filter accepts both. PhD only at the 11 accredited universities.
- List API: `q` matches faculty and major names, `minRating` is counted in `total`, sort directions fixed, default `pageSize` is 100, the `field` alias was removed (use `fieldOfStudy` / `category`).
- List page: inputs stay mounted while loading, search and fee are debounced, stale requests are aborted, the header shows the server total.
- Fees: `FEES` in `db/enrichment.js` holds tuition per university (2026/27 or latest published, EU rate, CZK at ~24.5 CZK/EUR; checked 2027-01-01), with per-faculty and per-programme overrides; fees not confirmed on an official price list are marked `estimate` and their university note says so. Cards show the fee range.
- Removed: `uni/__MACOSX/`, root `unifind_database.sql`, `verify_seed.js`, `scripts/diagnose.js`, `setup-career-test.*`, old status docs (setup now lives in README "Running locally").

## Data Sources

- **Prague Universities**: MŠMT (Ministry of Education) register, as of 2026-11-11
- **Data File**: `uni/unifind-frontend 3/src/data/prague_universities_en.json`
- **Seed Scripts**: 
  - `unifind-backend/db/data/test_questions_seed.sql` - 15 career test questions
  - `unifind-backend/db/data/majors_seed.sql` - Study programs with tags

## Development Commands

### Frontend
```bash
cd "uni/unifind-frontend 3"
npm install
npm run dev  # Vite dev server
```

### Backend
```bash
cd unifind-backend
npm install
npm run dev  # Starts all services via scripts/dev.js
```

### Database
```bash
cd unifind-backend/db
node migrate.js  # Run migrations
node seed.js     # Seed initial data
```

## API Endpoints Reference

### University Service (`/api/university/`)
- `GET /list?q&type&category&city&major&language&maxFee&sort&order&page&pageSize` - Filtered list
- `GET /search?q=...` - Search by name/abbreviation/faculty/major
- `GET /compare?ids=1,2,3` - Compare 2-4 universities
- `GET /:id` - University detail with faculties and majors

### Test Service (`/api/test/`)
- `GET /questions` - All 15 test questions with options
- `POST /submit` - Submit answers, get top 3 major recommendations
  - Body: `{ answers: [{ questionId: number, optionId: string }] }`
  - Response: `{ recommendedMajors: [{ majorId, majorName, universityId, universityName, universityAbbreviation, matchPercentage, explanation }] }`

### Rating Service (`/api/rating/`)
- `GET /:universityId/reviews` - Get reviews for university
- `POST /:universityId/review` - Submit review (requires auth)

## QA Audit Summary (2026-11-19)

**Test Scenarios Executed**: 8  
**Total Steps**: 28  
**Passed**: 16 ✓  
**Failed**: 12 ✗  

**Critical Findings**:
1. Frontend operates on mock data, backend APIs fully implemented but unused
2. No environment variable configuration for API endpoints
3. Review system non-functional (memory-only storage)
4. Missing error handling and validation in multiple components
5. Comparison feature allows duplicates and doesn't use optimized backend endpoint

**Recommended Priority**: Fix frontend-backend integration first (mock data → real API calls), then add error boundaries, then address UX issues (duplicates, empty states).

## Notes for Future Development

- Backend microservices are production-ready with proper validation, parameterized queries, and error handling
- Frontend UI/UX is complete but needs integration work
- Database schema supports all planned features including rankings, blog, audit logs (not yet implemented in frontend)
- Test algorithm is functional and returns sensible results based on tag matching
- Consider adding TypeScript for better type safety across frontend-backend boundary
- Consider adding E2E tests (Playwright/Cypress) to catch integration issues earlier

---

*This documentation was generated through code inspection and QA audit. For questions or updates, maintain this file as the source of truth for project context.*
