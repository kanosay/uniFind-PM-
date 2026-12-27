import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { addFavorite, getFavorites, removeFavorite } from "./api.js";
import { useAuth } from "./AuthContext.jsx";

const SavedContext = createContext(null);
export const useSaved = () => useContext(SavedContext);

// The logged-in user's saved universities (backend favorites). Cleared on logout.
export function SavedProvider({ children }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const gen = useRef(0); // bumps on every load/logout so late responses from an old session are ignored

  const refresh = useCallback(async () => {
    const mine = ++gen.current;
    setLoading(true);
    setError("");
    try {
      const data = await getFavorites();
      if (mine === gen.current) setItems(data.items ?? []);
    } catch {
      if (mine === gen.current) setError("Couldn't load your saved universities.");
    } finally {
      if (mine === gen.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) refresh();
    else { gen.current++; setItems([]); setLoading(false); setError(""); }
  }, [user?.id, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const ids = useMemo(() => new Set(items.map((u) => Number(u.id))), [items]);
  const isSaved = useCallback((id) => ids.has(Number(id)), [ids]);

  /** Save or unsave; resolves to the new saved state. Throws on failure. */
  const toggle = useCallback(async (id) => {
    if (ids.has(Number(id))) {
      await removeFavorite(id);
      setItems((list) => list.filter((u) => Number(u.id) !== Number(id)));
      return false;
    }
    await addFavorite(id);
    await refresh(); // the list needs full university details
    return true;
  }, [ids, refresh]);

  const value = { items, ids, count: items.length, loading, error, isSaved, toggle, refresh };
  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}
