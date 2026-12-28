// Groups a university's faculties/units by unitType for the detail page headings.
const FALLBACK = "Faculties & schools";
const plural = (t) => (/y$/.test(t) ? t.replace(/y$/, "ies") : /s$/.test(t) ? t : `${t}s`);

/** @returns {Array<[string, object[]]>} [label, units] in order of first appearance */
export function groupUnits(faculties) {
  const groups = new Map();
  for (const f of faculties) {
    const type = typeof f.unitType === "string" && f.unitType.trim() ? f.unitType.trim() : null;
    const label = type ? plural(type) : FALLBACK;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(f);
  }
  return [...groups.entries()];
}
