import { Link } from "react-router-dom";

export default function UniversityCard({ uni }) {
  const avg = uni.averageRating;
  const reviewCount = uni.reviewCount ?? 0;

  // Collect unique major attributes for tag display
  const languages = [...new Set(uni.majors?.map(m => m.language).filter(Boolean) ?? [])];
  const degrees = [...new Set(uni.majors?.map(m => m.degree_level).filter(Boolean) ?? [])];
  const fieldOfStudies = [...new Set(uni.majors?.map(m => m.field_of_study).filter(Boolean) ?? [])];
  const minFee = uni.minTuitionFee;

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
              {minFee === 0 ? 'Free (CZ)' : `From €${minFee}/yr`}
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
