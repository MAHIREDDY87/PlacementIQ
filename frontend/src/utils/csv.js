/** Splits CSV or text copied from a spreadsheet (tab separated) into rows, honouring quotes. */
export function parseSheet(text) {
  const source = text.replace(/^\uFEFF/, '');
  const separator = source.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell.trim());
    rows.push(row);
    row = [];
    cell = '';
  };
  for (let i = 0; i < source.length; i += 1) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === separator) { row.push(cell.trim()); cell = ''; } else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) endRow();
  return rows;
}

// Headings people commonly use, so a sheet rarely needs renaming.
const HEADINGS = {
  company: ['company', 'company name', 'organisation', 'organization', 'employer'],
  jobTitle: ['job title', 'job profile', 'profile', 'designation', 'position', 'title'],
  role: ['role', 'job role', 'standard role'],
  package: ['package', 'package lpa', 'ctc', 'ctc lpa', 'ctc in lpa'],
  visitDate: ['visit date', 'date', 'drive date', 'date of visit'],
  status: ['status', 'recruitment status', 'drive status'],
  companyType: ['company type', 'type'],
  branches: ['eligible branches', 'branches', 'branch', 'eligible departments', 'departments', 'eligible courses'],
  cgpa: ['cgpa', 'minimum cgpa', 'min cgpa', 'cgpa cutoff', 'cutoff', 'cut off', 'cutoff cgpa'],
  tenth: ['10th', 'class 10', 'minimum 10th', '10th percentage', 'x'],
  twelfth: ['12th', 'class 12', 'minimum 12th', '12th percentage', 'xii'],
  backlogs: ['backlogs', 'backlogs allowed', 'active backlogs', 'active backlogs allowed'],
  deadline: ['deadline', 'apply by', 'application deadline', 'last date', 'last date to apply'],
  jobType: ['job type', 'opportunity type', 'employment type'],
  skills: ['skills', 'required skills'],
  description: ['description', 'job description', 'jd'],
  location: ['location', 'job location', 'city'],
};
const key = (heading) => heading.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Turns a sheet with a heading row into import rows. Returns { rows, columns, ignored, problem }. */
export function readCompanySheet(text) {
  const [headings = [], ...body] = parseSheet(text).map((cells, i) => Object.assign(cells, { line: i + 1 })).filter((cells) => cells.some(Boolean));
  const fields = headings.map((h) => Object.keys(HEADINGS).find((field) => HEADINGS[field].includes(key(h))));
  const repeated = fields.find((f, i) => f && fields.indexOf(f) !== i);
  const result = { rows: [], columns: fields.filter(Boolean), ignored: headings.filter((h, i) => h && !fields[i]) };
  if (!fields.includes('company')) return { ...result, problem: 'The first row needs headings, including one called Company.' };
  if (repeated) return { ...result, problem: `Two columns were both read as "${headings[fields.indexOf(repeated)]}". Remove or rename one.` };
  if (!body.length) return { ...result, problem: 'There are no rows below the headings.' };
  result.rows = body.map((cells) => ({ line: cells.line, ...Object.fromEntries(fields.flatMap((f, i) => (f ? [[f, cells[i] ?? '']] : []))) }));
  return result;
}
