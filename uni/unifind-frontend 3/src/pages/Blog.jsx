import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { createPost, getPosts, getUniversities } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import SlowHint from "../components/SlowHint.jsx";
import { TOPICS, formatDate, topicLabel } from "../lib/blog.js";

const PAGE_SIZE = 10;
const emptyDraft = { title: "", body: "", topic: "admission", universityId: "" };

export default function Blog() {
  const [params, setParams] = useSearchParams();
  const topic = TOPICS.some((t) => t.id === params.get("topic")) ? params.get("topic") : "";
  const universityId = /^\d+$/.test(params.get("universityId") ?? "") ? params.get("universityId") : "";
  const q = params.get("q") ?? "";
  const page = Math.max(1, Math.floor(Number(params.get("page"))) || 1);

  const [data, setData] = useState(null); // null = loading
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [universities, setUniversities] = useState([]);

  useEffect(() => {
    const ctrl = new AbortController();
    getUniversities({}, { signal: ctrl.signal })
      .then((r) => setUniversities(r.fromMock ? [] : r.items)) // bundled ids may differ from the server's
      .catch(() => {});
    return () => ctrl.abort();
  }, [attempt]);

  useEffect(() => {
    const ctrl = new AbortController();
    setData(null);
    setFailed(false);
    getPosts({ topic, universityId, q, page, pageSize: PAGE_SIZE }, { signal: ctrl.signal })
      .then(setData)
      .catch((err) => { if (err.name !== "AbortError") setFailed(true); });
    return () => ctrl.abort();
  }, [topic, universityId, q, page, attempt]);

  const setFilter = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: key === "q" });
  };

  const pages = data ? Math.ceil(data.total / PAGE_SIZE) : 0;
  const filtered = topic || universityId || q;

  return (
    <>
      <section className="hero">
        <h1>Student Blog</h1>
        <p className="mut lead" style={{ marginBottom: 0 }}>
          First-hand experience of studying in Prague: admission as an international applicant, exam difficulty,
          dormitories and student life, and what it really costs. Posts are written by UniFind users and are not
          official university information.
        </p>
      </section>

      <main className="wrap two">
        <div className="grow">
          <div className="topics" role="group" aria-label="Topic">
            {[{ id: "", label: "All topics" }, ...TOPICS].map((t) => (
              <button key={t.id} type="button" className={`chip${topic === t.id ? " on" : ""}`}
                aria-pressed={topic === t.id} onClick={() => setFilter("topic", t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="row" style={{ marginBottom: 20, flexWrap: "wrap" }}>
            <input className="inp grow" type="search" aria-label="Search posts" placeholder="Search posts…"
              maxLength={100} value={q} onChange={(e) => setFilter("q", e.target.value)} />
            <select className="inp" style={{ maxWidth: 320 }} aria-label="University" value={universityId}
              onChange={(e) => setFilter("universityId", e.target.value)}>
              <option value="">All universities</option>
              {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>

          {failed ? (
            <div className="card accent empty" role="alert">
              <h2>Couldn't load the posts</h2>
              <p className="mut">The server is unavailable. Please try again.</p>
              <button className="btn" type="button" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            </div>
          ) : data === null ? (
            <><p>Loading…</p><SlowHint /></>
          ) : data.items.length === 0 ? (
            <div className="card accent empty">
              <h2>{filtered || page > 1 ? "No posts match your filters" : "No posts yet"}</h2>
              <p className="mut">
                {filtered || page > 1 ? "Try another topic or university." : "Studying in Prague? Be the first to share your experience."}
              </p>
              {(filtered || page > 1) && (
                <button className="btn btn2" type="button" onClick={() => setParams({})}>Clear filters</button>
              )}
            </div>
          ) : (
            <>
              {data.items.map((p) => (
                <Link key={p.id} className="card accent post-card" to={`/blog/${p.id}`}>
                  <span className="tag t0">{topicLabel(p.topic)}</span>{" "}
                  {p.universityName && <span className="tag t1">{p.universityName}</span>}
                  <h2>{p.title}</h2>
                  <p className="mut">{p.excerpt}{p.truncated && "…"}</p>
                  <p className="mut" style={{ marginBottom: 0 }}>
                    {p.author} · {formatDate(p.createdAt)} · {p.commentCount} {p.commentCount === 1 ? "comment" : "comments"}
                  </p>
                </Link>
              ))}
              {pages > 1 && (
                <div className="row between">
                  <button className="btn btn2" type="button" disabled={page <= 1} onClick={() => setFilter("page", String(page - 1))}>← Newer</button>
                  <span className="mut">Page {page} of {pages}</span>
                  <button className="btn btn2" type="button" disabled={page >= pages} onClick={() => setFilter("page", String(page + 1))}>Older →</button>
                </div>
              )}
            </>
          )}
        </div>

        <aside className="side">
          <WritePost universities={universities} universityId={universityId} />
        </aside>
      </main>
    </>
  );
}

function WritePost({ universities, universityId }) {
  const { user, loading, isAuthenticated, openAuth, logout } = useAuth();
  const navigate = useNavigate();
  const [draft, setDraft] = useState(emptyDraft);
  const [msg, setMsg] = useState("");
  const [posting, setPosting] = useState(false);

  useEffect(() => { setDraft((d) => ({ ...d, universityId })); }, [universityId]);
  // A draft never carries over to another account (but survives logging in again).
  const [owner, setOwner] = useState(null);
  useEffect(() => {
    if (!user) return;
    if (owner && owner !== user.id) setDraft({ ...emptyDraft, universityId });
    setOwner(user.id);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return null;
  if (!isAuthenticated) {
    return (
      <div className="card accent">
        <h2>Share your experience</h2>
        <p className="mut">Log in to write a post or comment.</p>
        <button className="btn full" type="button" onClick={() => openAuth("login")}>Log in to write</button>
      </div>
    );
  }

  const change = (key) => (e) => setDraft({ ...draft, [key]: e.target.value });
  const titleLength = draft.title.trim().length;
  const bodyLength = draft.body.trim().length;
  const ready = titleLength >= 5 && bodyLength >= 30;

  const submit = async (e) => {
    e.preventDefault();
    setMsg("");
    setPosting(true);
    try {
      const post = await createPost({ ...draft, universityId: draft.universityId ? Number(draft.universityId) : null });
      navigate(`/blog/${post.id}`);
    } catch (err) {
      if (err.status === 401) { logout(); openAuth("login"); setMsg("Your session expired. Log in again to publish."); }
      else setMsg(err.status === 429 ? err.message : "Failed to publish the post. Please try again.");
      setPosting(false);
    }
  };

  return (
    <form className="card accent" onSubmit={submit}>
      <h2>Share your experience</h2>
      <label className="lbl first" htmlFor="post-topic">Topic</label>
      <select className="inp" id="post-topic" value={draft.topic} onChange={change("topic")}>
        {TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <label className="lbl" htmlFor="post-university">University (optional)</label>
      <select className="inp" id="post-university" value={draft.universityId} onChange={change("universityId")}>
        <option value="">Not about one university</option>
        {universities.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
      </select>
      <label className="lbl" htmlFor="post-title">Title</label>
      <input className="inp" id="post-title" maxLength={120} value={draft.title} onChange={change("title")} placeholder="At least 5 characters" />
      <label className="lbl" htmlFor="post-body">Your story</label>
      <textarea className="inp area tall" id="post-body" maxLength={10000} value={draft.body} onChange={change("body")}
        placeholder={TOPICS.find((t) => t.id === draft.topic).hint} />
      {!ready && (titleLength > 0 || bodyLength > 0) && (
        <p className="mut">The title needs at least 5 characters and the story at least 30.</p>
      )}
      <button className="btn full" type="submit" style={{ marginTop: 16 }} disabled={posting || !ready}>
        {posting ? "Publishing…" : "Publish post"}
      </button>
      {msg && <p className="mut" role="status">{msg}</p>}
    </form>
  );
}
