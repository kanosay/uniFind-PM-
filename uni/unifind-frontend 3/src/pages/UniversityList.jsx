import { useEffect, useMemo, useState } from "react";
import { getUniversities } from "../api.js";
import UniversityCard from "../components/UniversityCard.jsx";
import SlowHint from "../components/SlowHint.jsx";

const SORT_OPTIONS = [
  { value: "name", label: "Name (A–Z)" },
  { value: "name_desc", label: "Name (Z–A)" },
  { value: "units", label: "Most faculties / units" },
  { value: "units_desc", label: "Fewest faculties / units" },
  { value: "rating", label: "Highest rated" },
  { value: "rating_desc", label: "Lowest rated" },
  { value: "ranking", label: "Best global ranking" },
  { value: "fee_asc", label: "Lowest tuition fee" },
];

// Fixed option lists (values match the backend data exactly). '' means "no filter".
const opts = (values, anyLabel = "All") => [{ value: "", label: anyLabel }, ...values.map((v) => ({ value: v, label: v }))];
const TYPE_OPTIONS = opts(["Public", "Private", "State"]);
const CATEGORY_OPTIONS = opts(["University-type", "Non-university type"]);
const FIELD_OF_STUDY_OPTIONS = opts([
  "IT & Computer Science", "Economics & Business", "Engineering & Technology", "Medicine & Health", "Arts & Design",
  "Law & Public Policy", "Social Sciences & Humanities", "Natural Sciences", "Agriculture & Environment",
]);
const LANGUAGE_OPTIONS = opts(["Czech", "English"]);
const DEGREE_OPTIONS = [{ value: "", label: "All" }, { value: "Bachelor", label: "Bachelor" }, { value: "Master", label: "Master" }, { value: "PhD", label: "PhD" }];
const STUDY_MODE_OPTIONS = opts(["Full-time", "Part-time / Combined", "Online"], "Any");
const RATING_OPTIONS = [{ value: "", label: "Any" }, ...[4.5, 4, 3.5, 3].map((v) => ({ value: String(v), label: `${v.toFixed(1)}+` }))];

const EMPTY = {
  search: "", type: "", category: "", fieldOfStudy: "", language: "", degree: "",
  studyMode: "", maxFee: "", minRating: "", sortBy: "name",
};

/** Value that follows `value` after `ms` of no changes. */
function useDebounced(value, ms) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function Select({ id, label, value, options, onChange, width = 180 }) {
  return (
    <div style={{ width }}>
      <label className="lbl" htmlFor={id}>{label}</label>
      <select className="inp" id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export default function UniversityList() {
  // Dropdowns apply immediately; text inputs are debounced so typing never triggers a fetch per keystroke.
  const [f, setF] = useState(EMPTY);
  const [searchInput, setSearchInput] = useState("");
  const [maxFeeInput, setMaxFeeInput] = useState("");
  const search = useDebounced(searchInput.trim(), 300);
  const maxFee = useDebounced(maxFeeInput, 500);
  const query = useMemo(() => ({ ...f, search, maxFee }), [f, search, maxFee]);

  const [result, setResult] = useState({ items: [], total: 0, fromMock: false });
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    getUniversities(query, { signal: ctrl.signal })
      .then((r) => { setResult(r); setLoadedOnce(true); setLoading(false); })
      .catch((err) => { if (err.name !== "AbortError") { console.error(err); setLoading(false); } });
    return () => ctrl.abort(); // a newer query cancels the older request, so stale data never lands
  }, [query]);

  const setFilter = (key, value) => setF((prev) => ({ ...prev, [key]: value }));
  const activeCount = Object.entries(query).filter(([k, v]) => k !== "sortBy" && v !== "").length;
  const advancedCount = [query.studyMode, query.maxFee, query.minRating].filter((v) => v !== "").length;
  const resetAll = () => { setF(EMPTY); setSearchInput(""); setMaxFeeInput(""); };

  return (
    <>
      <section className="hero">
        <h1>Find your university in Prague</h1>
        <p className="mut lead">
          {loadedOnce ? `${result.total} ${result.total === 1 ? "university" : "universities"}` : "Loading universities…"}
          {loading && loadedOnce && <span className="mut"> · updating…</span>}
          {result.fromMock && <span className="mut"> · offline data (backend unavailable, only search, type and category filters apply)</span>}
        </p>

        <div className="filters-main" style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end", marginTop: 20 }}>
          <div className="grow" style={{ minWidth: 260, flex: 1 }}>
            <label className="lbl" htmlFor="search">Search</label>
            <input className="inp" id="search" placeholder="University, faculty or program" autoComplete="off"
              value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>
          <Select id="sortBy" label="Sort By" width={220} value={f.sortBy} options={SORT_OPTIONS} onChange={(v) => setFilter("sortBy", v)} />
          <Select id="type" label="Institution Type" value={f.type} options={TYPE_OPTIONS} onChange={(v) => setFilter("type", v)} />
          <Select id="category" label="University Category" width={200} value={f.category} options={CATEGORY_OPTIONS} onChange={(v) => setFilter("category", v)} />
          <Select id="fieldOfStudy" label="Field of Study" width={220} value={f.fieldOfStudy} options={FIELD_OF_STUDY_OPTIONS} onChange={(v) => setFilter("fieldOfStudy", v)} />
          <Select id="language" label="Language" value={f.language} options={LANGUAGE_OPTIONS} onChange={(v) => setFilter("language", v)} />
          <Select id="degree" label="Degree Level" width={160} value={f.degree} options={DEGREE_OPTIONS} onChange={(v) => setFilter("degree", v)} />

          <div style={{ display: "flex", gap: 12, alignItems: "flex-end", marginLeft: "auto" }}>
            <button className={`btn ${showAdvanced ? "primary" : "btn2"}`} type="button" onClick={() => setShowAdvanced((s) => !s)} style={{ minWidth: 140 }}>
              {showAdvanced ? "▲ Fewer Filters" : `▼ More Filters${advancedCount ? ` (${advancedCount})` : ""}`}
            </button>
            {activeCount > 0 && <button className="btn btn2" type="button" onClick={resetAll}>Reset All</button>}
          </div>
        </div>

        {showAdvanced && (
          <div className="filters-advanced card accent" style={{ marginTop: 20, padding: 20 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-end" }}>
              <div className="grow" style={{ minWidth: 200 }}>
                <label className="lbl" htmlFor="maxFee">Max Tuition Fee (€/year)</label>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <input className="inp" id="maxFee" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off"
                    value={maxFeeInput} placeholder="e.g. 5000" style={{ flex: 1, width: "auto" }}
                    onChange={(e) => setMaxFeeInput(e.target.value.replace(/\D/g, "").slice(0, 6))} />
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, cursor: "pointer" }}>
                    <input type="checkbox" checked={maxFeeInput === "0"} onChange={(e) => setMaxFeeInput(e.target.checked ? "0" : "")} />
                    Free only (0 €)
                  </label>
                </div>
              </div>
              <Select id="studyMode" label="Study Mode" width={200} value={f.studyMode} options={STUDY_MODE_OPTIONS} onChange={(v) => setFilter("studyMode", v)} />
              <Select id="minRating" label="Min Rating (★)" value={f.minRating} options={RATING_OPTIONS} onChange={(v) => setFilter("minRating", v)} />
            </div>
          </div>
        )}
      </section>

      <main className="wrap" style={{ opacity: loading && loadedOnce ? 0.6 : 1, transition: "opacity 150ms" }} aria-busy={loading}>
        {!loadedOnce ? (
          <>
            <p className="mut">Loading universities…</p>
            <SlowHint />
          </>
        ) : result.items.length ? (
          <div className="grid3">{result.items.map((u) => <UniversityCard key={u.id} uni={u} />)}</div>
        ) : (
          <div className="card empty">
            <h2>No universities match your filters</h2>
            <p className="mut">Try a different search or reset the filters.</p>
            <button className="btn" type="button" onClick={resetAll}>Reset filters</button>
          </div>
        )}
      </main>
    </>
  );
}
