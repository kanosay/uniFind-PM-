// Compare page slots: always MAX_COMPARE strings, "" = empty slot.
export const MAX_COMPARE = 3;
const EMPTY = Array(MAX_COMPARE).fill("");

/** Read slots saved in localStorage; anything malformed becomes empty slots. */
export function parseSlots(raw) {
  let arr;
  try { arr = JSON.parse(raw); } catch { return [...EMPTY]; }
  if (!Array.isArray(arr)) return [...EMPTY];
  const seen = new Set();
  const ids = arr.map((v) => (v == null ? "" : String(v))).filter((v) => v === "" || (!seen.has(v) && seen.add(v)));
  return [...ids, ...EMPTY].slice(0, MAX_COMPARE);
}

export function addToSlots(slots, id) {
  const key = String(id);
  if (slots.includes(key)) return { slots, result: "exists" };
  const i = slots.indexOf("");
  if (i === -1) return { slots, result: "full" };
  return { slots: slots.map((v, k) => (k === i ? key : v)), result: "added" };
}

export function removeFromSlots(slots, id) {
  const key = String(id);
  return slots.map((v) => (v === key ? "" : v));
}

/** Empty any slot whose id is not a known university; returns the same array when nothing changes. */
export function pruneSlots(slots, validIds) {
  const valid = new Set(validIds.map(String));
  const next = slots.map((v) => (v === "" || valid.has(v) ? v : ""));
  return next.some((v, i) => v !== slots[i]) ? next : slots;
}
