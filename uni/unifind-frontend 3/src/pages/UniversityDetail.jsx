import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getUniversity, getReviews, postReview, averageRating } from "../api.js";
import CompareButton from "../components/CompareButton.jsx";
import { groupUnits } from "../lib/unitGroups.js";
import { useAuth } from "../AuthContext.jsx";
import { useSaved } from "../SavedContext.jsx";
import SlowHint from "../components/SlowHint.jsx";

export default function UniversityDetail() {
  const { id } = useParams();
  const { user, loading: authLoading, isAuthenticated, openAuth, logout } = useAuth();
  const [uni, setUni] = useState(undefined); // undefined = loading, null = not found
  const [loadError, setLoadError] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [reviewsError, setReviewsError] = useState(false);
  const [form, setForm] = useState({ rating: 5, text: "" });
  const [msg, setMsg] = useState("");
  const [saveMsg, setSaveMsg] = useState("");
  const [expired, setExpired] = useState(false);
  const [posting, setPosting] = useState(false);
  const { isSaved, toggle } = useSaved();
  const isFavorite = uni ? isSaved(uni.id) : false;
  const [favLoading, setFavLoading] = useState(false);
  const gen = useRef(0); // late responses for a previously opened university are ignored

  const load = useCallback(async () => {
    const mine = ++gen.current;
    setLoadError(false);
    let u;
    try { u = await getUniversity(id); }
    catch { if (mine === gen.current) setLoadError(true); return; }
    if (mine !== gen.current) return;
    setUni(u);
    if (!u) return;
    try {
      const items = await getReviews(u.id);
      if (mine === gen.current) { setReviews(items); setReviewsError(false); }
    } catch {
      if (mine === gen.current) setReviewsError(true);
    }
  }, [id]);

  useEffect(() => {
    setUni(undefined);
    setReviews([]);
    setReviewsError(false);
    load();
  }, [load]);

  // A draft or status message never carries over to another university or account.
  useEffect(() => {
    setForm({ rating: 5, text: "" });
    setMsg("");
    setSaveMsg("");
    if (user) setExpired(false);
  }, [id, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The server rejected the token: end the session and ask to log in again.
  const sessionExpired = () => {
    logout();
    setExpired(true);
    openAuth("login");
  };

  // Group faculties/units by their type (Faculty, Department, Studio...)
  const groups = useMemo(() => groupUnits(uni?.faculties ?? []), [uni]);

  // Group majors by faculty for display with new attributes
  const majorsByFaculty = useMemo(() => {
    const g = {};
    (uni?.majors ?? []).forEach(m => {
      const facultyName = m.facultyId ?
        (uni.faculties?.find(f => f.id === m.facultyId)?.name ?? 'General') : 'General';
      (g[facultyName] ??= []).push(m);
    });
    return Object.entries(g);
  }, [uni]);

  if (loadError) {
    return (
      <main className="wrap">
        <div className="card accent empty" role="alert">
          <h2>Couldn't load this university</h2>
          <p className="mut">The server is unavailable. Please try again.</p>
          <button className="btn" type="button" onClick={load}>Try again</button>
        </div>
      </main>
    );
  }
  if (uni === undefined) return <main className="wrap"><p>Loading…</p><SlowHint /></main>;
  if (uni === null) return <main className="wrap"><h1>University not found</h1><Link to="/">Back to list</Link></main>;

  const avg = uni.averageRating ?? averageRating(reviews);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.text.trim()) { setMsg("Write a short review first."); return; }
    setMsg("");
    setPosting(true);
    try {
      await postReview(uni.id, { rating: Number(form.rating), text: form.text.trim() });
      setForm({ rating: 5, text: "" });
      setMsg("Review published.");
      await load(); // refreshes the list and the average rating
    } catch (err) {
      if (err.status === 401) sessionExpired();
      else if (err.status === 409) setMsg("You have already reviewed this university.");
      else setMsg("Failed to publish review. Please try again.");
    } finally {
      setPosting(false);
    }
  };

  const handleFavorite = async () => {
    if (!isAuthenticated) { openAuth("login"); return; }
    setFavLoading(true);
    try {
      const saved = await toggle(uni.id);
      setSaveMsg(saved ? "Saved to your universities!" : "Removed from saved universities.");
    } catch (err) {
      if (err.status === 401) sessionExpired();
      else setSaveMsg("Failed to update saved universities.");
    } finally {
      setFavLoading(false);
    }
  };

  const renderMajorTags = (major) => (
    <span className="major-tags" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
      {major.fieldOfStudy && (
        <span className="tag tag-sm" style={{ background: '#e0e7ff', color: '#1B2A6B', fontSize: 11, padding: '2px 8px' }}>
          {major.fieldOfStudy}
        </span>
      )}
      {major.language && (
        <span className="tag tag-sm" style={{ background: '#e0e7ff', color: '#1B2A6B', fontSize: 11, padding: '2px 8px' }}>
          {major.language}
        </span>
      )}
      {major.degreeLevel && (
        <span className="tag tag-sm" style={{ background: '#fef3c7', color: '#92400e', fontSize: 11, padding: '2px 8px' }}>
          {major.degreeLevel}
        </span>
      )}
      {major.studyMode && (
        <span className="tag tag-sm" style={{ background: '#fce7f3', color: '#9d174d', fontSize: 11, padding: '2px 8px' }}>
          {major.studyMode}
        </span>
      )}
      {major.tuitionFeeEur !== undefined && major.tuitionFeeEur !== null && (
        <span className="tag tag-sm" style={{ background: major.tuitionFeeEur === 0 ? '#dcfce7' : '#fef3c7', color: major.tuitionFeeEur === 0 ? '#166534' : '#92400e', fontSize: 11, padding: '2px 8px' }}>
          {major.tuitionFeeEur === 0 ? 'Free (CZ)' : `€${major.tuitionFeeEur}/yr`}
        </span>
      )}
      {major.entranceExam && (
        <span className="tag tag-sm" style={{ background: '#e5e7eb', color: '#374151', fontSize: 11, padding: '2px 8px' }}>
          {major.entranceExam}
        </span>
      )}
    </span>
  );

  return (
    <>
      <section className="hero">
        <p className="mut"><Link to="/">← Universities</Link></p>
        <span className="tag t0">{uni.type} · {uni.category}</span>
        <h1 style={{ marginTop: 14 }}>{uni.name} ({uni.abbreviation})</h1>
        <p className="mut lead">
          {uni.address} ·{" "}
          <a href={uni.website} target="_blank" rel="noopener noreferrer">{uni.website.replace(/^https?:\/\//, "")}</a>
        </p>
      </section>

      <main className="wrap two">
        <div className="grow">
          {uni.offline && (
            <div className="alert" role="alert" style={{ marginBottom: 20 }}>
              The server is unavailable. Showing a saved copy without study programmes or ratings.{" "}
              <button className="link-btn" type="button" onClick={load}>Try again</button>
            </div>
          )}
          <div className="grid3" style={{ marginBottom: 20 }}>
            <div className="stat t0"><b>{uni.unit_count}</b>{uni.unitLabel}</div>
            <div className="stat t1"><b>{uni.type}</b>type</div>
            <div className="stat t2"><b>{avg ? avg.toFixed(1) : "–"}</b>student rating</div>
          </div>

          <section className="card accent">
            <h2>{uni.has_faculties ? "Faculties" : "Departments and programmes"}</h2>
            {groups.map(([label, items]) => (
              <div key={label} style={{ marginBottom: 14 }}>
                <p className="mut" style={{ margin: "8px 0" }}><b>{label} ({items.length})</b></p>
                <ul className="units">
                  {items.map((x) => (
                    <li key={x.name}>{x.name}{x.abbreviation ? ` (${x.abbreviation})` : ""}{x.city !== "Prague" ? ` – ${x.city}` : ""}</li>
                  ))}
                </ul>
              </div>
            ))}
            {uni.note && <p className="mut">{uni.note}</p>}
          </section>

          <section className="card accent" style={{ marginTop: 20 }}>
            <h2>Study Programmes</h2>
            {majorsByFaculty.length === 0 ? (
              <p className="mut">{uni.offline ? "Programmes can't be loaded right now." : "No programme data available yet."}</p>
            ) : (
              majorsByFaculty.map(([faculty, majors]) => (
                <div key={faculty} style={{ marginBottom: 20 }}>
                  <h3 style={{ marginBottom: 10, color: '#1B2A6B' }}>{faculty} ({majors.length})</h3>
                  <ul className="units">
                    {majors.map(m => (
                      <li key={m.id} style={{ marginBottom: 10 }}>
                        <div style={{ fontWeight: 600 }}>{m.name}</div>
                        {renderMajorTags(m)}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </section>

          <section className="card accent" style={{ marginTop: 20 }}>
            <h2>Student reviews</h2>
            <p className="mut">
              Admission, exams, dormitories and costs:{" "}
              <Link className="go" to={`/blog?universityId=${uni.id}`}>read student posts about this university →</Link>
            </p>
            {reviewsError ? (
              <p className="mut" role="alert">
                Couldn't load reviews. <button className="link-btn" type="button" onClick={load}>Try again</button>
              </p>
            ) : reviews.length === 0 && (
              <p className="mut">No reviews yet.</p>
            )}
            {reviews.map((r) => (
              <div className="rk" key={r.id}>
                <span style={{ overflowWrap: "anywhere", minWidth: 0 }}>
                  <b>{r.author}</b> <span className="star">★ {r.rating}/5</span>
                  {r.createdAt && <span className="mut"> · {new Date(r.createdAt).toLocaleDateString("en-GB")}</span>}
                  <br />{r.comment}
                </span>
              </div>
            ))}
          </section>
        </div>

        <aside className="side">
          {authLoading ? null : isAuthenticated ? (
            <form className="card accent" onSubmit={submit}>
              <h2>Rate this university</h2>
              <label className="lbl" htmlFor="rating">Rating</label>
              <select className="inp" id="rating" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}
              </select>
              <label className="lbl" htmlFor="text">Your review</label>
              <textarea className="inp area" id="text" maxLength={2000} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Share your experience..." />
              <button className="btn full" type="submit" style={{ marginTop: 16 }} disabled={posting || !form.text.trim()}>
                {posting ? "Publishing…" : "Publish review"}
              </button>
              {msg && <p className="mut" role="status">{msg}</p>}
            </form>
          ) : (
            <section className="card accent">
              <h2>Rate this university</h2>
              {expired && <p className="alert" role="alert">Your session expired. Please log in again.</p>}
              <p className="mut">Only logged-in users can write reviews.</p>
              <button className="btn full" type="button" onClick={() => openAuth("login")}>Log in to write a review</button>
              <p className="mut" style={{ marginBottom: 0, textAlign: "center" }}>
                No account? <button className="link-btn" type="button" onClick={() => openAuth("register")}>Sign up</button>
              </p>
            </section>
          )}

          <button
            type="button"
            className={`btn btn3 full center ${isFavorite ? 'saved' : ''}`}
            onClick={handleFavorite}
            disabled={favLoading || authLoading}
            style={{ marginTop: 12 }}
          >
            {isFavorite ? '★ Saved' : '☆ Save'}
          </button>
          {saveMsg && <p className="mut" role="status">{saveMsg}</p>}

          <CompareButton uniId={uni.id} style={{ marginTop: 12 }} />
        </aside>
      </main>
    </>
  );
}
