import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getUniversities } from "./api.js";
import { addToSlots, parseSlots, pruneSlots, removeFromSlots } from "./lib/compareSlots.js";

const CompareContext = createContext(null);
export const useCompare = () => useContext(CompareContext);
const KEY = "unifind_compare";

// Three slots ("" = empty), persisted so a reload or new tab keeps the selection.
export function CompareProvider({ children }) {
  const [slots, setSlots] = useState(() => {
    try { return parseSlots(localStorage.getItem(KEY)); } catch { return parseSlots(null); }
  });
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(slots)); } catch { /* storage unavailable: keep in memory */ }
  }, [slots]);

  // Saved ids can outlive their university (e.g. after a reseed); free those slots once the real list is known.
  useEffect(() => {
    if (!slots.some(Boolean)) return;
    const ctrl = new AbortController();
    getUniversities({}, { signal: ctrl.signal })
      .then((r) => { if (!r.fromMock) setSlots((s) => pruneSlots(s, r.items.map((u) => u.id))); })
      .catch(() => {});
    return () => ctrl.abort();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const setSlot = useCallback((i, id) => setSlots((s) => s.map((v, k) => (k === i ? String(id) : v))), []);
  /** @returns {'added'|'exists'|'full'} */
  const add = (id) => {
    const r = addToSlots(slots, id);
    if (r.result === "added") setSlots(r.slots);
    return r.result;
  };
  const remove = (id) => setSlots((s) => removeFromSlots(s, id));
  const has = (id) => slots.includes(String(id));
  const isFull = !slots.includes("");

  return <CompareContext.Provider value={{ slots, setSlot, add, remove, has, isFull }}>{children}</CompareContext.Provider>;
}
