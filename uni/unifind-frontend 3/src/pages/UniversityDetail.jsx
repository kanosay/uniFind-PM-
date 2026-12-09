import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { getUniversity, getReviews, postReview, averageRating, addFavorite, removeFavorite, checkFavorite } from "../api.js";
import { useCompare } from "../CompareContext.jsx";
import { useAuth } from "../AuthContext.jsx";

export default function UniversityDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { add } = useCompare();
  const { isAuthenticated, isStudent, login } = useAuth();
  const [uni, setUni] = useState(undefined); // undefined = loading, null = not found
  const [reviews, setReviews] = useState([]);
  const [form, setForm] = useState({ rating: 5, text: "" });
  const [msg, setMsg] = useState("");
  const [isFavorite, setIsFavorite] = useState(false);
  const [favLoading, setFavLoading] = useState(false);

  useEffect(() => {
    getUniversity(id).then(async (u) => {
      setUni(u);
      if (u) {
        const reviewsData = await getReviews(u.id);
        setReviews(reviewsData);
        // Check favorite status if authenticated
        if (isStudent) {
          try {
            const { isFavorite: fav } = await checkFavorite(u.id);
            setIsFavorite(fav);
          } catch (err) {
            console.warn('Failed to check favorite status:', err);
          }
        }
      }
    });
  }, [id, isStudent]);

  // Group faculties/units by their type (Faculty, Department, Studio...)
  const groups = useMemo(() => {
    const g = {};
    (uni?.faculties ?? []).forEach((x) => (g[x.unit_type] ??= []).push(x));
    return Object.entries(g);
  }, [uni]);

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

  if (uni === undefined) return <main className="wrap"><p>Loading…</p></main>;
  if (uni === null) return <main className="wrap"><h1>University not found</h1><Link to="/">Back to list</Link></main>;

  const avg = uni.averageRating ?? averageRating(reviews);
  const reviewCount = uni.reviewCount ?? reviews.length;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.text.trim()) { setMsg("Write a short review first."); return; }
    if (!isStudent) {
      setMsg("Please log in to post a review.");
      return;
    }
    try {
      await postReview(uni.id, { rating: Number(form.rating), text: form.text.trim() });
      const updatedReviews = await getReviews(uni.id);
      setReviews(updatedReviews);
      setForm({ rating: 5, text: "" });
      setMsg("Review published.");
    } catch (err) {
      if (err.message === 'UNAUTHORIZED') {
        setMsg("Please log in to post a review.");
      } else {
        setMsg("Failed to publish review. Please try again.");
      }
    }
  };

  const handleFavorite = async () => {
    if (!isStudent) {
      // Prompt to log in
      setMsg("Please log in to save universities.");
      return;
    }
    setFavLoading(true);
    try {
      if (isFavorite) {
        await removeFavorite(uni.id);
        setIsFavorite(false);
        setMsg("Removed from saved universities.");
      } else {
        await addFavorite(uni.id);
        setIsFavorite(true);
        setMsg("Saved to your universities!");
      }
    } catch (err) {
      if (err.message === 'UNAUTHORIZED') {
        setMsg("Please log in to save universities.");
      } else {
        setMsg("Failed to update saved universities.");
      }
    } finally {
      setFavLoading(false);
    }
  };

  const renderMajorTags = (major) => (
    <span className="major-tags" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
      {major.field_of_study && (
        <span className="tag tag-sm" style={{ background: '#e0e7ff', color: '#1B2A6B', fontSize: 11, padding: '2px 8px' }}>
          {major.field_of_study}
        </span>
      )}
      {major.language && (
        <span className="tag tag-sm" style={{ background: '#e0e7ff', color: '#1B2A6B', fontSize: 11, padding: '2px 8px' }}>
          {major.language}
        </span>
      )}
      {major.degree_level && (
        <span className="tag tag-sm" style={{ background: '#fef3c7', color: '#92400e', fontSize: 11, padding: '2px 8px' }}>
          {major.degree_level}
        </span>
      )}
      {major.study_mode && (
        <span className="tag tag-sm" style={{ background: '#fce7f3', color: '#9d174d', fontSize: 11, padding: '2px 8px' }}>
          {major.study_mode}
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
          <div className="grid3" style={{ marginBottom: 20 }}>
            <div className="stat t0"><b>{uni.unit_count}</b>{uni.unitLabel}</div>
            <div className="stat t1"><b>{uni.type}</b>type</div>
            <div className="stat t2"><b>{avg ? avg.toFixed(1) : "–"}</b>student rating</div>
          </div>

          <section className="card accent">
            <h2>{uni.has_faculties ? "Faculties" : "Departments and programmes"}</h2>
            {groups.map(([type, items]) => (
              <div key={type} style={{ marginBottom: 14 }}>
                <p className="mut" style={{ margin: "8px 0" }}><b>{type} ({items.length})</b></p>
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
              <p className="mut">No programme data available yet.</p>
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
            {reviews.length === 0 && <p className="mut">No reviews yet. Be the first to write one.</p>}
            {reviews.map((r, i) => (
              <div className="rk" key={i}>
                <span><b>{r.author}</b> <span className="star">★ {r.rating}/5</span><br />{r.text}</span>
              </div>
            ))}
          </section>
        </div>

        <aside className="side">
          <form className="card accent" onSubmit={submit}>
            <h2>Rate this university</h2>
            {!isStudent && <p className="mut" style={{ color: '#2F6FED', marginBottom: 12, fontSize: 13 }}>
              🔒 Log in to post reviews
            </p>}
            <label className="lbl" htmlFor="rating">Rating</label>
            <select className="inp" id="rating" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} disabled={!isStudent}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}
            </select>
            <label className="lbl" htmlFor="text">Your review</label>
            <textarea className="inp area" id="text" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} disabled={!isStudent} placeholder={isStudent ? "Share your experience..." : "Log in to write a review"} />
            <button className="btn full" type="submit" style={{ marginTop: 16 }} disabled={!isStudent || !form.text.trim()}>
              Publish review
            </button>
            {msg && <p className="mut" role="status">{msg}</p>}
          </form>

          <button
            className={`btn btn3 full center ${isFavorite ? 'saved' : ''}`}
            onClick={handleFavorite}
            disabled={favLoading || !isStudent}
            style={{ marginTop: 12 }}
          >
            {isFavorite ? '★ Saved' : '☆ Save'}
          </button>

          <Link
            className="btn btn3 full center"
            to="/compare"
            onClick={(e) => {
              e.preventDefault();
              add(uni.id);
              window.location.href = "/compare";
            }}
            style={{ marginTop: 12 }}
          >
            Add to compare
          </Link>
        </aside>
      </main>
    </>
  );
}
