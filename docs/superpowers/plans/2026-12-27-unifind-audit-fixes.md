# UniFind Audit Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix auth leaks and CORS, replace random seed enrichment with deterministic rules, fix list filters/search on both ends, and remove repo leftovers.

**Architecture:** Seed rules move into a pure module `db/enrichment.js` (unit-tested without a DB); `seed.js` just applies them. Backend fixes stay inside existing files (auth routes, shared config, university DAO/routes). Frontend fixes stay in `AuthContext.jsx`, `AuthModal.jsx`, `api.js`, `UniversityList.jsx`. End-to-end checks extend the existing `test/smoke.test.js`.

**Tech Stack:** Node 20 ESM, Express, PostgreSQL 16 (`pg`), `node:test`; React 18 + Vite 5.

**Spec:** `docs/superpowers/specs/2026-12-27-unifind-audit-fixes-design.md`

## Global Constraints

- Do NOT edit `db/data/majors_seed.sql`, any file in `db/migrations/`, `.env`, `.env.example`, `docker-compose.yml`.
- No `Math.random()` anywhere in `seed.js` / `enrichment.js`; two seed runs must yield identical data.
- Degree values: exactly `Bachelor`, `Master`, `PhD`. `PhD` only for these 11 `university.name` values: `Charles University`, `Czech Technical University in Prague`, `Prague University of Economics and Business`, `Czech University of Life Sciences Prague`, `University of Chemistry and Technology, Prague`, `Academy of Performing Arts in Prague`, `Academy of Fine Arts in Prague`, `Academy of Arts, Architecture and Design in Prague`, `Police Academy of the Czech Republic in Prague`, `CEVRO University`, `Metropolitan University Prague`.
- Language: exactly `Czech` or `English`. Study mode: exactly `Full-time`, `Part-time / Combined`, `Online`.
- Fees (EUR/yr): Czech-taught at Public/State = 0. English at public: medicine/dentistry 14000–16000; engineering/IT 4000–6000; business/economics 4000–7000; other 3000–5000. Private Czech 2000–4500; private English 4500–11000 (AAU, UNYP top of range).
- Field of study values (9): `IT & Computer Science`, `Economics & Business`, `Engineering & Technology`, `Medicine & Health`, `Arts & Design`, `Law & Public Policy`, `Social Sciences & Humanities`, `Natural Sciences`, `Agriculture & Environment`.
- Any HTTP call in tests/verification uses a timeout (`AbortSignal.timeout(5000)` / `curl --max-time 5`). No hanging commands.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work on branch `fix/audit-auth-seed-filters`.

## Review Focus

1. **Typing in search/fee box while a fetch is in flight** — input keeps focus and value; stale response never overwrites a newer one (Task 6 manual check + request-id guard).
2. **Google login for an existing email/password user** — response contains no `passwordHash` (Task 3 smoke test).
3. **Degree filter `PhD` vs `Doctoral`** — both return the same non-empty set (Task 5 smoke test).
4. **Backend reachable but token expired vs backend down on app load** — 401 clears token, network error keeps it (Task 4 manual check).
5. **`minRating` combined with paging** — `total` equals number of matching items (Task 5 smoke test).

---

### Task 1: Deterministic enrichment rules module

**Files:**
- Create: `unifind-backend/db/enrichment.js`
- Test: `unifind-backend/test/enrichment.test.js`

**Interfaces:**
- Produces (all pure, named exports):
  - `PHD_UNIVERSITIES: Set<string>` (the 11 names)
  - `fieldFor(text: string): string` — keyword match on faculty/program name → one of the 9 fields; fallback `'Social Sciences & Humanities'`.
  - `programsForFaculty(facultyName: string): Array<{ name: string, field: string, longCycle: boolean, english: boolean }>` — keyword table (e.g. `/Medicine/` → General Medicine (longCycle, english), Dentistry (longCycle, english); `/Law/` → Law (longCycle); `/Information Technology|Informatics/` → Informatics (english); `/Pharmacy/`, `/Mechanical|Electrical|Civil|Chemical|Transportation|Biomedical|Nuclear/`, `/Architecture/`, `/Economics|Finance|Business|Management|International Relations/`, `/Agrobiology|Forestry|Environmental|Tropical/`, `/Science|Mathematics/`, `/Arts|Social Sciences|Humanities|Education|Theolog/`, `/Theatre|Film|Music|Painting|Sculpture|Design|Graphic|Applied Arts|Intermedia|Media/`, `/Security/`). Unmatched → `[]`. Return 1–3 programs per faculty; program names must be plausible for that faculty.
  - `degreesFor(uniName: string, longCycle: boolean): string[]` — longCycle → `['Master']` (+`'PhD'` if accredited); else `['Bachelor','Master']` (+`'PhD'` if accredited).
  - `languagesFor(uni: {name, type}, program: {english}): string[]` — `AAU`/`UNYP` (`Anglo-American University`, `University of New York in Prague`) → `['English']`; public/state → `['Czech']` plus `'English'` when `program.english`; other private → `['Czech']` plus `'English'` when `program.english`.
  - `feeFor({ uniType, uniName, language, field }): number` — deterministic value inside the Global Constraints ranges (pick fixed points, e.g. a lookup table; AAU/UNYP 10000–11000).
  - `studyModeFor({ uniName, uniType, field, degree }): string` — public: `Full-time`, except `Part-time / Combined` for Economics & Business / Law & Public Policy Master; private: `Part-time / Combined` for Master, `Full-time` otherwise; `Online` for `Unicorn University`, `NEWTON University`, `AMBIS University`, `University of Finance and Administration` Bachelor.
  - `normalizeLanguage(v: string|null, uniType: string): 'Czech'|'English'` — mixed/empty → `'Czech'` for Public/State, `'English'` for AAU/UNYP handled by caller via `languagesFor`; otherwise keep valid value.
  - `normalizeStudyMode(v: string|null): string` — map `Combined`/`Part-time`/`Distance` → `Part-time / Combined`/`Online`; invalid → `Full-time`.
  - `UNIVERSITY_PROFILES: Record<string, { note: string, district: string, website: string }>` — 26 entries (reuse/correct the existing `richDescriptions` text in `seed.js`; websites from `db/data/prague_universities_en.json`).
  - `buildProgramRows(uni: {id,name,type}, faculties: Array<{id,name}>): Array<{ university_id, faculty_id, name, degree_level, language, study_mode, tuition_fee_eur, field_of_study, tags }>` — cross product of programs × degrees × languages; `name` gets suffix ` (Master)` / ` (PhD)` / ` (English)` as needed so names are unique per faculty. `tags` from a field→tags table (reuse `FIELD_TAGS` in current `seed.js`).

- [ ] **Step 1: Write the failing tests** in `test/enrichment.test.js` (`node:test` + `node:assert/strict`):
  - `programsForFaculty('Faculty of Law')` → names include `'Law'`, none in field `'Medicine & Health'`.
  - `programsForFaculty('First Faculty of Medicine')` includes `General Medicine` with `longCycle: true`.
  - `programsForFaculty('Department of Art History and Theory')` all fields ∈ {Arts & Design, Social Sciences & Humanities}.
  - `degreesFor('Pan-European University', false)` → `['Bachelor','Master']`; `degreesFor('Charles University', true)` → `['Master','PhD']`.
  - For every uni in `db/data/prague_universities_en.json`, `buildProgramRows(...)`: every `degree_level ∈ {Bachelor,Master,PhD}`, `PhD` only if `PHD_UNIVERSITIES.has(name)`, `language ∈ {Czech,English}`, `study_mode ∈` the 3 values, `field_of_study ∈` the 9 values; Public/State + Czech ⇒ fee 0; English at public medicine ⇒ 14000 ≤ fee ≤ 16000; private ⇒ 2000 ≤ fee ≤ 11000.
  - Determinism: `JSON.stringify(buildProgramRows(u, f))` equal across two calls.
  - No duplicate `(faculty_id, name)` pairs.
  - `normalizeStudyMode('Combined') === 'Part-time / Combined'`, `normalizeStudyMode('Distance') === 'Online'`, `normalizeStudyMode('x') === 'Full-time'`.
  - `Object.keys(UNIVERSITY_PROFILES).length === 26`, each has non-empty `note`, `district`, `website` starting `https://`.
- [ ] **Step 2:** Run `node --test test/enrichment.test.js` — Expected: FAIL (module not found).
- [ ] **Step 3:** Implement `db/enrichment.js` per Interfaces. Keep it data-table driven; target < 250 lines.
- [ ] **Step 4:** Run `node --test test/enrichment.test.js` — Expected: all pass.
- [ ] **Step 5: Commit** `feat(seed): deterministic enrichment rules module`.

### Task 2: Rewire seed.js and verify DB invariants

**Files:**
- Modify: `unifind-backend/db/seed.js` (delete `PHD_UNIVERSITIES`, `FIELD_OF_STUDY_MAP`, `updateBaseMajors`, `enrichMajors`; keep the transaction body for universities/faculties/rankings/questions/majors_seed/admin)
- Test: `unifind-backend/test/seed.invariants.test.js` (needs DB, not the HTTP stack)

**Interfaces:**
- Consumes: everything from Task 1.
- Produces: seeded DB where `major.degree_level ∈ {Bachelor,Master,PhD}`.

- [ ] **Step 1: Write `test/seed.invariants.test.js`** using `pool` from `@unifind/shared/db` (close in `after`). Assertions via SQL:
  - `SELECT count(*) FROM major m JOIN university u ON u.id=m.university_id WHERE m.degree_level='PhD' AND u.name <> ALL($1)` with the 11 names → 0.
  - `... WHERE language NOT IN ('Czech','English') OR language IS NULL` → 0.
  - `... WHERE study_mode NOT IN ('Full-time','Part-time / Combined','Online') OR study_mode IS NULL` → 0.
  - `... WHERE degree_level NOT IN ('Bachelor','Master','PhD')` → 0.
  - `... WHERE u.type IN ('Public','State') AND m.language='Czech' AND m.tuition_fee_eur <> 0` → 0.
  - `... WHERE field_of_study IS NULL` → 0.
  - Each of the 11 universities has ≥ 1 PhD row.
  - `SELECT count(*) FROM university WHERE note IS NULL OR website IS NULL` → 0.
- [ ] **Step 2:** Run `npm run db:migrate && npm run db:seed && node --test test/seed.invariants.test.js` — Expected: FAIL (current random seed has `Doctoral`, `null` fields, etc.).
- [ ] **Step 3:** In `seed.js`, after `majors_seed.sql` runs: (a) normalize base majors — for each row set `language = normalizeLanguage`, `study_mode = normalizeStudyMode`, `degree_level` `Doctoral`→`PhD` (and to `Master` if uni not accredited), `field_of_study = fieldFor(faculty name + ' ' + major name)`, `tuition_fee_eur = feeFor(...)`, keep existing `tags`; (b) insert `buildProgramRows` for every university, skipping a row when a major with the same `(faculty_id, lower(name))` already exists; (c) apply `UNIVERSITY_PROFILES` (`note`, `website`; `address` only when NULL → `'Prague – ' + district'`); (d) print summary: total majors, PhD count per university, language split. Use batched multi-row `INSERT` (one per university) instead of per-row queries.
- [ ] **Step 4:** Run seed twice and diff: `npm run db:seed && node -e "<dump SELECT md5(string_agg(name||degree_level||language||study_mode||tuition_fee_eur, ',' ORDER BY id)) FROM major>"` — Expected: identical hash both runs. Then `node --test test/seed.invariants.test.js` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(seed): apply deterministic enrichment; remove random generator`.

### Task 3: Auth backend + CORS

**Files:**
- Modify: `unifind-backend/services/auth-service/src/routes.js` (`/login`, `/google`)
- Modify: `unifind-backend/shared/src/config.js` (add `isAllowedOrigin`)
- Modify: `unifind-backend/shared/src/service.js`, `unifind-backend/gateway/src/index.js` (use it)
- Test: `unifind-backend/test/config.test.js`; extend `unifind-backend/test/smoke.test.js`

**Interfaces:**
- Produces: `isAllowedOrigin(origin: string|undefined, { allowList: string[], env: string }): boolean` exported from `@unifind/shared/config`; `config.corsOrigins: string[]` (from comma-split `CORS_ORIGIN`). CORS option becomes `cors({ origin: (o, cb) => cb(null, isAllowedOrigin(o, …)) })`.

- [ ] **Step 1: Write `test/config.test.js`:** `isAllowedOrigin(undefined, …)` → true (curl/server-to-server); `'http://localhost:5173'` in list → true; `'http://localhost:5174'` with env `development` → true; same with env `production` → false; `'http://127.0.0.1:5173'` dev → true; `'https://evil.com'` dev → false.
- [ ] **Step 2:** `node --test test/config.test.js` — Expected: FAIL.
- [ ] **Step 3:** Implement `isAllowedOrigin` + `config.corsOrigins`; wire into `service.js` and gateway.
- [ ] **Step 4:** `node --test test/config.test.js` — Expected: PASS.
- [ ] **Step 5:** Fix `routes.js`:
  - `/login`: if row exists and `passwordHash` is null → `throw unauthorized('This account uses Google sign-in')`.
  - `/google`: always respond with `users.findById(id)` result (never the `WithHash` row); check `user.googleId` (camelCase); if `user.googleId && user.googleId !== googleId` → `throw conflict('Email is linked to a different Google account')`; `create` for new Google users passes `passwordHash: null`.
- [ ] **Step 6: Extend `smoke.test.js`** (all `fetch` calls get `signal: AbortSignal.timeout(5000)`): test `'google login for existing password user does not leak hash'` — register email X, POST `/api/auth/google` with dev mock JWT (`base64url(header).base64url({sub:'g-'+Date.now(), email:X, name:'T'}).sig`), assert status 200, `body.user.passwordHash === undefined`, `body.token` truthy. Test `'CORS allows dev localhost port'` — `fetch('/api/health', {headers:{Origin:'http://localhost:5174'}})` → header `access-control-allow-origin === 'http://localhost:5174'`.
- [ ] **Step 7:** Start stack in background (`npm run dev`), wait for `/api/health` 200 with a bounded poll (`curl --max-time 2`, ≤ 30 tries), run `npm test` — Expected: all pass. Stop the stack you started.
- [ ] **Step 8: Commit** `fix(auth): no hash leak in google login, google-only login message, dev CORS`.

### Task 4: Auth frontend

**Files:**
- Modify: `uni/unifind-frontend 3/src/AuthContext.jsx`
- Modify: `uni/unifind-frontend 3/src/components/AuthModal.jsx`

**Interfaces:**
- Produces: context value `{ user, token, loading, login, register, loginWithGoogle, logout, isAuthenticated, isStudent, isAdmin }` — same keys as today; `token` now React state.

- [ ] **Step 1:** `AuthContext.jsx`: `const [token, setToken] = useState(() => localStorage.getItem('unifind_token'))`; one `persist(token, user)` helper used by login/register/google/logout. Init: on `/auth/me` 401/403 → clear; on network error → keep token, leave `user` null, `console.warn`. Wrap fetches so a `TypeError` (network) becomes `Error("Can't reach the server. Is the backend running?")`.
- [ ] **Step 2:** `AuthModal.jsx`: `email.trim()` before submit; `useEffect` on `[isOpen, initialMode]` resets `mode`, `form`, `error`; Google effect: skip when `!isOpen`, reset `isGoogleInitialized` when modal closes.
- [ ] **Step 3:** `cd "uni/unifind-frontend 3" && npm run build` — Expected: build succeeds, no warnings about undefined imports.
- [ ] **Step 4: Manual check** (stack running, `npm run dev` in frontend): register → header shows name; reload → still logged in; wrong password → "Invalid email or password"; stop backend, reload → no crash, token still in localStorage; logout → token removed.
- [ ] **Step 5: Commit** `fix(auth-ui): reactive token, keep session on network errors, modal reset`.

### Task 5: University list backend (DAO + route)

**Files:**
- Modify: `unifind-backend/services/university-service/src/dao/universityDao.js` (`list`, `isValidSort`)
- Modify: `unifind-backend/services/university-service/src/routes.js` (`/list`)
- Test: extend `unifind-backend/test/smoke.test.js`

**Interfaces:**
- Consumes: seeded data from Task 2 (`degree_level = 'PhD'`).
- Produces: `GET /api/university/list` → `{ items, total, page, pageSize }`, default `pageSize` 100; accepts `q, type, category, fieldOfStudy, language, degree, studyMode, maxFee, minRating, entranceExam, city, major, sort, order, page, pageSize`. `field` param removed.

- [ ] **Step 1: Write smoke tests** (timeouts on every fetch):
  - `list default returns all 26` — `GET /api/university/list` → `items.length === 26`, `total === 26`.
  - `q matches faculty and major names` — `q=Faculty of Pharmacy` → items include Charles University; `q=Informatics` → total ≥ 1.
  - `degree PhD/Doctoral alias` — `degree=PhD` and `degree=Doctoral` return same id set, non-empty, and no item named `Pan-European University`.
  - `minRating total matches items` — after the existing review test creates a 5★ review: `minRating=4.5&pageSize=100` → `total === items.length`.
  - `sort directions` — `sort=units_desc` first item `unitCount` ≤ last; `sort=units` first ≥ last; `sort=rating_desc` first `averageRating` ≤ last among non-null.
  - `combined filters` — `language=English&fieldOfStudy=Medicine%20%26%20Health&maxFee=16000&degree=Master` → non-empty, each item is Public or Private; `language=Czech&type=Public&maxFee=0` → total 9 (all public/state with free Czech programs).
- [ ] **Step 2:** Run smoke tests against the running stack — Expected: the new tests FAIL.
- [ ] **Step 3: Implement:**
  - Route: `parsePaging(req.query, { defaultSize: 100 })`; drop `field` alias; pass `fieldOfStudy` and `category` separately.
  - DAO: `q` → `(u.name ILIKE $x OR u.abbreviation ILIKE $x OR EXISTS faculty name/abbr ILIKE $x OR EXISTS major name ILIKE $x)`; degree: `lower(m.degree_level) = ANY($x)` where `$x = ['phd','doctoral']` when input is either, else `[lower(input)]`.
  - Replace correlated subqueries with `LEFT JOIN (SELECT university_id, count(*) … GROUP BY …)` for faculty counts, major counts/min fee, best rank, review stats; apply `minRating` in the same `WHERE` before both the `COUNT(*) OVER()` and `LIMIT` (single query using `count(*) OVER() AS __total`, strip it from items).
  - Sort map (explicit, no fallthrough): `name|name_asc` → `name ASC`; `name_desc` → `name DESC`; `units` → `unitCount DESC`; `units_desc` → `unitCount ASC`; `rating` → `averageRating DESC NULLS LAST`; `rating_desc` → `averageRating ASC NULLS LAST`; `ranking` → `bestGlobalRank ASC NULLS LAST`; `fee_asc` → `minTuitionFee ASC NULLS LAST`; tie-break `name ASC`. `order` param ignored except for `name`.
- [ ] **Step 4:** Restart stack, run `npm test` — Expected: all pass (including pre-existing smoke tests).
- [ ] **Step 5: Commit** `fix(university): accurate multi-filter list, search over faculties/majors, sort directions`.

### Task 6: UniversityList frontend

**Files:**
- Modify: `uni/unifind-frontend 3/src/pages/UniversityList.jsx`
- Modify: `uni/unifind-frontend 3/src/api.js` (`getUniversities`)

**Interfaces:**
- Consumes: Task 5 API.
- Produces: `getUniversities(filters, { signal }) → Promise<{ items: University[], total: number, fromMock: boolean }>` (callers: only `UniversityList.jsx`; check `Compare.jsx` with `grep getUniversities` and adapt it to `.items`).

- [ ] **Step 1:** `api.js`: simplify param mapping to an explicit object `{ search:'q', sortBy:'sort', fieldOfStudy:'fieldOfStudy', type:'type', language:'language', degree:'degree', studyMode:'studyMode', maxFee:'maxFee', minRating:'minRating', order:'order' }`; drop `field`/`entranceExam`; pass `signal`; rethrow `AbortError` (no mock fallback on abort); mock fallback returns `{ items, total: items.length, fromMock: true }` and maps `PhD`.
- [ ] **Step 2:** `UniversityList.jsx`:
  - Separate `searchInput` / `maxFeeInput` state; debounce 300 ms / 500 ms into `f`.
  - Fee input: `type="text" inputMode="numeric" pattern="[0-9]*"`, strip non-digits on change, placeholder `"e.g. 5000"`.
  - Fetch effect on `[f]` with `AbortController`; abort previous on change.
  - Remove the early `if (loading) return …`; render filters always; results area shows `"Updating…"` overlay/opacity when loading, full skeleton text only on first load.
  - Header: `{total} universities`; show a small "Offline data" note when `fromMock`.
  - Delete unused `types/fields/languages/degrees/studyModes` memos and any `getReviews`/`averageRating` usage in this file.
  - Empty state card: "No universities match your filters" + `Reset filters` button calling `resetAll` (which also clears `searchInput`, `maxFeeInput`).
  - `DEGREE_OPTIONS` keeps `PhD`; no option list contains duplicate "All"/"Any".
- [ ] **Step 3:** `npm run build` — Expected: success.
- [ ] **Step 4: Manual check** (stack + Vite running): type `charl` quickly — focus stays, one request after pause (Network tab); type `5000` in fee — focus stays; Degree=PhD → non-empty; combine filters → zero results shows empty state → Reset restores 26; Compare page still loads.
- [ ] **Step 5: Commit** `fix(list-ui): keep inputs mounted, debounce, abort stale fetches, real totals`.

### Task 7: Cleanup

**Files:**
- Delete (only after the user approves this exact list in chat): `uni/__MACOSX/`, `2026-12-03-005024-pastedcontent-ida068.txt`, `unifind_database.sql`, `unifind-backend/verify_seed.js`, `unifind-backend/scripts/diagnose.js`, `unifind-backend/setup-career-test.ps1`, `unifind-backend/setup-career-test.sh`, `BUG_FIXES_SUMMARY.md`, `SPRINT_2_COMPLETION.md`, `RUN_GUIDE.md`, `QUICKSTART.md`
- Modify: `.gitignore`, `README.md`, `CLAUDE.md` (mark fixed TODOs, note `PhD` value)

- [ ] **Step 1:** `git grep -n` each filename (without path) across the repo; list every reference. Show the deletion list + references to the user; wait for approval.
- [ ] **Step 2:** Before deleting the four docs, copy any run step not already in `README.md` (env setup, `docker compose up -d`, migrate/seed, dev commands, ports) into a `## Running locally` section.
- [ ] **Step 3:** `git rm -r` the approved paths; remove README/CLAUDE.md references to them.
- [ ] **Step 4:** Root `.gitignore` gains `__MACOSX/`, `.DS_Store`, `*.log`, `dist/`, `.env` (keep existing lines).
- [ ] **Step 5:** `git grep -nE "verify_seed|diagnose\.js|setup-career-test|unifind_database\.sql|QUICKSTART|RUN_GUIDE|SPRINT_2|BUG_FIXES"` — Expected: no hits outside `docs/superpowers/`.
- [ ] **Step 6: Commit** `chore: remove leftovers and stale docs, tighten .gitignore`.

### Task 8: Final verification

- [ ] **Step 1:** `cd unifind-backend && npm run db:migrate && npm run db:seed` — Expected: "Migrations up to date.", seed summary printed, no errors.
- [ ] **Step 2:** `node --test test/enrichment.test.js test/config.test.js test/seed.invariants.test.js` — Expected: all pass.
- [ ] **Step 3:** Start stack in background, bounded health poll, `npm test` — Expected: all pass; stop the stack.
- [ ] **Step 4:** `cd "uni/unifind-frontend 3" && npm run build` — Expected: success.
- [ ] **Step 5:** Report to the user: fixes per area, deleted files, test output summary, anything skipped.
