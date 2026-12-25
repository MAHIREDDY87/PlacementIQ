import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Keeps list filters in the URL, so views can be shared and Back works. */
export function useFilters(defaults) {
  const [params, setParams] = useSearchParams();
  const defaultsKey = JSON.stringify(defaults);
  const filters = useMemo(() => {
    const base = JSON.parse(defaultsKey);
    return Object.fromEntries(Object.keys(base).map((key) => [key, params.get(key) ?? base[key]]));
  }, [params, defaultsKey]);

  const setFilters = useCallback(
    (changes) => {
      const base = JSON.parse(defaultsKey);
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          // Any filter change starts again from the first page.
          Object.entries('page' in changes ? changes : { ...changes, page: '' }).forEach(([key, value]) => {
            if (value === '' || value === null || String(value) === String(base[key] ?? '')) next.delete(key);
            else next.set(key, value);
          });
          return next;
        },
        { replace: true },
      );
    },
    [setParams, defaultsKey],
  );
  return [filters, setFilters];
}
