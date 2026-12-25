const locale = 'en-IN';
const missing = (v) => v === null || v === undefined;

export const NOT_AVAILABLE = 'Not available';
export const number = (v, fallback = NOT_AVAILABLE) => (missing(v) ? fallback : v.toLocaleString(locale));
export const lpa = (v, fallback = NOT_AVAILABLE) => (missing(v) ? fallback : `₹${v.toLocaleString(locale, { maximumFractionDigits: 2 })} LPA`);
export const percent = (v, fallback = NOT_AVAILABLE) => (missing(v) ? fallback : `${v.toLocaleString(locale, { maximumFractionDigits: 1 })}%`);

// Dates are stored as UTC days, so they are shown in UTC to avoid shifting by one.
export const date = (v, fallback = 'Not set') =>
  v ? new Date(v).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : fallback;
export const dateTime = (v) => new Date(v).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
export const dateInput = (v) => (v ? new Date(v).toISOString().slice(0, 10) : '');
export const month = (v) => new Date(`${v}-01T00:00:00Z`).toLocaleDateString(locale, { month: 'short', year: '2-digit', timeZone: 'UTC' });
export const plural = (n, one, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;

const SHORT_DEPARTMENTS = {
  'Computer Science and Engineering': 'Computer Science',
  'Electronics and Communication Engineering': 'Electronics',
};
export const shortDepartment = (d) => SHORT_DEPARTMENTS[d] ?? d?.replace(/ Engineering$/, '');
/** Departments with an eligible count or a verified offer. The rest have nothing to show. */
export const isActiveDepartment = (d) => d.eligibleStudents !== null || d.totalOffers > 0;
export const branches = (list) => (list?.length ? list.map(shortDepartment).join(', ') : 'All departments');
