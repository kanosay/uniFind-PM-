import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { addToSlots, parseSlots, removeFromSlots } from "./lib/compareSlots.js";

const CompareContext = createContext(null);
export const useCompare = () => useContext(CompareContext);
const KEY = "unifind_compare";

// Three slots ("" = empty), persisted so a reload or new tab keeps the selection.
export function CompareProvider({ children }) {
  const [slots, setSlots] = useState(() => parseSlots(localStorage.getItem(KEY)));
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(slots)); }, [slots]);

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
