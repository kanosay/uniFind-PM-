import { useState } from "react";
import { NavLink, Link, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import { useSaved } from "../SavedContext.jsx";
import AuthModal from "./AuthModal.jsx";

export default function Header() {
  const { user, isAuthenticated, isStudent, isAdmin, logout } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState('login');
  const navigate = useNavigate();
  const { count } = useSaved();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <header className="hd">
      <Link className="logo" to="/">Uni<span>Find</span></Link>
      <nav style={{ display: 'flex', gap: 8, alignItems: 'center', flex: 1 }}>
        <NavLink to="/" end>Universities</NavLink>
        <NavLink to="/test">Major Test</NavLink>
        <NavLink to="/compare">Compare</NavLink>
        <NavLink to="/saved" aria-label={count ? `Saved, ${count} universities` : "Saved"}>
          Saved{count > 0 && <span className="badge" aria-hidden="true">{count}</span>}
        </NavLink>
        {/* TODO: Major finder and Blog pages */}
      </nav>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {isAuthenticated ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="mut" style={{ maxWidth: 180, textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
              {user?.displayName} {isAdmin && <span className="tag t1" style={{ fontSize: 10, marginLeft: 6 }}>Admin</span>}
            </span>
            <button className="btn btn2" type="button" onClick={handleLogout}>Logout</button>
          </div>
        ) : (
          <>
            <button className="btn btn2" type="button" onClick={() => { setAuthMode('login'); setShowAuthModal(true); }}>
              Log In
            </button>
            <button className="btn" type="button" onClick={() => { setAuthMode('register'); setShowAuthModal(true); }}>
              Sign Up
            </button>
          </>
        )}
        <AuthModal
          isOpen={showAuthModal}
          onClose={() => setShowAuthModal(false)}
          initialMode={authMode}
        />
      </div>
    </header>
  );
}
