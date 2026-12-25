import { useSeason } from '../context/SeasonContext.jsx';

/** Pages about one season use the season in the top bar, or the active one when "All seasons" is picked. */
export function useInsightSeason() {
  const { placementYear, seasons, loading } = useSeason();
  return { season: placementYear || (seasons.find((s) => s.isActive) ?? seasons[0])?.name || '', seasons, loading, isFallback: !placementYear };
}
