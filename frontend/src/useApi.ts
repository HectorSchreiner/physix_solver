import { DependencyList, useEffect, useState } from "react";

/** Fetch helper: returns [data, error]. Re-runs when deps change. */
export function useApi<T>(fn: () => Promise<T>, deps: DependencyList): [T | null, string | null] {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    fn()
      .then((d) => alive && setData(d))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return [data, error];
}
