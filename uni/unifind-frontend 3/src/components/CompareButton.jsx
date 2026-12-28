import { useState } from "react";
import { Link } from "react-router-dom";
import { useCompare } from "../CompareContext.jsx";
import { MAX_COMPARE } from "../lib/compareSlots.js";

/** Add to compare / ✓ In compare toggle with a link to the Compare page and a clear "full" message. */
export default function CompareButton({ uniId, className = "btn btn3 full center", style }) {
  const { add, remove, has } = useCompare();
  const [note, setNote] = useState("");
  const inCompare = has(uniId);

  const onClick = () => {
    if (inCompare) { remove(uniId); setNote(""); return; }
    const result = add(uniId);
    setNote(result === "full" ? `Compare holds ${MAX_COMPARE} universities. Remove one on the Compare page first.` : "");
  };

  return (
    <div style={style}>
      <button type="button" className={`${className} ${inCompare ? "active" : ""}`} onClick={onClick} aria-pressed={inCompare}
        title={inCompare ? "Click to remove from compare" : undefined}>
        {inCompare ? "✓ In compare" : "Add to compare"}
      </button>
      {inCompare && <Link className="go" to="/compare" style={{ display: "inline-block", marginTop: 6 }}>Go to Compare →</Link>}
      {note && (
        <p className="mut" role="status" style={{ fontSize: 13, marginTop: 6 }}>
          {note} <Link to="/compare">Open Compare</Link>
        </p>
      )}
    </div>
  );
}
