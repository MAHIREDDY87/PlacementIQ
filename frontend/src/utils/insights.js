import { lpa, number } from './format.js';

export const UNAVAILABLE = 'Data unavailable';

/** What each figure is called, how it is counted, and which records are behind it. */
export const FIGURES = {
  companiesVisited: { label: 'Companies visited', help: 'Companies whose drive has started, from registration opening onwards, by visit date. Each company counts once, even if it hires several departments.', records: { metric: 'companies' } },
  companiesRecruiting: { label: 'Actively recruiting', help: 'Visiting companies with at least one opening recorded. The rest visited, but no job has been recorded for them.', records: { metric: 'companies', withJobs: 'yes' } },
  openings: { label: 'Openings', help: 'Different jobs brought by visiting companies. One job open to many departments is one opening.', records: { metric: 'openings' } },
  selections: { label: 'Selections', help: 'Verified offers that were not withdrawn, by selection date. A student with two offers counts twice. For companies without student records here, their published result total is used.', records: { metric: 'selections' } },
  studentsSelected: { label: 'Students selected', help: 'Each student counts once, however many offers they have. Known only where offers are recorded student by student.', records: { metric: 'selections', basis: 'offers' } },
  acceptedOffers: { label: 'Accepted offers', help: 'Verified offers the student accepted or joined.', records: { metric: 'selections', offerStatus: 'Taken' } },
  circuitalSelections: { label: 'Circuital selections', help: 'Selections of students in departments your college lists as circuital.', records: { metric: 'selections', category: 'circuital' } },
  nonCircuitalSelections: { label: 'Non-circuital selections', help: 'Selections of students in all other departments.', records: { metric: 'selections', category: 'nonCircuital' } },
  highestPackage: { label: 'Highest package', money: true, help: 'The largest verified offer, or the highest a company reported in its published result.', records: { metric: 'packages' } },
  averagePackage: { label: 'Average package', money: true, help: 'All verified offers added up and divided by their number. Withdrawn offers are left out.', records: { metric: 'packages' } },
  medianPackage: { label: 'Median package', money: true, help: 'The middle offer when all are put in order. A few very high offers do not move it.', records: { metric: 'packages' } },
  lowestPackage: { label: 'Lowest package', money: true, help: 'The smallest verified offer.', records: { metric: 'packages' } },
};

export const formatOf = (key) => (FIGURES[key].money ? (v) => lpa(v, UNAVAILABLE) : (v) => number(v, UNAVAILABLE));
/** Short enough for a label above a bar. */
export const shortFormatOf = (key) => (v) => (v === null || v === undefined ? '' : number(v, ''));

export function recordsLink(filters) {
  const known = Object.entries(filters).filter(([, v]) => v);
  return `/records?${new URLSearchParams(known)}`;
}

/** Items for StatGroup, each linked to the records it was counted from. */
export const figureItems = (figures, keys, filters = {}) => keys.map((key) => {
  const { label, help, records, money } = FIGURES[key];
  const value = figures?.[key] ?? null;
  const hidden = money && figures?.packagesHidden;
  const hint = hidden ? 'Fewer than 3 offers, so packages are not shown'
    : money && key !== 'highestPackage' && value !== null ? `From ${number(figures.packagesFrom)} ${figures.packagesFrom === 1 ? 'offer' : 'offers'}`
      : key === 'openings' && figures?.positions ? `${number(figures.positions)} positions stated for ${number(figures.openingsWithPositions)}`
        : key === 'selections' && figures?.selectionsFromResults ? `${number(figures.selectionsFromResults)} from published totals` : undefined;
  return { label, help, value: hidden ? 'Not shown' : formatOf(key)(value), unavailable: value === null, hint, to: recordsLink({ ...filters, ...records }) };
});

export const CATEGORY = { circuital: 'Circuital', nonCircuital: 'Non-circuital' };
/** Months in the order of a season that starts in the month `first` ("07"). */
export const slotOrder = (first) => (a, b) => ((Number(a) - Number(first) + 12) % 12) - ((Number(b) - Number(first) + 12) % 12);
