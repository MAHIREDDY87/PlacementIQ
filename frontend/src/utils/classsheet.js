/** Reads the overall score from a class 10 or class 12 marksheet. Only what is printed clearly is used, never a guess. */
const round = (n) => Math.round(n * 100) / 100;
const byMarks = (obtained, total) => (total >= 100 && total <= 2000 && total % 10 === 0 && obtained <= total && obtained >= total * 0.3
  ? { scoreType: 'Marks', obtained, total, percentage: round((obtained / total) * 100) } : null);

const TOTAL = /\b(grand\s+total|total\s+marks|marks\s+(?:obtained|secured)|aggregate(?:\s+marks)?|total)\b/i;
const numbers = (text) => [...text.matchAll(/(?<![\d.])\d+(?:\.\d+)?(?![\d.])/g)].map((m) => Number(m[0]));

function fromTotal(rows) {
  const maximum = rows.map((t) => /\bmax(?:imum)?\.?\s+marks\s*[:=-]?\s*(\d{3,4})\b/i.exec(t)).find(Boolean);
  const found = [];
  rows.forEach((text) => {
    const at = TOTAL.exec(text);
    if (!at) return;
    const rest = text.slice(at.index + at[0].length);
    const pair = /(\d+(?:\.\d+)?)\s*(?:\/|out\s+of)\s*(\d{3,4})\b/i.exec(rest);
    const [a, b, ...more] = numbers(rest);
    const read = pair ? byMarks(Number(pair[1]), Number(pair[2]))
      : b !== undefined && !more.length ? byMarks(Math.min(a, b), Math.max(a, b))
        : a !== undefined && b === undefined && maximum ? byMarks(a, Number(maximum[1])) : null;
    // One subject's total is out of 100. The whole sheet's is out of more.
    if (read && read.total >= 300) found.push({ ...read, isGrand: /grand|aggregate/i.test(at[0]) });
  });
  const best = found.find((f) => f.isGrand) ?? found.sort((a, b) => b.total - a.total)[0];
  if (!best) return null;
  const { isGrand, ...score } = best;
  return score;
}

/** CBSE prints no total: "301 ENGLISH CORE 075 020 095 NINETY FIVE A1". With five subjects there is only one way to add them. */
function fromSubjects(rows) {
  const totals = rows.map((text) => /^\d{3}\s+[A-Z][A-Z .,&()/-]*?\s+(\d{2,3})\s+(\d{2,3})\s+(\d{2,3})\b/i.exec(text)).filter((m) => m && Number(m[1]) + Number(m[2]) === Number(m[3]) && Number(m[3]) <= 100).map((m) => Number(m[3]));
  return totals.length === 5 ? byMarks(totals.reduce((sum, n) => sum + n, 0), 500) : null;
}

function fromPercentage(rows) {
  for (const text of rows) {
    const m = /\bpercent(?:age)?(?:\s+of\s+marks)?(?:\s+(?:obtained|secured))?\s*(?:\(\s*%\s*\))?\s*[:=-]?\s*(\d{2,3}(?:\.\d+)?)(?![\d.])/i.exec(text);
    if (m && Number(m[1]) >= 30 && Number(m[1]) <= 100) return { scoreType: 'Percentage', obtained: null, total: null, percentage: round(Number(m[1])) };
  }
  return null;
}

/** CBSE's own rule is CGPA x 9.5. Other boards differ, so their percentage is left to the student. */
function fromCgpa(rows) {
  const isCbse = rows.some((t) => /central board of secondary education|\bCBSE\b/i.test(t));
  const m = isCbse && rows.map((t) => /(?:\bC\.?G\.?P\.?A\.?|cumulative\s+grade\s+point\s+average)\s*(?:\(\s*C\.?G\.?P\.?A\.?\s*\))?\s*[:=-]?\s*(10(?:\.0+)?|\d(?:\.\d+)?)(?![\d.])/i.exec(t)).find(Boolean);
  return m && Number(m[1]) >= 3 ? { scoreType: 'CGPA', obtained: Number(m[1]), total: 10, percentage: round(Number(m[1]) * 9.5) } : null;
}

const DIGITS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
/** "SIX ZERO ZERO" is 600. Boards print the total in words as well, which shows whether a scan was read correctly. */
const spelled = (text) => {
  const m = new RegExp(`\\b(?:${DIGITS.join('|')})(?:\\s+(?:${DIGITS.join('|')})){1,3}\\b`, 'i').exec(text);
  return m ? Number(m[0].toUpperCase().split(/\s+/).map((w) => DIGITS.indexOf(w)).join('')) : null;
};
const plain = (text, from, to) => text.split(' ').filter((t) => /^\d{2,4}$/.test(t)).map(Number).filter((n) => n >= from && n <= to);
const has = (rows, pattern) => rows.some((t) => pattern.test(t));

/** A total with no maximum beside it. It is used when the subjects add up to it, or when its words agree and the board's maximum is known. */
function fromLoneTotal(rows) {
  const at = rows.findLastIndex((t) => /\b(grand\s+)?total\b/i.test(t));
  if (at < 0) return null;
  const near = rows.slice(Math.max(0, at - 1), at + 2);
  const totals = near.flatMap((t) => plain(t, 100, 2000));
  const words = near.map(spelled).find((n) => n >= 100) ?? null;
  const start = rows.findIndex((t) => /\bsubjects?\b/i.test(t));
  // A mark may be misread in figures or in words, never mind which: the right ones add up to the total.
  const marks = start < 0 || start > at ? [] : rows.slice(start + 1, at).map((t) => [...new Set([...plain(t, 10, 100), spelled(t)])].filter((n) => n >= 10 && n <= 100)).filter((options) => options.length);
  if (marks.length >= 5 && marks.length <= 7) {
    const sums = marks.reduce((all, options) => new Set([...all].flatMap((sum) => options.map((n) => sum + n))), new Set([0]));
    const total = [words, ...totals].find((n) => sums.has(n));
    if (total) return byMarks(total, marks.length * 100);
  }
  if (!has(rows, /andhra\s+pradesh|telangana/i)) return null;
  const maximum = has(rows, /intermediate\s+education/i) ? 1000 : has(rows, /secondary\s+(education|school)/i) ? 600 : null;
  return maximum && words !== null && totals.includes(words) ? byMarks(words, maximum) : null;
}

const STATES = ['Andhra Pradesh', 'Telangana', 'Tamil Nadu', 'Kerala', 'Karnataka', 'Maharashtra', 'Goa', 'Gujarat', 'Rajasthan', 'Madhya Pradesh', 'Uttar Pradesh', 'Uttarakhand', 'Bihar', 'Jharkhand', 'Odisha', 'West Bengal', 'Chhattisgarh', 'Assam', 'Punjab', 'Haryana', 'Himachal Pradesh', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Tripura'];
const BOARDS = [
  [/central\s+board\s+of\s+secondary/i, 'Central Board of Secondary Education'], [/council\s+for\s+the\s+indian\s+school/i, 'Council for the Indian School Certificate Examinations'],
  [/national\s+institute\s+of\s+open/i, 'National Institute of Open Schooling'], [/board\s+of\s+intermediate/i, 'Board of Intermediate Education', true],
  [/board\s+of\s+secondary\s+(?:and|&)\s+higher/i, 'Board of Secondary and Higher Secondary Education', true], [/board\s+of\s+higher\s+secondary/i, 'Board of Higher Secondary Education', true],
  [/board\s+of\s+secondary/i, 'Board of Secondary Education', true], [/board\s+of\s+school\s+education/i, 'Board of School Education', true], [/school\s+examination\s+board/i, 'School Examination Board', true],
];
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const SCHOOL = /\b(school|college|vidyalaya|vidyalayam|vidyapeeth|academy|gurukul\w*|H\.?\s?S\.?)(?=[\s,.)]|$)/i;
const NOT_SCHOOL = /certificate|examination|\bboard\b|secretary|education|stamp|master|principal|father|mother|signature|leaving|code/i;

/** The board, the school and the year of the exam, as far as they are printed. */
function detailsOf(rows, level) {
  const known = BOARDS.find(([pattern]) => has(rows, pattern));
  const state = STATES.find((s) => has(rows, new RegExp(`\\b${s.replace(' ', '\\s*')}\\b`, 'i')));
  const labelled = rows.map((t) => /\b(?:belonging\s+to|name\s+of\s+the\s+(?:school|college|institution)|(?:school|college|institution)(?:'s)?\s+name|school|college)\s*:?-?\s+(?:\d{4,6}\s+)?([A-Z][A-Z0-9 .,&()'-]{7,})$/i.exec(t)?.[1]).find((t) => t && !NOT_SCHOOL.test(t));
  const school = labelled ?? rows.find((t) => SCHOOL.test(t) && !NOT_SCHOOL.test(t) && t.length >= 10 && t.length <= 120 && /^[A-Z]/i.test(t));
  const exam = rows.map((t) => (/\b(held|exam\w*|session|year|pass\w*)\b/i.test(t) ? new RegExp(`${MONTH}[\\s,.-]*((?:19|20)\\d\\d)\\b`, 'i').exec(t) ?? /\b(?:held\s+in|exam\w*|session|year)\b\D{0,25}((?:19|20)\d\d)\b/i.exec(t) : null)).find(Boolean);
  const endYear = exam ? Number(exam[1]) : null;
  const group = level === 'twelfth' ? rows.map((t) => /\b(M\.?P\.?C|Bi\.?P\.?C|M\.?E\.?C|C\.?E\.?C)\b/i.exec(t)?.[1]).find(Boolean) : null;
  return {
    ...(known && { board: known[2] && state ? `${known[1]}, ${state}` : known[1] }),
    ...(school && { institution: school.replace(/^[^A-Z]+|[^A-Z.)]+$/gi, '').slice(0, 150) }),
    // Class 12 covers two years, class 10 one.
    ...(endYear && { endYear, startYear: endYear - (level === 'twelfth' ? 2 : 1) }),
    ...(group && { branch: group.replaceAll('.', '').toUpperCase().replace('BIPC', 'BiPC') }),
  };
}

/** { score: { scoreType, obtained, total, percentage } or null, details }. The score is null when it is not printed clearly. */
export function parseClassSheet(lines, level = 'tenth') {
  const rows = lines.map((cells) => cells.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim());
  return { score: fromTotal(rows) ?? fromPercentage(rows) ?? fromSubjects(rows) ?? fromLoneTotal(rows) ?? fromCgpa(rows), details: detailsOf(rows, level) };
}
