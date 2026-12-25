import { createContext, useContext, useMemo, useState } from 'react';
import { useApi } from '../hooks/useApi.js';

const SeasonContext = createContext(null);
export const useSeason = () => useContext(SeasonContext);

const ALL = 'all';
const KEY = 'placementiq.season';

/** The season picked in the top bar applies to every page. `placementYear` is '' for all seasons. */
export function SeasonProvider({ children }) {
  const { data, loading, error, reload } = useApi('/seasons');
  const { data: meta } = useApi('/meta');
  const [picked, setPicked] = useState(() => sessionStorage.getItem(KEY));

  const value = useMemo(() => {
    const seasons = data?.items ?? [];
    const names = seasons.map((s) => s.name);
    const fallback = seasons.find((s) => s.isActive)?.name ?? names[0] ?? ALL;
    const selected = picked === ALL || names.includes(picked) ? picked : fallback;
    return {
      seasons,
      loading: loading && !data,
      error,
      reload,
      meta,
      selected,
      placementYear: selected === ALL ? '' : selected,
      seasonLabel: selected === ALL ? 'all seasons' : selected,
      select(next) {
        sessionStorage.setItem(KEY, next);
        setPicked(next);
      },
    };
  }, [data, loading, error, reload, meta, picked]);

  return <SeasonContext.Provider value={value}>{children}</SeasonContext.Provider>;
}
