import { useApi } from '../../hooks/useApi.js';
import { useInsightSeason } from '../../hooks/useInsightSeason.js';
import { PageHeader } from '../common/Page.jsx';
import { EmptyState, Loadable, Skeleton } from '../common/States.jsx';

/** A page about one season: header, tabs, and the right state while its data loads. */
export function InsightPage({ title, description, tabs, url, params = {}, children }) {
  const { season, loading, isFallback } = useInsightSeason();
  const query = useApi(season ? url : null, { placementYear: season, ...params });
  return (
    <>
      <PageHeader title={title} description={season ? `${description(season)}${isFallback ? ` This page covers one season at a time, so it shows ${season}.` : ''}` : undefined} />
      {tabs}
      {!season && !loading ? <div className="panel"><EmptyState title="No placement seasons yet">Figures appear here once your placement cell adds a season and its companies.</EmptyState></div>
        : <Loadable query={query} skeleton={<div className="space-y-5"><Skeleton className="h-44" /><Skeleton className="h-72" /></div>}>{(data) => children(data, season)}</Loadable>}
    </>
  );
}
