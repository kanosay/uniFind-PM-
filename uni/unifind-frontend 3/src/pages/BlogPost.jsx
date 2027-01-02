import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { addComment, deleteComment, deletePost, getPost } from "../api.js";
import { useAuth } from "../AuthContext.jsx";
import SlowHint from "../components/SlowHint.jsx";
import { formatDate, topicLabel } from "../lib/blog.js";

export default function BlogPost() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading, isAuthenticated, isAdmin, openAuth, logout } = useAuth();
  const [post, setPost] = useState(undefined); // undefined = loading, null = not found
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const gen = useRef(0); // late responses for a previously opened post are ignored

  const load = useCallback(async () => {
    const mine = ++gen.current;
    setFailed(false);
    try {
      const data = await getPost(id);
      if (mine === gen.current) setPost(data);
    } catch (err) {
      if (mine !== gen.current) return;
      if (err.status === 404 || err.status === 400) setPost(null);
      else setFailed(true);
    }
  }, [id]);

  useEffect(() => {
    setPost(undefined);
    setText("");
    setMsg("");
    load();
  }, [load]);

  if (failed) {
    return (
      <main className="wrap">
        <div className="card accent empty" role="alert">
          <h2>Couldn't load this post</h2>
          <p className="mut">The server is unavailable. Please try again.</p>
          <button className="btn" type="button" onClick={load}>Try again</button>
        </div>
      </main>
    );
  }
  if (post === undefined) return <main className="wrap"><p>Loading…</p><SlowHint /></main>;
  if (post === null) return <main className="wrap"><h1>Post not found</h1><Link to="/blog">Back to the blog</Link></main>;

  const canDelete = (authorId) => isAuthenticated && (isAdmin || Number(user.id) === authorId);

  // Runs one change on the server; returns true when it succeeded.
  const run = async (action, failure) => {
    setMsg("");
    setBusy(true);
    try {
      await action();
      return true;
    } catch (err) {
      if (err.status === 401) { logout(); openAuth("login"); setMsg("Your session expired. Log in again."); }
      else setMsg(err.status === 429 ? err.message : failure);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (await run(() => addComment(post.id, text.trim()), "Failed to publish the comment. Please try again.")) {
      setText("");
      await load();
    }
  };

  const removePost = async () => {
    if (!window.confirm("Delete this post and its comments? This can't be undone.")) return;
    if (await run(() => deletePost(post.id), "Failed to delete the post.")) navigate("/blog");
  };

  const removeComment = async (commentId) => {
    if (!window.confirm("Delete this comment?")) return;
    if (await run(() => deleteComment(commentId), "Failed to delete the comment.")) await load();
  };

  return (
    <>
      <section className="hero">
        <p className="mut"><Link to="/blog">← Student Blog</Link></p>
        <span className="tag t2">{topicLabel(post.topic)}</span>{" "}
        {post.universityName && (post.universityId
          ? <Link className="tag t1" to={`/universities/${post.universityId}`}>{post.universityName}</Link>
          : <span className="tag t1">{post.universityName}</span>)}
        <h1 style={{ marginTop: 14, overflowWrap: "anywhere" }}>{post.title}</h1>
        <p className="mut" style={{ margin: 0 }}>{post.author} · {formatDate(post.createdAt)}</p>
      </section>

      <main className="wrap" style={{ maxWidth: 860 }}>
        <article className="card accent">
          <div className="prose">{post.body}</div>
          {canDelete(post.authorId) && (
            <p style={{ marginBottom: 0 }}>
              <button className="link-btn" type="button" disabled={busy} onClick={removePost}>Delete post</button>
            </p>
          )}
        </article>

        <section className="card accent" style={{ marginTop: 20 }}>
          <h2>Comments ({post.comments.length})</h2>
          {post.comments.length === 0 && <p className="mut">No comments yet. Ask the author a question.</p>}
          {post.comments.map((c) => (
            <div className="comment" key={c.id}>
              <b>{c.author}</b> <span className="mut">· {formatDate(c.createdAt)}</span>
              <div className="prose">{c.body}</div>
              {canDelete(c.authorId) && (
                <button className="link-btn" type="button" disabled={busy} onClick={() => removeComment(c.id)}>Delete</button>
              )}
            </div>
          ))}
          {authLoading ? null : isAuthenticated ? (
            <form onSubmit={submit}>
              <label className="lbl" htmlFor="comment">Your comment</label>
              <textarea className="inp area" id="comment" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
              <button className="btn" type="submit" style={{ marginTop: 12 }} disabled={busy || !text.trim()}>Post comment</button>
            </form>
          ) : (
            <p><button className="link-btn" type="button" onClick={() => openAuth("login")}>Log in to comment</button></p>
          )}
          {msg && <p className="mut" role="status">{msg}</p>}
        </section>
      </main>
    </>
  );
}
