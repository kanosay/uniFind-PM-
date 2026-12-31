import { createContext, useCallback, useContext, useEffect, useState } from "react";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";
const TOKEN_KEY = "unifind_token";

// Backend errors look like { error: { code, message } }.
const extractError = (data) => data?.error?.message || (data?.error && String(data.error)) || data?.message || "Request failed";

// fetch that turns a network failure into a readable message.
async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new Error("Can't reach the server. Is the backend running?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(extractError(data));
    err.status = res.status;
    throw err;
  }
  return data;
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authMode, setAuthMode] = useState(null); // 'login' | 'register' | null (dialog closed)

  const persist = useCallback((nextToken, nextUser) => {
    if (nextToken) localStorage.setItem(TOKEN_KEY, nextToken);
    else localStorage.removeItem(TOKEN_KEY);
    setToken(nextToken);
    setUser(nextUser);
  }, []);

  // Restore the session. Only an explicit 401/403 clears the token; a network error keeps it.
  useEffect(() => {
    const saved = localStorage.getItem(TOKEN_KEY);
    if (!saved) { setLoading(false); return; }
    request("/auth/me", { headers: { Authorization: `Bearer ${saved}` } })
      .then((data) => setUser(data.user))
      .catch((err) => {
        if (err.status === 401 || err.status === 403) persist(null, null);
        else console.warn("Auth restore skipped:", err.message);
      })
      .finally(() => setLoading(false));
  }, [persist]);

  const authPost = useCallback(async (path, body) => {
    const data = await request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    persist(data.token, data.user);
    return data.user;
  }, [persist]);

  const login = useCallback((email, password) => authPost("/auth/login", { email, password }), [authPost]);
  const register = useCallback((email, password, displayName) => authPost("/auth/register", { email, password, displayName }), [authPost]);
  const loginWithGoogle = useCallback((credential) => authPost("/auth/google", { credential }), [authPost]);
  const logout = useCallback(() => persist(null, null), [persist]);

  const openAuth = useCallback((mode = "login") => setAuthMode(mode), []);
  const closeAuth = useCallback(() => setAuthMode(null), []);

  const value = {
    authMode,
    openAuth,
    closeAuth,
    user,
    token,
    loading,
    login,
    register,
    loginWithGoogle,
    logout,
    isAuthenticated: !!user,
    isStudent: user?.role === "student" || user?.role === "admin",
    isAdmin: user?.role === "admin",
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
