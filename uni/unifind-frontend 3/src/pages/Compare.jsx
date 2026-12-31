import { useEffect, useState } from "react";
import { getUniversities } from "../api.js";
import { useCompare } from "../CompareContext.jsx";

export default function Compare() {
  const { slots, setSlot } = useCompare();
  const [all, setAll] = useState([]);
  const [offline, setOffline] = useState(false);
  useEffect(() => { getUniversities().then((r) => { setAll(r.items); setOffline(r.fromMock); }); }, []);
  const find = (id) => all.find((u) => String(u.id) === id);

  const rows = [
    ["Type", (u) => u.type],
    ["Category", (u) => u.category],
    ["Faculties / units", (u) => `${u.unit_count} ${u.unitLabel}`],
    ["Address", (u) => u.address],
    ["Website", (u) => u.website.replace(/^https?:\/\//, "")],
    ["Student rating", (u) => (u.averageRating != null ? `★ ${Number(u.averageRating).toFixed(1)}` : "No ratings yet")],
  ];

  return (
    <>
      <section className="hero">
        <h1>Compare universities</h1>
        <p className="mut lead">Pick up to three universities side by side.</p>
      </section>
      <main className="wrap">
        {offline && <p className="alert" role="alert">The server is unavailable. Showing saved copies of the data, without ratings.</p>}
        <div className="grid3">
          {slots.map((id, i) => {
            const u = find(id);
            // Filter out universities already selected in other slots
            const available = all.filter((x) => String(x.id) === id || !slots.includes(String(x.id)));
            return (
              <section className="card accent" key={i}>
                <label className="lbl first" htmlFor={`c${i}`}>University {i + 1}</label>
                <select className="inp" id={`c${i}`} value={id} onChange={(e) => setSlot(i, e.target.value)}>
                  <option value="">Choose a university</option>
                  {available.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <div style={{ marginTop: 14 }}>
                  {u ? rows.map(([label, get]) => (
                    <div className="rk" key={label}><span>{label}</span><b style={{ textAlign: "right" }}>{get(u)}</b></div>
                  )) : <p className="mut">Select a university to see its details.</p>}
                </div>
              </section>
            );
          })}
        </div>
      </main>
    </>
  );
}
