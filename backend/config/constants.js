export const ROLES = { ADMIN: 'admin', STUDENT: 'student' };

/** Shown in this order in every form. Names are stored on records, so add freely but do not rename. */
export const DEPARTMENTS = [
  'Aerospace Engineering',
  'Agricultural Engineering',
  'Applied Geology',
  'Applied Geophysics',
  'Architecture and Planning',
  'Artificial Intelligence and Data Science',
  'Artificial Intelligence and Machine Learning',
  'Automobile Engineering',
  'Biomedical Engineering',
  'Biotechnology',
  'Ceramic Engineering',
  'Chemical Engineering',
  'Chemistry',
  'Civil Engineering',
  'Commerce',
  'Computer Applications (BCA and MCA)',
  'Computer Science and Business Systems',
  'Computer Science and Engineering',
  'Cyber Security',
  'Data Science',
  'Design',
  'Economics',
  'Electrical and Electronics Engineering',
  'Electrical Engineering',
  'Electronics and Communication Engineering',
  'Electronics and Instrumentation Engineering',
  'Engineering Physics',
  'Environmental Engineering',
  'Food Technology',
  'Humanities and Social Sciences',
  'Industrial and Production Engineering',
  'Information Technology',
  'Instrumentation and Control Engineering',
  'Internet of Things',
  'Law',
  'Management Studies (BBA and MBA)',
  'Manufacturing Engineering',
  'Marine Engineering',
  'Mathematics and Computing',
  'Mechanical Engineering',
  'Mechatronics Engineering',
  'Metallurgical and Materials Engineering',
  'Mineral and Metallurgical Engineering',
  'Mining Engineering',
  'Mining Machinery Engineering',
  'Naval Architecture and Ocean Engineering',
  'Petroleum Engineering',
  'Pharmacy',
  'Physics',
  'Robotics and Automation',
  'Statistics',
  'Textile Engineering',
  'Other',
];

/**
 * The usual circuital branches. Only the starting point: each college can change its own grouping,
 * and an opening's category always comes from the departments it is open to.
 */
export const DEFAULT_CIRCUITAL = [
  'Artificial Intelligence and Data Science', 'Artificial Intelligence and Machine Learning', 'Computer Applications (BCA and MCA)',
  'Computer Science and Business Systems', 'Computer Science and Engineering', 'Cyber Security', 'Data Science', 'Electrical and Electronics Engineering',
  'Electrical Engineering', 'Electronics and Communication Engineering', 'Electronics and Instrumentation Engineering', 'Information Technology',
  'Instrumentation and Control Engineering', 'Internet of Things', 'Mathematics and Computing',
];

/** Files a student can upload, and how many of each. A kind that allows one is replaced by the next upload. */
export const STUDENT_FILE_KINDS = {
  resume: { label: 'Resume', max: 5 },
  internship: { label: 'Internship', max: 10 },
  project: { label: 'Project', max: 10 },
  tenth: { label: 'Class 10 marks', max: 1 },
  twelfth: { label: 'Class 12 or diploma marks', max: 1 },
  btech: { label: 'B.Tech marks', max: 10 },
  education: { label: 'Marksheet', max: 10 },
};
/** Every student must have one of each before applying. */
export const REQUIRED_KINDS = ['resume', 'tenth', 'twelfth', 'btech'];
export const MARK_KINDS = ['tenth', 'twelfth', 'btech', 'education'];
export const EDUCATION_LEVELS = ['tenth', 'twelfth', 'other'];
export const EDUCATION_TYPES = ['Full Time', 'Part Time', 'Distance'];
export const SCORE_TYPES = ['Marks', 'Percentage', 'CGPA'];

/** Where a company record came from, and whether the placement cell has checked it. */
export const SOURCE_TYPES = ['Placement cell', 'Imported sheet', 'Official report', 'Company', 'Student report', 'Other'];
export const RECORD_VERIFICATION = ['Verified', 'Pending verification', 'Unverified'];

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

export const OFFER_STATUSES = ['Selected', 'Offer Received', 'Accepted', 'Joined', 'Declined', 'Withdrawn'];
export const VERIFICATION_STATUSES = ['Pending', 'Verified', 'Rejected'];

/**
 * Offer statuses that count towards offers, students placed and salary figures once verified.
 * A withdrawn offer no longer exists, so it lowers the counts. A declined one was still received.
 */
export const COUNTED_OFFER_STATUSES = OFFER_STATUSES.filter((status) => status !== 'Withdrawn');

export const SUBMISSION_STATUSES = ['Pending', 'Approved', 'Rejected'];

export const SEASON_PATTERN = /^\d{4}-\d{2}$/;

/** Openings and applications */
export const JOB_TYPES = ['Full time', 'Internship', 'Internship then full time'];
export const ROUND_KINDS = ['Company talk', 'Resume screening', 'Online test', 'Group discussion', 'Technical interview', 'HR interview', 'Other'];
export const APPLICATION_STAGES = ['Applied', 'In rounds', 'Selected', 'Not selected', 'Withdrawn'];
/** Students may apply before the drive has started its rounds. */
export const APPLY_STATUSES = ['Upcoming', 'Registration Open'];
export const DIFFICULTIES = ['Easy', 'Moderate', 'Hard'];
