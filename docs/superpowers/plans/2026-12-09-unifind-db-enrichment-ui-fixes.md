# UniFind Database Enrichment & UI Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enrich the database with realistic filter attributes (field_of_study, language, study_mode, tuition_fee_eur, accurate PhD accreditation) and fix frontend filter UI bugs (remove quick filter chips, clean dropdowns, fix tuition fee input with debounce).

**Architecture:** The seed.js file already has an enrichment function that runs after base SQL seeds. We'll refine it to be more accurate and idempotent. The UniversityList.jsx component has static dropdown options and quick filter chips that need removal/cleanup. A CSS rule already exists for removing spinner arrows but needs to be applied to the tuition fee input.

**Tech Stack:** Node.js/PostgreSQL (backend), React/Vite (frontend), CSS

**Spec:** Based on the pasted_content instructions and existing CLAUDE.md context

## Global Constraints

- Do NOT edit `majors_seed.sql` directly — use seed.js enrichment loop
- Enrichment loop must be under 80 lines and idempotent
- PhD programs ONLY for 11 accredited Prague universities: Charles University, CTU (ČVUT), VŠE, CZU (ČZU), UCT Prague (VŠCHT), AMU, AVU, UMPRUM, Police Academy (PA ČR), CEVRO University, Metropolitan University Prague (MUP)
- Language must be strictly 'Czech' or 'English' (no 'Czech / English')
- Study Mode must include 'Full-time', 'Part-time / Combined', 'Online'
- Tuition fees: 0 for Czech programs at public universities; 2500–14500 for English and private programs
- Frontend must build cleanly with `npm run build`
- Quick filter chips must be completely removed
- Entrance Exam filter must be removed completely
- Tuition fee input: no spinner arrows, empty by default, placeholder "e.g. 5000", 500ms debounce

## Review Focus

1. **PhD programs appearing for non-accredited universities** — verify only the 11 specified universities have Doctoral degree programs
2. **Language values containing 'Czech / English'** — verify all majors have strictly 'Czech' or 'English'
3. **Tuition fee input triggering API reload on each keystroke** — verify 500ms debounce prevents this
4. **Quick filter chips still visible** — verify complete removal from UI
5. **Entrance Exam filter still present in dropdowns** — verify complete removal

---

### Task 1: Refine Database Enrichment in seed.js

**Files:**
- Modify: `unifind-backend/db/seed.js:58-234` (enrichMajors function)

**Interfaces:**
- Consumes: `pool`, `withTransaction` from `@unifind/shared/db`, existing university/faculty data
- Produces: Enriched majors with field_of_study, language, study_mode, tuition_fee_eur, entrance_exam, tags, degree_level

- [ ] **Step 1: Review current enrichMajors function** and identify what needs to change
  - Current function already has most logic but needs refinement for accuracy
  - Check PHD_UNIVERSITIES set includes all 11 required universities
  - Verify field_of_study mapping covers all 9 required categories
  - Ensure language is strictly Czech/English (no 'Czech / English')
  - Verify study_mode includes all 3 required values
  - Check tuition fee ranges match spec

- [ ] **Step 2: Update PHD_UNIVERSITIES set** with exact 11 university names from spec
  - Current set has 11 names but need to verify exact matching with database names
  - Charles University
  - Czech Technical University in Prague
  - Prague University of Economics and Business
  - Czech University of Life Sciences Prague
  - University of Chemistry and Technology, Prague
  - Academy of Performing Arts in Prague
  - Academy of Fine Arts in Prague
  - Academy of Arts, Architecture and Design in Prague
  - Police Academy of the Czech Republic in Prague
  - CEVRO University
  - Metropolitan University Prague

- [ ] **Step 3: Refine enrichMajors logic** for accurate attribute assignment
  - Language: strictly 'Czech' or 'English' (no mixed)
  - Study mode: 'Full-time', 'Part-time / Combined', 'Online' with appropriate distribution
  - Tuition fees: 0 for Czech public, 2500-14500 for English/private
  - Degree levels: Only PhD universities get 'Doctoral'; others only 'Bachelor'/'Master'
  - field_of_study: Use the 9 specified categories

- [ ] **Step 4: Ensure enrichment is idempotent** (uses ON CONFLICT DO NOTHING or similar)

- [ ] **Step 5: Test seed script** with `cd unifind-backend && npm run db:migrate && npm run db:seed`
  - Verify output shows: universities count, majors count, PhD programs count, English programs count

---

### Task 2: Remove Quick Filter Chips from UniversityList.jsx

**Files:**
- Modify: `uni/unifind-frontend 3/src/pages/UniversityList.jsx`

**Interfaces:**
- Consumes: React state/hooks, filter state object
- Produces: Updated UI without quick filter chips

- [ ] **Step 1: Remove QUICK_FILTERS constant** (lines 51-56)

- [ ] **Step 2: Remove quick filters rendering** (lines 237-268)

- [ ] **Step 3: Remove activeQuickFilters logic** (lines 109-116) since it references quick filters

- [ ] **Step 4: Update totalActiveFilters calculation** (lines 119-132) to not count quick filters

- [ ] **Step 5: Remove 'My Saved' button** (lines 257-267) as it's tied to quick filter section

---

### Task 3: Clean Dropdown Options in UniversityList.jsx

**Files:**
- Modify: `uni/unifind-frontend 3/src/pages/UniversityList.jsx`

**Interfaces:**
- Consumes: Static dropdown option arrays
- Produces: Cleaned dropdown options

- [ ] **Step 1: Update LANGUAGE_OPTIONS** (lines 30-35) — remove 'Czech / English' option, keep only All, Czech, English

- [ ] **Step 2: Remove entranceExam from filter state** (line 71) and all references

- [ ] **Step 3: Remove ENTRANCE_EXAM filter dropdown** from advanced filters (lines 314-321)

- [ ] **Step 4: Verify STUDY_MODE_OPTIONS** (lines 44-49) has correct values: Any, Full-time, Part-time / Combined, Online

- [ ] **Step 5: Remove entranceExam from totalActiveFilters calculation** (line 130)

- [ ] **Step 6: Remove entranceExam from resetAll function** (line 144)

---

### Task 4: Fix Tuition Fee Input with Debounce

**Files:**
- Modify: `uni/unifind-frontend 3/src/pages/UniversityList.jsx`
- Modify: `uni/unifind-frontend 3/src/styles.css` (verify CSS for spinner removal)

**Interfaces:**
- Consumes: Local state for debounced value, filter state
- Produces: Debounced maxFee filter value

- [ ] **Step 1: Add local state for debounced tuition fee input** (new state variable for input value)

- [ ] **Step 2: Add useEffect with 500ms debounce** to update f.maxFee from local input state

- [ ] **Step 3: Update tuition fee input** (lines 276-294) to use local state, type="text" with inputMode="numeric", placeholder "e.g. 5000"

- [ ] **Step 4: Remove 'Free only (0 €)' checkbox** or keep it but ensure it works with debounced value

- [ ] **Step 5: Verify CSS in styles.css** already removes spinner arrows for type="number" — but we're changing to type="text" so verify no spinner appears

---

### Task 5: Execute Migrations, Seed, and Verify

**Files:**
- Run commands in `unifind-backend` and `uni/unifind-frontend 3`

**Interfaces:**
- Consumes: Package.json scripts
- Produces: Seeded database, built frontend

- [ ] **Step 1: Run database migration** — `cd unifind-backend && npm run db:migrate`

- [ ] **Step 2: Run database seed** — `cd unifind-backend && npm run db:seed`
  - Capture output showing: universities, majors, PhD programs, English programs counts

- [ ] **Step 3: Build frontend** — `cd "uni/unifind-frontend 3" && npm run build`
  - Verify clean build with no errors

- [ ] **Step 4: Verify seeded data** by checking console output matches expectations