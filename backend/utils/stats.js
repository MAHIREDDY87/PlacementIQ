export const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
};

export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Highest, average, median and lowest of a list of packages; all null when there is no data. */
export function salaryStats(packages) {
  if (!packages.length) return { highest: null, average: null, median: null, lowest: null, count: 0 };
  return {
    highest: packages.reduce((a, b) => Math.max(a, b)),
    average: round(packages.reduce((a, b) => a + b, 0) / packages.length),
    median: round(median(packages)),
    lowest: packages.reduce((a, b) => Math.min(a, b)),
    count: packages.length,
  };
}

/** null means "cannot be calculated", which the UI shows as unavailable instead of 0%. */
export function percentage(part, whole) {
  if (whole === null || whole === undefined || whole <= 0 || part > whole) return null;
  return round((part / whole) * 100);
}
