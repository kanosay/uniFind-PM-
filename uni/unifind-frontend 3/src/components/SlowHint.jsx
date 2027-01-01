import { useEffect, useState } from "react";

/** Shown next to a loading state: after a few seconds, says why the wait may be long. */
export default function SlowHint({ after = 4000 }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), after);
    return () => clearTimeout(timer);
  }, [after]);
  if (!slow) return null;
  return <p className="mut" role="status">The server is starting up. The first load can take up to a minute.</p>;
}
