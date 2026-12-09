import { useEffect, useMemo, useState } from "react";
import { getUniversities, getReviews, averageRating } from "../api.js";
import UniversityCard from "../components/UniversityCard.jsx";

const SORT_OPTIONS = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'name_desc', label: 'Name (Z–A)' },
  { value: 'units', label: 'Most faculties / units' },
  { value: 'units_desc', label: 'Fewest faculties / units' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'rating_desc', label: 'Lowest rated' },
  { value: 'ranking', label: 'Best global ranking' },
  { value: 'fee_asc', label: 'Lowest tuition fee' },
];

// Static dropdown options
const FIELD_OF_STUDY_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'IT & Computer Science', label: 'IT & Computer Science' },
  { value: 'Economics & Business', label: 'Economics & Business' },
  { value: 'Engineering & Technology', label: 'Engineering & Technology' },
  { value: 'Medicine & Health', label: 'Medicine & Health' },
  { value: 'Arts & Design', label: 'Arts & Design' },
  { value: 'Law & Public Policy', label: 'Law & Public Policy' },
  { value: 'Social Sciences & Humanities', label: 'Social Sciences & Humanities' },
  { value: 'Natural Sciences', label: 'Natural Sciences' },
  { value: 'Agriculture & Environment', label: 'Agriculture & Environment' },
];

const LANGUAGE_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'Czech', label: 'Czech' },
  { value: 'English', label: 'English' },
];

const DEGREE_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'Bachelor', label: 'Bachelor' },
  { value: 'Master', label: 'Master' },
  { value: 'PhD', label: 'PhD' },
];

const STUDY_MODE_OPTIONS = [
  { value: '', label: 'Any' },
  { value: 'Full-time', label: 'Full-time' },
  { value: 'Part-time / Combined', label: 'Part-time / Combined' },
  { value: 'Online', label: 'Online' },
];

export default function UniversityList() {
  const [all, setAll] = useState([]);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState({
    search: '',
    type: '',
    field: '',
    fieldOfStudy: '',
    language: '',
    degree: '',
    studyMode: '',
    maxFee: '',
    minRating: '',
    sortBy: 'name',
    order: 'asc',
  });
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxFeeInput, setMaxFeeInput] = useState('');

  // Fetch universities from API
  const fetchData = async () => {
    setLoading(true);
    const data = await getUniversities(f);
    setAll(data);
    setLoading(false);
  };

  // Debounce maxFee input (500ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setF(prev => ({ ...prev, maxFee: maxFeeInput === '' ? '' : Number(maxFeeInput) }));
    }, 500);
    return () => clearTimeout(timer);
  }, [maxFeeInput]);

  useEffect(() => {
    let cancelled = false;
    fetchData().then(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [f]);

  // Total active filters for badge
  const totalActiveFilters = useMemo(() => {
    let count = 0;
    if (f.search) count++;
    if (f.type) count++;
    if (f.field) count++;
    if (f.fieldOfStudy) count++;
    if (f.language) count++;
    if (f.degree) count++;
    if (f.studyMode) count++;
    if (f.maxFee !== '') count++;
    if (f.minRating !== '') count++;
    return count;
  }, [f]);

  const setFilter = (key, value) => setF(prev => ({ ...prev, [key]: value }));
  const handleSearch = (e) => setFilter('search', e.target.value);
  const handleSort = (e) => setFilter('sortBy', e.target.value);

  const resetAll = () => {
    setF({
      search: '', type: '', field: '', fieldOfStudy: '', language: '', degree: '',
      studyMode: '', maxFee: '', minRating: '',
      sortBy: 'name', order: 'asc'
    });
    setMaxFeeInput('');
  };

  // Extract unique values from data for dropdowns (when using mock fallback)
  const types = useMemo(() => [...new Set(all.map(u => u.type).filter(Boolean))], [all]);
  const fields = useMemo(() => [...new Set(all.map(u => u.category).filter(Boolean))], [all]);
  const languages = useMemo(() => [...new Set(all.flatMap(u => u.majors?.map(m => m.language).filter(Boolean) ?? []))], [all]);
  const degrees = useMemo(() => [...new Set(all.flatMap(u => u.majors?.map(m => m.degree_level).filter(Boolean) ?? []))], [all]);
  const studyModes = useMemo(() => [...new Set(all.flatMap(u => u.majors?.map(m => m.study_mode).filter(Boolean) ?? []))], [all]);

  if (loading) return <main className="wrap"><p>Loading universities…</p></main>;

  return (
    <>
      <section className="hero">
        <h1>Find your university in Prague</h1>
        <p className="mut lead">{all.length} universities. Search, filter and compare to find your match.</p>

        {/* MAIN ROW - Always visible */}
        <div className="filters-main" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-end', marginTop: 20 }}>
          {/* Search input */}
          <div className="grow" style={{ minWidth: 260, flex: 1 }}>
            <label className="lbl" htmlFor="search">Search</label>
            <input className="inp" id="search" placeholder="University, abbreviation or faculty" value={f.search} onChange={handleSearch} />
          </div>

          {/* Sort By dropdown */}
          <div style={{ width: 220 }}>
            <label className="lbl" htmlFor="sortBy">Sort By</label>
            <select className="inp" id="sortBy" value={f.sortBy} onChange={handleSort}>
              {SORT_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          {/* Primary filter dropdowns */}
          <div style={{ width: 180 }}>
            <label className="lbl" htmlFor="type">Institution Type</label>
            <select className="inp" id="type" value={f.type} onChange={e => setFilter('type', e.target.value)}>
              <option value="">All</option>
              {types.map(x => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>

          <div style={{ width: 200 }}>
            <label className="lbl" htmlFor="field">University Category</label>
            <select className="inp" id="field" value={f.field} onChange={e => setFilter('field', e.target.value)}>
              <option value="">All</option>
              {fields.map(x => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>

          <div style={{ width: 220 }}>
            <label className="lbl" htmlFor="fieldOfStudy">Field of Study</label>
            <select className="inp" id="fieldOfStudy" value={f.fieldOfStudy} onChange={e => setFilter('fieldOfStudy', e.target.value)}>
              {FIELD_OF_STUDY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          <div style={{ width: 180 }}>
            <label className="lbl" htmlFor="language">Language</label>
            <select className="inp" id="language" value={f.language} onChange={e => setFilter('language', e.target.value)}>
              {LANGUAGE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          <div style={{ width: 160 }}>
            <label className="lbl" htmlFor="degree">Degree Level</label>
            <select className="inp" id="degree" value={f.degree} onChange={e => setFilter('degree', e.target.value)}>
              {DEGREE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          {/* More Filters toggle + Reset */}
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginLeft: 'auto' }}>
            <button
              className={`btn ${showAdvanced ? 'primary' : 'btn2'}`}
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              style={{ minWidth: 140 }}
            >
              {showAdvanced ? '▲ Fewer Filters' : `▼ More Filters${totalActiveFilters > 0 ? ` (${totalActiveFilters})` : ''}`}
            </button>
            {totalActiveFilters > 0 && (
              <button className="btn btn2" type="button" onClick={resetAll}>
                Reset All
              </button>
            )}
          </div>
        </div>

        {/* ADVANCED FILTERS DRAWER */}
        {showAdvanced && (
          <div className="filters-advanced card accent" style={{ marginTop: 20, padding: 20, animation: 'slideDown 0.2s ease' }}>
            <h3 style={{ marginBottom: 16, color: '#1B2A6B' }}>Advanced Filters</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-end' }}>
              {/* Max Tuition Fee */}
              <div className="grow" style={{ minWidth: 200 }}>
                <label className="lbl" htmlFor="maxFee">Max Tuition Fee (€/year)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <input
                    className="inp"
                    id="maxFee"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={maxFeeInput}
                    onChange={e => {
                      const val = e.target.value;
                      if (val === '' || /^\d+$/.test(val)) {
                        setMaxFeeInput(val);
                      }
                    }}
                    placeholder="e.g. 5000"
                    style={{ flex: 1, width: 'auto' }}
                  />
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={f.maxFee === 0}
                      onChange={e => {
                        setFilter('maxFee', e.target.checked ? 0 : '');
                        setMaxFeeInput(e.target.checked ? '0' : '');
                      }}
                    />
                    Free only (0 €)
                  </label>
                </div>
              </div>

              {/* Field of Study */}
              <div style={{ width: 220 }}>
                <label className="lbl" htmlFor="fieldOfStudyAdv">Field of Study</label>
                <select className="inp" id="fieldOfStudyAdv" value={f.fieldOfStudy} onChange={e => setFilter('fieldOfStudy', e.target.value)}>
                  {FIELD_OF_STUDY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>

              {/* Study Mode */}
              <div style={{ width: 180 }}>
                <label className="lbl" htmlFor="studyMode">Study Mode</label>
                <select className="inp" id="studyMode" value={f.studyMode} onChange={e => setFilter('studyMode', e.target.value)}>
                  {STUDY_MODE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>

              {/* Minimum Rating */}
              <div style={{ width: 180 }}>
                <label className="lbl" htmlFor="minRating">Min Rating (★)</label>
                <select className="inp" id="minRating" value={f.minRating} onChange={e => setFilter('minRating', e.target.value ? Number(e.target.value) : '')}>
                  <option value="">Any</option>
                  <option value={4.5}>4.5+</option>
                  <option value={4}>4.0+</option>
                  <option value={3.5}>3.5+</option>
                  <option value={3}>3.0+</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </section>

      <main className="wrap layout">
        <aside className="card accent filters" style={{ marginTop: 20 }}>
          <h2>Quick Stats</h2>
          <p className="mut" style={{ fontSize: 14 }}>
            <b>{types.length}</b> institution types · <b>{fields.length}</b> fields · <b>{languages.length}</b> languages
          </p>
          {totalActiveFilters > 0 && (
            <button className="btn btn2 full" type="button" onClick={resetAll} style={{ marginTop: 12 }}>
              Clear all {totalActiveFilters} filters
            </button>
          )}
        </aside>

        {all.length ? (
          <div className="grid3 grow">{all.map(u => <UniversityCard key={u.id} uni={u} />)}</div>
        ) : (
          <div className="card grow empty">
            <h2>No universities match your filters</h2>
            <p className="mut">Try a different search or reset the filters.</p>
            <button className="btn" type="button" onClick={resetAll}>Reset filters</button>
          </div>
        )}
      </main>

      <style jsx>{`
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .filters-main {
          background: var(--card, #fff);
          border: 1px solid var(--border, #e5e7eb);
          border-radius: 12px;
          padding: 20px;
        }
        .filters-advanced {
          border-color: #2F6FED;
        }
      `}</style>
    </>
  );
}