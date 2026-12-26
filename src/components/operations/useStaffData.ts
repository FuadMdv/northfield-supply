import { useCallback, useEffect, useState } from "react";
import { sendJson } from "../ui";

/** Loads one staff screen. `change` sends a step and shows the reply, which is the whole screen again. */
export function useStaffData<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    fetch(url)
      .then(async (r) => (r.ok ? setDataIf(await r.json()) : Promise.reject()))
      .catch(() => current && setError("Could not load this page. Refresh it."));
    function setDataIf(next: T) {
      if (current) setData(next);
    }
    return () => {
      current = false;
    };
  }, [url]);

  const change = useCallback(async (body: unknown) => {
    setBusy(true);
    setError(null);
    try {
      setData(await sendJson<T>(url, "PATCH", body));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [url]);

  return { data, error, busy, change };
}
