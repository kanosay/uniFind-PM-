import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../AuthContext.jsx";
import { useSaved } from "../SavedContext.jsx";
import AuthModal from "../components/AuthModal.jsx";
import CompareButton from "../components/CompareButton.jsx";

export default function Saved() {
  const { isAuthenticated } = useAuth();
  const { items, loading, error, toggle, refresh } = useSaved();
  const [showLogin, setShowLogin] = useState(false);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState("");

  const remove = async (u) => {
    setBusy(u.id);
    setMsg("");
    try { await toggle(u.id); setMsg(`Removed ${u.name}.`); }
    catch { setMsg("Couldn't remove it. Try again."); }
    finally { setBusy(null); }
  };

  return (
    <>
      <section className="hero">
        <h1>Saved universities</h1>
        <p className="mut lead">Your shortlist. Open one, compare up to three, or remove it.</p>
      </section>
      <main className="wrap">
        {!isAuthenticated ? (
          <section className="card center" style={{ textAlign: "center", padding: 32 }}>
            <p>Log in to see your saved universities.</p>
            <button className="btn" type="button" onClick={() => setShowLogin(true)}>Log in</button>
            <AuthModal isOpen={showLogin} onClose={() => setShowLogin(false)} initialMode="login" />
          </section>
        ) : error ? (
          <section className="card" role="alert">
            <p>{error}</p>
            <button className="btn btn2" type="button" onClick={refresh}>Try again</button>
          </section>
        ) : loading && items.length === 0 ? (
          <p className="mut">Loading…</p>
        ) : items.length === 0 ? (
          <section className="card" style={{ textAlign: "center", padding: 32 }}>
            <p>No saved universities yet. Browse universities and tap ☆ Save.</p>
            <Link className="btn" to="/">Browse universities</Link>
          </section>
        ) : (
          <>
            {msg && <p className="mut" role="status">{msg}</p>}
            <div className="grid3">
              {items.map((u) => (
                <section className="card accent" key={u.id}>
                  <h2 style={{ fontSize: 18, margin: "0 0 4px" }}>
                    <Link to={`/universities/${u.id}`}>{u.name}</Link>
                  </h2>
                  <p className="mut" style={{ margin: "0 0 10px" }}>
                    {[u.abbreviation, u.type, u.category].filter(Boolean).join(" · ")}
                  </p>
                  <p className="mut" style={{ margin: "0 0 12px", fontSize: 14 }}>
                    {u.unitCount ?? 0} units · {u.majorCount ?? 0} programmes
                    {u.averageRating != null && <> · <span className="star">★ {Number(u.averageRating).toFixed(1)}</span></>}
                  </p>
                  <div style={{ display: "grid", gap: 8 }}>
                    <Link className="btn btn2 full center" to={`/universities/${u.id}`}>Details →</Link>
                    <CompareButton uniId={u.id} />
                    <button className="btn btn2 full center" type="button" disabled={busy === u.id} onClick={() => remove(u)}>
                      {busy === u.id ? "Removing…" : "Remove from saved"}
                    </button>
                  </div>
                </section>
              ))}
            </div>
          </>
        )}
      </main>
    </>
  );
}
