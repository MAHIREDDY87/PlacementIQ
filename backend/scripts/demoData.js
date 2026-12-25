/* Fictional companies and invented figures. Nothing here describes a real employer or college. */

export const ROLES = [
  ['Software Development Engineer', 'Software Engineering', ['SDE', 'SDE 1', 'Software Developer'], ['Data structures', 'Algorithms', 'System design']],
  ['Software Engineer', 'Software Engineering', ['SWE', 'Member of Technical Staff'], ['Programming', 'Problem solving', 'Git']],
  ['Frontend Developer', 'Frontend Development', ['Front End Engineer', 'UI Developer'], ['JavaScript', 'React', 'CSS']],
  ['Backend Developer', 'Backend Development', ['Back End Engineer', 'API Developer'], ['Node.js', 'Databases', 'REST APIs']],
  ['Full Stack Developer', 'Full Stack Development', ['Full Stack Engineer'], ['JavaScript', 'React', 'Node.js']],
  ['Android Developer', 'Mobile Development', ['Android Engineer'], ['Kotlin', 'Android SDK']],
  ['iOS Developer', 'Mobile Development', ['iOS Engineer'], ['Swift', 'UIKit']],
  ['DevOps Engineer', 'DevOps', ['Site Reliability Engineer', 'SRE'], ['Linux', 'CI/CD', 'Containers']],
  ['Cloud Engineer', 'Cloud Engineering', ['Cloud Associate'], ['AWS', 'Networking', 'Linux']],
  ['Data Analyst', 'Data Analytics', ['Analytics Associate'], ['SQL', 'Excel', 'Statistics']],
  ['Data Scientist', 'Data Science', ['Applied Scientist'], ['Python', 'Machine learning', 'Statistics']],
  ['Machine Learning Engineer', 'Machine Learning and AI', ['ML Engineer', 'MLE'], ['Python', 'PyTorch', 'MLOps']],
  ['AI Engineer', 'Machine Learning and AI', ['GenAI Engineer'], ['Python', 'LLMs', 'APIs']],
  ['Cybersecurity Engineer', 'Cybersecurity', ['Security Engineer'], ['Network security', 'Cryptography']],
  ['QA Engineer', 'Quality Assurance', ['SDET', 'Test Engineer'], ['Test automation', 'Selenium']],
  ['Embedded Systems Engineer', 'Embedded Systems', ['Firmware Engineer'], ['C', 'Microcontrollers', 'RTOS']],
  ['VLSI Engineer', 'VLSI', ['Physical Design Engineer'], ['Verilog', 'Digital design']],
  ['Business Analyst', 'Business Analysis', ['BA'], ['Communication', 'SQL', 'Requirements analysis']],
  ['Product Manager', 'Product Management', ['Associate Product Manager', 'APM'], ['Product sense', 'Communication']],
  ['System Engineer', 'Systems Engineering', ['Systems Engineer Trainee'], ['Operating systems', 'Networking']],
];

const CS = ['Computer Science and Engineering'];
const CIRCUIT = [...CS, 'Electronics and Communication Engineering', 'Electrical Engineering'];
const HARDWARE = ['Electronics and Communication Engineering', 'Electrical Engineering'];
const ALL = [];

/* name, type, location, [[role, job title, package, branches, typical number selected]] */
export const COMPANIES = [
  ['Aurelix Cloud', 'Product-based', 'Bengaluru', [['Software Development Engineer', 'SDE 1', 32, CIRCUIT, 7], ['Cloud Engineer', 'Cloud Support Engineer', 21, CIRCUIT, 4], ['Data Analyst', 'Business Data Analyst', 18, ALL, 2]]],
  ['Nimbuscale', 'Product-based', 'Hyderabad', [['Software Development Engineer', 'Software Development Engineer', 38, CS, 5], ['Data Scientist', 'Applied Scientist', 35, CIRCUIT, 2]]],
  ['Vantor Labs', 'Startup', 'Bengaluru', [['Frontend Developer', 'UI Engineer', 16, CIRCUIT, 3], ['Backend Developer', 'API Engineer', 18, CIRCUIT, 3]]],
  ['Harborline Services', 'Service-based', 'Pune', [['System Engineer', 'Systems Engineer Trainee', 4.5, ALL, 14], ['Software Engineer', 'Associate Software Engineer', 7, ALL, 9]]],
  ['Orchid Analytics', 'Product-based', 'Gurugram', [['Data Analyst', 'Decision Analyst', 14, ALL, 5], ['Data Scientist', 'Data Scientist', 22, CIRCUIT, 2]]],
  ['Kestrel Semiconductors', 'Product-based', 'Noida', [['VLSI Engineer', 'Physical Design Engineer', 20, HARDWARE, 5], ['Embedded Systems Engineer', 'Firmware Engineer', 17, HARDWARE, 4]]],
  ['Bluefern Pay', 'Startup', 'Mumbai', [['Backend Developer', 'Payments Engineer', 24, CS, 3], ['Software Development Engineer', 'Platform SDE', 26, CS, 2], ['Software Development Engineer', 'Risk Systems SDE', 27, CS, 1]]],
  ['Meridian Consulting Group', 'Service-based', 'Gurugram', [['Business Analyst', 'Analyst', 12, ALL, 8], ['Software Engineer', 'Technology Analyst', 11, ALL, 5]]],
  ['Quillstack', 'Startup', 'Remote', [['Full Stack Developer', 'Product Engineer', 19, CIRCUIT, 3], ['Frontend Developer', 'Frontend Developer', 15, CIRCUIT, 2]]],
  ['Terragrid Infrastructure', 'Other', 'Kolkata', [['System Engineer', 'Site Systems Engineer', 9, ['Civil Engineering', 'Mechanical Engineering', 'Mining Engineering'], 9], ['Business Analyst', 'Project Analyst', 8, ALL, 4]]],
  ['Lumora Health Tech', 'Product-based', 'Chennai', [['Machine Learning Engineer', 'ML Engineer', 25, CIRCUIT, 2], ['Backend Developer', 'Backend Engineer', 17, CIRCUIT, 3], ['QA Engineer', 'SDET', 12, CIRCUIT, 2]]],
  ['Copperleaf Systems', 'Service-based', 'Chennai', [['Software Engineer', 'Graduate Engineer Trainee', 6.5, ALL, 12], ['DevOps Engineer', 'Cloud Operations Engineer', 9, CIRCUIT, 3]]],
  ['Sentra Shield', 'Product-based', 'Hyderabad', [['Cybersecurity Engineer', 'Security Engineer', 21, CIRCUIT, 3], ['Software Development Engineer', 'SDE Security Platform', 23, CS, 2]]],
  ['Pixelwharf', 'Startup', 'Bengaluru', [['Android Developer', 'Android Engineer', 18, CIRCUIT, 2], ['iOS Developer', 'iOS Engineer', 18, CIRCUIT, 1], ['Frontend Developer', 'Web Engineer', 17, CIRCUIT, 2]]],
  ['Novacrest Mobility', 'Product-based', 'Pune', [['Embedded Systems Engineer', 'Vehicle Software Engineer', 15, [...HARDWARE, 'Mechanical Engineering'], 5], ['Data Analyst', 'Telemetry Analyst', 11, ALL, 3]]],
  ['Inkwell AI', 'Startup', 'Bengaluru', [['AI Engineer', 'GenAI Engineer', 30, CS, 2], ['Machine Learning Engineer', 'ML Platform Engineer', 31, CS, 1]]],
  ['Deepcore Minerals', 'Other', 'Dhanbad', [['System Engineer', 'Mine Systems Engineer', 10, ['Mining Engineering', 'Mechanical Engineering', 'Civil Engineering', 'Electrical Engineering'], 10], ['Data Analyst', 'Operations Analyst', 9.5, ALL, 3]]],
  ['Tidewater Retail Tech', 'Product-based', 'Bengaluru', [['Product Manager', 'Associate Product Manager', 24, ALL, 2], ['Software Development Engineer', 'SDE', 28, CIRCUIT, 4], ['Backend Developer', 'Backend Developer', 22, CIRCUIT, 2]]],
];

/* Status of each company above, per season. null means it did not take part. */
const C = 'Completed';
export const SEASONS = [
  { name: '2024-25', growth: 0.86, statuses: [C, null, C, C, C, C, null, C, null, C, null, C, null, C, C, null, C, null] },
  { name: '2025-26', growth: 0.94, statuses: [C, C, C, C, C, C, C, C, null, C, C, C, 'Cancelled', C, C, null, C, C] },
  {
    name: '2026-27', growth: 1,
    statuses: [C, C, C, C, C, C, C, C, 'Results Pending', C, 'Results Pending', 'In Progress', 'In Progress', 'Registration Open', C, 'Upcoming', 'Upcoming', 'Cancelled'],
  },
];

export const DEPARTMENT_SIZES = {
  'Computer Science and Engineering': 46,
  'Electronics and Communication Engineering': 34,
  'Electrical Engineering': 28,
  'Mechanical Engineering': 30,
  'Civil Engineering': 22,
  'Mining Engineering': 24,
  Other: 16,
};
