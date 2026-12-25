import { useCallback, useEffect, useState } from 'react';
import { errorMessage, get } from '../services/api.js';

/**
 * Fetches a URL and refetches when it or its params change. Pass null to skip.
 * Earlier data stays visible while a refetch of the same URL is running.
 */
export function useApi(url, params) {
  const key = url && JSON.stringify([url, params ?? {}]);
  const [state, setState] = useState({ url: null, data: null, error: null, loading: Boolean(url) });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!key) return undefined;
    const controller = new AbortController();
    const [target, query] = JSON.parse(key);
    setState((s) => ({ url: target, data: s.url === target ? s.data : null, error: null, loading: true }));
    get(target, query, { signal: controller.signal })
      .then((data) => setState({ url: target, data, error: null, loading: false }))
      .catch((error) => {
        if (controller.signal.aborted) return;
        setState({ url: target, data: null, error: errorMessage(error), status: error.response?.status, loading: false });
      });
    return () => controller.abort();
  }, [key, version]);

  if (!key) return { data: null, error: null, loading: false, reload };
  return { ...state, reload };
}
