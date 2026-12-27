import { Link } from "react-router-dom";

export default function UniversityCard({ uni }) {
  const avg = uni.averageRating;
  const reviewCount = uni.reviewCount ?? 0;

  // Per-university summaries computed by GET /university/list (absent in offline fallback data).
  const languages = uni.languages ?? [];
  const degrees = uni.degreeLevels ?? [];
  const fieldOfStudies = uni.fieldsOfStudy ?? [];
  const minFee = uni.minTuitionFee;
  const maxFee = uni.maxTuitionFee ?? minFee;
  const eur = (n) => `€${Number(n).toLocaleString("en-US")}`;
  // Public universities: Czech-taught study is free, English-taught is paid; show both ends.
  const feeLabel = minFee == null ? null
    : maxFee === minFee ? (minFee === 0 ? "Free (Czech)" : `${eur(minFee)}/yr`)
    : minFee === 0 ? `Free (Czech) · English up to ${eur(maxFee)}/yr`
    : `${eur(minFee)}–${eur(maxFee)}/yr`;

  return (
    <article className="card accent">
      <span className={`tag ${uni.type === "Public" ? "t0" : uni.type === "Private" ? "t1" : "t2"}`}>
        {uni.type}
      </span>
      <h2 style={{ marginTop: 14 }}>{uni.name}</h2>
      <p className="mut">{uni.category} · {uni.unit_count} {uni.unitLabel}</p>

      {/* Major attribute tags */}
      {(languages.length || degrees.length || fieldOfStudies.length || minFee !== undefined) && (
        <div className="major-tags" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '10px 0' }}>
          {fieldOfStudies.slice(0, 2).map(field => (
            <span key={field} className="tag tag-sm" style={{ background: '#e0e7ff', color: '#1B2A6B', fontSize: 11, padding: '2px 8px' }}>
              {field}
            </span>
          ))}
          {languages.slice(0, 3).map(lang => (
            <span key={lang} className="tag tag-sm" style={{ background: '#e0e7ff', color: '#1B2A6B', fontSize: 11, padding: '2px 8px' }}>
              {lang}
            </span>
          ))}
          {degrees.slice(0, 3).map(deg => (
            <span key={deg} className="tag tag-sm" style={{ background: '#fef3c7', color: '#92400e', fontSize: 11, padding: '2px 8px' }}>
              {deg}
            </span>
          ))}
          {minFee !== undefined && minFee !== null && (
            <span className="tag tag-sm" style={{ background: minFee === 0 ? '#dcfce7' : '#fef3c7', color: minFee === 0 ? '#166534' : '#92400e', fontSize: 11, padding: '2px 8px' }}>
              {feeLabel}
            </span>
          )}
        </div>
      )}

      <div className="row between">
        <span className="star">
          {avg ? `★ ${avg.toFixed(1)}` : "No ratings yet"}{" "}
          <span className="mut">({reviewCount} reviews)</span>
        </span>
        <Link className="go" to={`/universities/${uni.id}`}>Details →</Link>
      </div>
    </article>
  );
}
