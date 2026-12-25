export const ROLES = { ADMIN: 'admin', STUDENT: 'student' };

export const DEPARTMENTS = [
  'Computer Science and Engineering',
  'Electronics and Communication Engineering',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Mining Engineering',
  'Other',
];

export const COMPANY_TYPES = ['Product-based', 'Service-based', 'Startup', 'Other'];
export const DRIVE_TYPES = ['On-campus', 'Off-campus', 'Pool campus', 'Virtual'];

export const RECRUITMENT_STATUSES = [
  'Upcoming',
  'Registration Open',
  'In Progress',
  'Results Pending',
  'Completed',
  'Cancelled',
];

/** Statuses that mean the company has actually arrived. Never inferred from the visit date. */
export const VISITED_STATUSES = ['Registration Open', 'In Progress', 'Results Pending', 'Completed'];
export const HIRING_STATUSES = ['Registration Open', 'In Progress'];

export const RESULT_STATUSES = ['Draft', 'Verified', 'Published'];

export const OFFER_STATUSES = ['Selected', 'Offer Received', 'Accepted', 'Declined', 'Withdrawn'];
export const VERIFICATION_STATUSES = ['Pending', 'Verified', 'Rejected'];

/**
 * Offer statuses that count towards "total offers" and "students placed" once verified.
 * The product definition is "every verified offer", so all statuses are included.
 * Remove 'Withdrawn' here if the placement cell decides rescinded offers should not count.
 */
export const COUNTED_OFFER_STATUSES = [...OFFER_STATUSES];

export const SUBMISSION_STATUSES = ['Pending', 'Approved', 'Rejected'];

export const SEASON_PATTERN = /^\d{4}-\d{2}$/;
