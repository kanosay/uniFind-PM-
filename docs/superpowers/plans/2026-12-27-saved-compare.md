# Saved Tab, Add to Compare, Faculty Heading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Saved page and header link for logged-in users, a working stateful "Add to compare", and correct faculty group headings.

**Architecture:** Pure logic (compare slots, unit grouping) lives in small plain-JS modules, unit-tested with `node --test` (no Vite needed). React contexts wrap them: `CompareContext` (localStorage-backed) and a new `SavedContext` (backend favorites). Pages and the header consume the contexts.

**Tech Stack:** React 18, react-router 6, Vite 5, `node:test`; backend favorites API (unchanged).

**Spec:** `docs/superpowers/specs/2026-12-27-saved-compare-design.md`

## Global Constraints

- Frontend only; no backend or migration changes.
- Compare limit stays 3; storage key `unifind_compare`.
- Never navigate with `window.location`; use react-router.
- Exact copy: full message `Compare holds 3 universities. Remove one on the Compare page first.`; empty Saved state `No saved universities yet. Browse universities and tap ☆ Save.`; logged-out prompt `Log in to see your saved universities.`; heading fallback `Faculties & schools`.
- Branch `fix/audit-auth-seed-filters`; commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Corrupt or stale `unifind_compare` in localStorage (bad JSON, unknown ids, wrong length) — app loads with empty/sanitised slots, never crashes.
2. Logout while on /saved — badge and list clear immediately; no request with a stale token.
3. Saving from the detail page then opening /saved — the new item is there without reload.
4. Compare full (3) and user clicks Add on a 4th — message shown, nothing replaced.
5. Removing a university on /saved that is also in compare — compare unaffected.

---

### Task 1: Pure helpers + tests

**Files:**
- Create: `uni/unifind-frontend 3/src/lib/compareSlots.js`, `uni/unifind-frontend 3/src/lib/unitGroups.js`
- Test: `uni/unifind-frontend 3/src/lib/helpers.test.js`
- Modify: `uni/unifind-frontend 3/package.json` (script `"test": "node --test src/lib/"`)

**Interfaces (produces):**
- `MAX_COMPARE = 3`
- `parseSlots(raw: string|null): string[]` — always length 3, strings, `""` for empty, de-duplicated; bad JSON → `["","",""]`.
- `addToSlots(slots, id): { slots: string[], result: 'added'|'exists'|'full' }`
- `removeFromSlots(slots, id): string[]` — clears that slot.
- `groupUnits(faculties: {unitType?:string}[]): Array<[label: string, items[]]>` — label = plural of unitType (`Faculty`→`Faculties`, `Studio`→`Studios`, `Department`→`Departments`, `School`→`Schools`, `Institute`→`Institutes`, other → value + `s` unless already ending in `s`), missing/blank → `Faculties & schools`; preserves input order of first appearance.

- [ ] Step 1: Write tests: parseSlots(null) / ('garbage') / ('["1","1"]') → `["1","",""]`; add to empty → added; add existing → exists; add when full → full and slots unchanged; remove; groupUnits on `[{unitType:'Faculty'},{unitType:'Studio'},{}]` → labels `['Faculties','Studios','Faculties & schools']`.
- [ ] Step 2: `npm test` → FAIL (modules missing).
- [ ] Step 3: Implement both modules.
- [ ] Step 4: `npm test` → PASS.
- [ ] Step 5: Commit `feat(ui): compare-slot and unit-group helpers`.

### Task 2: CompareContext + detail page button + heading fix

**Files:** Modify `src/CompareContext.jsx`, `src/pages/UniversityDetail.jsx`, `src/styles.css`; Create `src/components/CompareButton.jsx`.

**Interfaces:**
- Consumes Task 1.
- `useCompare()` → `{ slots, setSlot, add(id) → result, remove(id), has(id) → bool, isFull }` (setSlot kept for Compare page).
- `<CompareButton uniId />` — renders Add / ✓ In compare (toggle remove) + `Go to Compare →` Link when in compare; full message on 'full'.

- [ ] Step 1: CompareContext: init from `parseSlots(localStorage.getItem('unifind_compare'))`, persist on change.
- [ ] Step 2: CompareButton; `.btn.active` style (green like `.saved`).
- [ ] Step 3: UniversityDetail: replace the Link/window.location block with `<CompareButton uniId={uni.id} />`; `groups` uses `groupUnits(uni?.faculties ?? [])`; heading renders `{label} ({items.length})`.
- [ ] Step 4: `npm test && npm run build` → PASS / built.
- [ ] Step 5: Commit `fix(ui): working Add to compare with state, persisted compare, faculty headings`.

### Task 3: SavedContext, header link, /saved page

**Files:** Create `src/SavedContext.jsx`, `src/pages/Saved.jsx`; Modify `src/main.jsx` or `src/App.jsx` (provider inside AuthProvider), `src/components/Header.jsx`, `src/pages/UniversityDetail.jsx` (use context), `src/api.js` (getFavorites pageSize=50); Test: extend `unifind-backend/test/smoke.test.js`.

**Interfaces:**
- `useSaved()` → `{ items: University[], ids: Set<number>, count, loading, isSaved(id), toggle(id) → Promise<boolean saved>, refresh() }`. Loads when `user` becomes non-null; clears when null.
- Route `/saved` → `<Saved />`.

- [ ] Step 1: Smoke test `favorites flow: add, list, check, remove` (register user, POST favorites id 1 → 201, GET favorites → item id 1 with name, DELETE → 204, GET → empty). Run against test stack → should PASS already (backend exists) — it pins the contract the context relies on.
- [ ] Step 2: SavedContext + provider wiring.
- [ ] Step 3: Header `Saved` NavLink with badge (`count > 0`).
- [ ] Step 4: Saved page: logged-out prompt + Log in button opening the auth modal (lift modal open via a small `openAuth` from Header? → use a `?login=1`-free approach: render `AuthModal` locally on the page); empty state; grid of cards with Details →, Remove, `<CompareButton/>`.
- [ ] Step 5: UniversityDetail ☆ Save uses `useSaved()` (drop local isFavorite/checkFavorite).
- [ ] Step 6: `npm test && npm run build`; smoke suite on test stack → all pass.
- [ ] Step 7: Commit `feat(ui): Saved tab with live count and saved universities page`.
