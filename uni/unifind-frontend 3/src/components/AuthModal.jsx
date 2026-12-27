import { useState, useEffect, useRef } from "react";
import { useAuth } from "../AuthContext.jsx";

export default function AuthModal({ isOpen, onClose, initialMode = 'login' }) {
  const { login, register, loginWithGoogle } = useAuth();
  const [mode, setMode] = useState(initialMode);
  const [form, setForm] = useState({ email: '', password: '', displayName: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const googleButtonRef = useRef(null);
  const isGoogleInitialized = useRef(false);

  // Fresh form every time the modal opens; the Google button is re-rendered into the new DOM node.
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setForm({ email: '', password: '', displayName: '' });
      setError('');
    } else {
      isGoogleInitialized.current = false;
    }
  }, [isOpen, initialMode]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await login(form.email.trim(), form.password);
      } else {
        await register(form.email.trim(), form.password, form.displayName.trim());
      }
      onClose();
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  // Initialize Google Identity Services button
  useEffect(() => {
    if (!isOpen) return;

    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId || !window.google?.accounts?.id) {
      console.warn('Google Identity Services not available');
      return;
    }

    // Initialize Google One Tap / Sign In button
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        // response.credential is the ID token
        try {
          setError('');
          setLoading(true);
          await loginWithGoogle(response.credential);
          onClose();
        } catch (err) {
          setError(err.message || String(err));
        } finally {
          setLoading(false);
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true,
    });

    // Render the button if we have a ref
    if (googleButtonRef.current && !isGoogleInitialized.current) {
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: 'outline',
        size: 'large',
        type: 'standard',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'left',
        width: '100%',
      });
      isGoogleInitialized.current = true;
    }

    // Also support One Tap (optional)
    // window.google.accounts.id.prompt();

    return () => {
      // Cleanup: we don't really need to unrender, but good practice
    };
  }, [isOpen, loginWithGoogle, onClose]);

  // Fallback handler for when Google button isn't ready
  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      // If Google Identity Services loaded, the button callback handles it
      // This fallback is for edge cases
      if (window.google?.accounts?.id) {
        // Trigger the One Tap prompt as fallback
        window.google.accounts.id.prompt((notification) => {
          if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
            console.log('Google One Tap not displayed:', notification.getNotDisplayedReason());
          }
        });
        return; // The callback will handle the actual login
      }

      // Dev mode fallback with mock
      if (import.meta.env.DEV) {
        const mockCredential = btoa(JSON.stringify({
          alg: 'RS256', typ: 'JWT'
        })) + '.' + btoa(JSON.stringify({
          sub: '123456789',
          email: 'test@student.local',
          name: 'Test Student',
          given_name: 'Test',
        })) + '.signature';

        await loginWithGoogle(mockCredential);
        onClose();
      } else {
        setError('Google login not available. Please check your configuration.');
      }
    } catch (err) {
      setError(err.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420, width: '90%' }}>
        <button className="modal-close" onClick={onClose} aria-label="Close">×</button>

        <div className="auth-tabs">
          <button
            className={mode === 'login' ? 'active' : ''}
            onClick={() => { setMode('login'); setError(''); setForm({ email: '', password: '', displayName: '' }); }}
          >
            Log In
          </button>
          <button
            className={mode === 'register' ? 'active' : ''}
            onClick={() => { setMode('register'); setError(''); setForm({ email: '', password: '', displayName: '' }); }}
          >
            Sign Up
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: 20 }}>
          {error && <div className="alert" style={{ marginBottom: 16 }}>{error}</div>}

          {mode === 'register' && (
            <div style={{ marginBottom: 14 }}>
              <label className="lbl" htmlFor="displayName">Display Name</label>
              <input
                className="inp"
                id="displayName"
                type="text"
                value={form.displayName}
                onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                required
                maxLength={80}
                placeholder="Your name"
              />
            </div>
          )}

          <div style={{ marginBottom: 14 }}>
            <label className="lbl" htmlFor="email">Email</label>
            <input
              className="inp"
              id="email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              maxLength={254}
              placeholder="you@university.edu"
              autoComplete="email"
            />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label className="lbl" htmlFor="password">Password</label>
            <input
              className="inp"
              id="password"
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              minLength={8}
              maxLength={128}
              placeholder="At least 8 characters"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            {mode === 'register' && (
              <p className="mut" style={{ fontSize: 12, marginTop: 4 }}>
                Must be at least 8 characters
              </p>
            )}
          </div>

          <button className="btn full" type="submit" disabled={loading} style={{ marginTop: 8 }}>
            {loading ? 'Please wait...' : (mode === 'login' ? 'Log In' : 'Create Account')}
          </button>
        </form>

        <div className="divider" style={{ margin: '20px 0', textAlign: 'center', position: 'relative' }}>
          <span style={{ background: 'var(--bg, #fff)', padding: '0 12px', color: '#666' }}>or continue with</span>
        </div>

        <div ref={googleButtonRef} style={{ width: '100%' }}></div>

        <p className="mut" style={{ textAlign: 'center', marginTop: 16, fontSize: 14 }}>
          {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login');
              setError('');
              setForm({ email: '', password: '', displayName: '' });
            }}
          >
            {mode === 'login' ? 'Sign Up' : 'Log In'}
          </button>
        </p>
      </div>
    </div>
  );
}