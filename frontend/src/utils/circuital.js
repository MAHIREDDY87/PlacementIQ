const key = (name) => name.toLowerCase().replaceAll('&', 'and').replace(/\s+/g, ' ').trim();

/**
 * B.Tech students of an official report, split by the college's list of circuital departments.
 * Null when the report has no department table, as with NIRF forms.
 */
export function officialGroups(report, circuital) {
  const courses = report?.courses?.filter((c) => c.programme === 'B.Tech') ?? [];
  if (!courses.length) return null;
  const known = new Set(circuital.map(key));
  const total = (list) => {
    const placed = list.reduce((n, c) => n + c.placed, 0);
    const participated = list.reduce((n, c) => n + c.participated, 0);
    return { placed, participated, percentage: participated ? Math.round((placed / participated) * 1000) / 10 : null };
  };
  return { circuital: total(courses.filter((c) => known.has(key(c.name)))), nonCircuital: total(courses.filter((c) => !known.has(key(c.name)))) };
}
