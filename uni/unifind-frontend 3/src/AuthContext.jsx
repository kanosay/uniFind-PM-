import { createContext, useContext, useState, useEffect } from "react";

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000/api";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Check for existing token on mount
  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('unifind_token');
      if (token) {
        try {
          const res = await fetch(`${API_BASE}/auth/me`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.ok) {
            const data = await res.json();
            setUser(data.user);
          } else {
            localStorage.removeItem('unifind_token');
          }
        } catch (err) {
          console.warn('Auth init failed:', err);
          localStorage.removeItem('unifind_token');
        }
      }
      setLoading(false);
    };
    initAuth();
  }, []);

  const extractError = (data) => {
    // Backend returns { error: { code, message, details? } }
    if (data?.error?.message) return data.error.message;
    if (data?.error) return String(data.error);
    if (data?.message) return data.message;
    return 'Request failed';
  };

  const login = async (email, password) => {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(extractError(data));
    localStorage.setItem('unifind_token', data.token);
    setUser(data.user);
    return data.user;
  };

  const register = async (email, password, displayName) => {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, displayName })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(extractError(data));
    localStorage.setItem('unifind_token', data.token);
    setUser(data.user);
    return data.user;
  };

  const loginWithGoogle = async (credential) => {
    const res = await fetch(`${API_BASE}/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(extractError(data));
    localStorage.setItem('unifind_token', data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('unifind_token');
    setUser(null);
  };

  const isAuthenticated = !!user;
  const isStudent = user?.role === 'student' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      login,
      register,
      loginWithGoogle,
      logout,
      isAuthenticated,
      isStudent,
      isAdmin,
      token: localStorage.getItem('unifind_token')
    }}>
      {children}
    </AuthContext.Provider>
  );
}