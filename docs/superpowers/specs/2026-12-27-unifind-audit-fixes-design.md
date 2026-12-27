# UniFind Audit Fixes: Design

**Date:** 2026-12-27
**Scope:** Auth fixes, deterministic seed data, filter and search fixes, repo cleanup, verification.

## Intent

Make the existing app work correctly end to end. Login and registration should be reliable, the university directory should show trustworthy and repeatable data, filters and search should return correct results without UI glitches, and the repo should be free of leftovers. This is a fix-and-tidy pass, not new features.

## Goals

1. Login, registration, session restore and logout work through the gateway with no security leaks.
2. `npm run db:seed` produces the same realistic dataset on every run. No `Math.random()`.
3. Every filter combination (search, field of study, degree, language, study mode, max tuition, type, min rating) returns correct results with correct counts. Typing never loses focus.
4. Leftover and duplicate files are removed after the user approves the list.
5. `npm run db:migrate`, `npm run db:seed` and the frontend `npm run build` all pass.

## Non-goals

- Hand-researched per-program data (option B, rejected).
- Production Google OAuth setup, the review API rewiring, error boundaries and compare-page bugs. These are tracked in `CLAUDE.md` / `TASKS.md` and stay out of scope.
- Editing `majors_seed.sql` or rewriting migrations.

## Anti-goals

- Programs that can't exist, such as "Dentistry" at a Faculty of Law, or a PhD at a non-accredited school.
- Seed output that changes between runs.
- Deleting anything not on the approved list, or touching `.env`, `.env.example`, `docker-compose.yml` or `db/migrations/*`.

## Approaches considered (data)

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Rule-based, deterministic enrichment in `seed.js`. Programs come from faculty names, and fees from published ranges. | Compact and repeatable. Programs are plausible, not an official catalogue. |
| B | Hand-researched program lists for the 11 major universities | Most accurate, but needs per-faculty web research and a large data file |

The user picked **A**. For the other three parts there was one sensible way each: they are bug fixes inside existing code.

## Design

### 1. Auth (auth-service + frontend)

Findings: the flow (gateway `/api/auth/*` → auth-service, JWT in `localStorage`, `/auth/me` on load) is wired correctly. The fixes:

- **`routes.js` `/google`:** for existing users the response spreads the `findByEmailWithHash` row, which includes `passwordHash`. Strip it. Fix the `user.google_id` check, which should be `user.googleId`. Reject a Google `sub` that conflicts with a different linked `googleId`.
- **`/login`:** a Google-only account (null hash) gets a clear message ("This account uses Google sign-in").
- **CORS** (`shared/src/config.js`, gateway, `service.js`): `CORS_ORIGIN` accepts a comma-separated list. In development, also allow any `http://localhost:*` / `127.0.0.1:*` origin, so a Vite port change doesn't break login.
- **`AuthContext.jsx`:** keep `token` in state instead of reading `localStorage` once per render. On a network error at startup, keep the token. Only a 401 response clears it. Show a friendly message when the backend is unreachable ("Can't reach the server") instead of a raw fetch error.
- **`AuthModal.jsx`:** trim the email, and reset the form and errors when the modal reopens. On success, close the modal and stay on the current page (the existing behaviour).

### 2. Seed data (`db/seed.js` only)

- Delete the random `updateBaseMajors` / `enrichMajors` logic and replace it with one compact, deterministic enrichment:
  - **Normalize base majors** (from `majors_seed.sql`): language must be `Czech` or `English`, and study mode one of `Full-time`, `Part-time / Combined` or `Online`. `field_of_study` comes from a keyword match on the faculty and program name.
  - **Generate programs from faculty names** using a keyword → program-list table, for example `Medicine` → General Medicine, Dentistry; `Law` → Law; `Information Technology` → Informatics. A program only appears at a faculty whose name matches. Units with no match get nothing.
  - **Degree ladder:** each generated program has a Bachelor entry. It gets a Master entry where it makes sense (long-cycle programs like Medicine and Law are Master only). It gets a **`PhD`** entry only at the 11 accredited universities. The value is stored as `PhD` to match the UI; the backend also accepts `Doctoral`.
  - **Language:** Czech by default. Public universities get an English twin only for fields Prague actually teaches in English: medicine, IT, engineering, economics/business, and selected sciences and arts. AAU and UNYP are English only.
  - **Fees (EUR/year, 2025/26 ranges, fixed values per field and university type, not random):**
    - Czech-taught at a public or state university: €0.
    - English-taught at a public university: medicine/dentistry about €14,000–16,000; engineering/IT about €4,000–6,000; business/economics about €4,000–7,000; other fields about €3,000–5,000.
    - Private, Czech-taught: about €2,000–4,500. Private, English-taught: about €4,500–11,000 (AAU and UNYP at the top of that range).
  - **Study mode** is chosen by rule. Public universities default to Full-time, with Part-time / Combined for selected fields. Private universities get Full-time plus Combined. Online goes only to schools known for distance study (Unicorn, NEWTON, AMBIS, VŠFS).
  - **Universities:** update the descriptions (founding year, size, strengths), campus district and website from a compact table. Use the existing `note` and `website` columns; the district goes into `address` only where that field is empty.
- Seed stays idempotent (TRUNCATE + reinsert, as today). It prints a summary at the end: totals, PhD count by university, language split, and confirmation that no PhD exists outside the 11.

### 3. Filters and search

**Backend (`universityDao.js`, `routes.js`):**
- `q` also matches faculty and major names (reuse the `/search` logic).
- Apply `minRating` inside the counted set so `total` is right.
- Fix sort directions: `units_desc` = fewest, `rating_desc` = lowest.
- Degree accepts `PhD`/`Doctoral` as aliases.
- Drop the `field` → `category` / `fieldOfStudy` double alias that applies one value to two filters.
- Replace the `COUNT` and `MIN` subqueries with one pre-aggregated join.
- Raise the list endpoint's default page size so all universities return; there are 26 today and the default page size of 20 silently hides 6.

**Frontend (`UniversityList.jsx`, `api.js`):**
- Never unmount the filter bar while loading. Show inline "Updating…" or a dimmed list instead of returning early.
- Debounce search by 300 ms and max fee by 500 ms, using a text input with `inputMode="numeric"`.
- Ignore stale responses with a request id or AbortController.
- Show the server's `total` in the header.
- Remove the unused derived dropdown arrays.
- One clear empty state with a "Reset filters" button. Reset also clears the debounced inputs.
- Drop the per-card `getReviews` calls if they're still present; the list already includes `averageRating`.

### 4. Cleanup (shown to the user for approval before deleting)

Proposed for deletion:
- `uni/__MACOSX/`: macOS zip artefacts, all tracked
- `2026-12-03-005024-pastedcontent-ida068.txt`: pasted chat dump, 89 KB
- `unifind_database.sql` (root): stale schema dump, superseded by `db/migrations`
- `unifind-backend/verify_seed.js`, `unifind-backend/scripts/diagnose.js`: one-off debug scripts
- `unifind-backend/setup-career-test.ps1` / `.sh`: replaced by `db:migrate` / `db:seed`
- Stale status docs: `BUG_FIXES_SUMMARY.md`, `SPRINT_2_COMPLETION.md`, `RUN_GUIDE.md`, `QUICKSTART.md`. Their useful run steps move into `README.md`. `TASKS.md` is kept because it is the live backlog.

Kept: `.env*`, `docker-compose.yml`, all migrations, `db/data/*`, the frontend JSON (the offline fallback), `test/smoke.test.js`, `docs/`.

Also:
- Add `__MACOSX/`, `.DS_Store`, `*.log` and `dist/` to the root `.gitignore`.
- Remove the README references to deleted files.

### 5. Verification

Run `npm run db:migrate` and `npm run db:seed`, then SQL checks:
- no PhD outside the 11 universities
- no language other than Czech/English
- no Czech-taught program at a public university with a fee above €0
- identical counts across two seed runs

Then:
- Start the backend and run auth checks with a request timeout (register → login → `/auth/me` → wrong password → duplicate email) and filter checks (each filter alone and combined, page size, sort directions).
- Run `npm test` in the backend and `npm run build` in the frontend.

## Calls made by Claude (please check)

- Degree value stored as `PhD`, not `Doctoral`. The backend accepts both.
- In development, CORS allows any localhost port.
- The default list page size goes up instead of adding pagination UI. There are only 26 universities.
- Exact fee figures are representative values inside the published ranges, not per-program quotes.
- `TASKS.md` is kept, and the other four status docs are folded into the README.

## Left to the builder

The exact keyword → program table, the description wording and the order of the code changes.
