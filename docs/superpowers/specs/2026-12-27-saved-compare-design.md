# Saved tab, Add to compare, faculty heading: Short Design

**Date:** 2026-12-27 · **Size:** small change (frontend only; backend favorites API already exists)

## Intent
Let logged-in students find their saved universities from the header, make "Add to compare" on the detail page actually work, and fix the "undefined (3)" heading under Departments and programmes.

## Decisions
- **Saved is for logged-in users only (user picked A).** It uses the existing `/api/university/favorites` endpoints. Visitors who aren't logged in see the tab, but it opens a "Log in to see your saved universities" prompt with a Log in button.
- **Approaches considered:** (A) backend-only, logged-in users; (B) also save in the visitor's browser and merge on login. B was rejected because it adds a second store plus merge logic.

## Design
1. **Saved state:** a new `SavedContext` holds the set of saved ids, loaded from `GET /favorites` after login and cleared on logout. It provides `isSaved(id)`, `toggle(id)` (add/remove) and `count`. The detail page's ☆ Save button and the Saved page both use it, so the header badge updates immediately.
2. **Header:** add a `Saved` link with a count badge when count > 0. It sits between Compare and the auth buttons.
3. **`/saved` page:** a grid of saved universities using the full university data (`GET /favorites` returns details). Each card has Details →, Remove, and Add to compare / ✓ In compare. There's an empty state ("No saved universities yet. Browse universities and tap ☆ Save") and the login prompt for visitors who aren't logged in.
4. **Compare state:** `CompareContext` keeps its 3 slots but saves them to `localStorage` (`unifind_compare`). It gains `has(id)`, `remove(id)` and `isFull`, and `add(id)` returns `'added' | 'exists' | 'full'`.
5. **Add to compare button (detail page and Saved cards):** shows "Add to compare" when the university isn't in compare. After adding, it shows "✓ In compare" (active style) with a "Go to Compare →" link, and clicking it again removes the university. When compare is full, the button shows a message: "Compare holds 3 universities. Remove one on the Compare page first." Navigation uses the router, never `window.location`.
6. **Faculty heading:** group by `unitType` (the API's camelCase field). Missing values fall back to "Faculties & schools". Headings are pluralised, e.g. "Faculties (17)", "Studios (20)".

## Not in scope
Saving for visitors who aren't logged in, backend changes, and changing the compare limit (it stays at 3).

## Verification
Frontend build, and an API smoke test of the favorites flow (add → list → remove) on the test backend. There is no frontend test framework, so the UI behaviour is checked against the running app where possible.
