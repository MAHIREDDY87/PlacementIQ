import { lpa, percent } from './format.js';

/** Measures compared across seasons, used by the dashboard and the history page. */
export const SEASON_METRICS = [
  { key: 'companiesVisited', label: 'Companies visited' },
  { key: 'uniqueStudentsPlaced', label: 'Students placed' },
  { key: 'placementPercentage', label: 'Placement percentage', format: (v) => percent(v) },
  { key: 'averagePackage', label: 'Average package, LPA' },
];

export const HISTORY_ROWS = [
  { key: 'companiesVisited', label: 'Companies visited' },
  { key: 'companiesCompleted', label: 'Companies completed hiring' },
  { key: 'rolesOffered', label: 'Unique job roles offered' },
  { key: 'uniqueStudentsPlaced', label: 'Unique students placed' },
  { key: 'totalOffers', label: 'Total verified offers' },
  { key: 'placementPercentage', label: 'Placement percentage', format: percent, points: true },
  { key: 'highestPackage', label: 'Highest package', format: lpa },
  { key: 'averagePackage', label: 'Average package, per offer', format: lpa },
  { key: 'medianPackage', label: 'Median package, per offer', format: lpa },
];
