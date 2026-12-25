/**
 * Reads the placement tables of a NIRF form: the "Submitted Institute Data" PDF that colleges publish
 * on their own websites for the government's NIRF ranking. Input is the text from `pdftotext -raw`.
 * Every table is checked, and one that does not add up is reported instead of being guessed at.
 */
const NUMBERS = {
  zero: 0, nil: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const UNITS = { hundred: 100, thousand: 1e3, lakh: 1e5, crore: 1e7 };
const FILLER = /^(rs|inr|rupees|only|and|in|per|annum|amount|the|of|indian|lpa|pa|paisa|nly)$/;
const TENS = Object.keys(NUMBERS).filter((word) => NUMBERS[word] >= 20).join('|');

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = above;
    }
  }
  return row[b.length];
}

/** The word meant by a misspelling such as "Tewnty", or null when it could be more than one. */
function spelling(word) {
  const known = [...Object.keys(NUMBERS), ...Object.keys(UNITS), 'rupees'];
  if (known.includes(word)) return word;
  if (word.length < 4) return null;
  const [best, next] = known.map((k) => [distance(word, k), k]).sort((a, b) => a[0] - b[0]);
  return best[0] <= (word.length > 5 ? 2 : 1) && next[0] > best[0] ? best[1] : null;
}

/** "Five Lakh Twenty Two Thousand" gives 522000. Null when any word is unclear. */
export function amountInWords(text) {
  const words = text.toLowerCase()
    .replace(/la(kh|k|c)+h?s*h?s?|lcc\b/g, ' lakh ').replace(/thousands?/g, ' thousand ').replace(/[^a-z]+/g, ' ')
    .replace(new RegExp(`\\b(${TENS})(?=(one|two|three|four|five|six|seven|eight|nine)\\b)`, 'g'), '$1 ')
    .split(' ').filter((word) => word && !FILLER.test(word));
  let total = 0;
  let current = 0;
  let found = false;
  for (const raw of words) {
    const word = spelling(raw);
    if (!word) return null;
    if (word === 'rupees') continue;
    if (word === 'hundred') current *= 100;
    else if (UNITS[word]) { total += current * UNITS[word]; current = 0; } else { current += NUMBERS[word]; found = true; }
  }
  return found ? total + current : null;
}

const YEAR = '\\(?(20\\d\\d)\\s?[-–\\uFFFD\\u00AD]\\s?(\\d\\d)\\)?';
// first-year batch, intake, admitted, [lateral entry batch, count], graduating year, graduated, placed, median (in words), higher studies
const ROW = new RegExp(`${YEAR} \\d+ \\d+ (?:${YEAR} \\d+ )?${YEAR} (\\d+) (\\d+) (\\d+) ?\\(([^)]*)\\) ?(\\d+)(?= |$)`, 'g');
const TABLE = /(UG|PG-Integrated|PG)(?: Program)? ?\[ ?(\d) Years? Program\(s\) ?\]: Placement (?:&|and) higher studies for previous 3 years/gi;
const LEVEL = { UG: 'Undergraduate', PG: 'Postgraduate', 'PG-INTEGRATED': 'Integrated postgraduate' };
const CATEGORIES = { E: 'Engineering programmes', O: 'All programmes', C: 'All programmes' };
const season = (end) => `${end - 1}-${String(end % 100).padStart(2, '0')}`;

/** { name, category, year, rows, problems }. Throws when the text is not a readable form. */
export function parseNirfForm(raw) {
  const whole = raw.replace(/\s+/g, ' ');
  // Some colleges join several forms (overall, engineering, law) in one file. Only the first is read, or students would be counted twice.
  const forms = [...whole.matchAll(/Institute (?:Name|ID): ?[^[\]]{0,200}?\[? ?(IR-[A-Z]-[A-Z]-\d+)/g)];
  const next = forms.find((form) => form[1] !== forms[0][1]);
  const text = next ? whole.slice(0, next.index) : whole;
  const institute = text.match(/Institute Name: ?(.+?) ?\[ ?IR-([A-Z])-[A-Z]-\d+ ?\]/) ?? text.match(/Institute ID: ?()IR-([A-Z])-[A-Z]-\d+/);
  if (!institute) throw new Error('This is not a NIRF form, or its text could not be read');
  const tables = [...text.matchAll(TABLE)];
  if (!tables.length) throw new Error('The form has no placement tables');
  // Some forms leave out the "NIRF'2026'" line. The newest graduating year is always two years earlier.
  const printed = text.match(/NIRF ?['’] ?(20\d\d)/)?.[1];
  const year = printed ? Number(printed) : Math.max(0, ...[...text.matchAll(ROW)].map((m) => Number(m[5]) + 1)) + 1;
  const rows = [];
  const problems = [];
  tables.forEach((table, index) => {
    const level = LEVEL[table[1].toUpperCase()];
    const length = Number(table[2]);
    const name = `${level}, ${length} ${length === 1 ? 'year' : 'years'}`;
    const body = text.slice(table.index + table[0].length, tables[index + 1]?.index ?? table.index + 3500).split(/UG3 ?UG4|Ph\.? ?D Student Details|Financial Resources/)[0];
    const found = [...body.matchAll(ROW)].map((m) => ({
      programme: name, joined: Number(m[1]), end: Number(m[5]) + 1, endLabel: Number(m[6]),
      graduated: Number(m[7]), placed: Number(m[8]), salary: Number(m[9]), words: m[10].trim(), higherStudies: Number(m[11]),
    }));
    const wrong = tables.findIndex((t) => t[1].toUpperCase() === table[1].toUpperCase() && t[2] === table[2]) < index ? 'the programme appears twice'
      : found.length !== 3 ? `${found.length} of 3 years could be read`
      : found.some((r, i) => r.endLabel !== r.end % 100 || r.end - r.joined !== length || r.end !== year - 3 + i) ? 'the years do not fit the course length'
        : found.some((r) => r.placed + r.higherStudies > r.graduated) ? 'more students are counted than graduated' : null;
    if (wrong) { problems.push(`${name}: ${wrong}`); return; }
    for (const { joined, end, endLabel, salary, words, ...row } of found) {
      const agrees = row.placed > 0 && salary > 0 && amountInWords(words) === salary;
      rows.push({ ...row, placementYear: season(end), medianCtc: agrees ? Math.round(salary / 1e3) / 100 : null, salaryUnclear: row.placed > 0 && !agrees });
    }
  });
  return { name: institute[1].trim(), category: institute[2], year, rows, problems };
}

const share = (placed, of) => Math.round((placed / of) * 10000) / 100;

/** Yearly reports from one college's forms ({ ...parsed, sourceUrl }). The newest form wins for each year. */
export function reportsFromForms(forms) {
  const usable = forms.filter((f) => CATEGORIES[f.category] && f.rows.length).sort((a, b) => b.year - a.year || (a.category === 'E') - (b.category === 'E'));
  if (!usable.length) return [];
  const { category } = usable[0];
  const reports = new Map();
  for (const form of usable.filter((f) => f.category === category)) {
    for (const placementYear of new Set(form.rows.map((r) => r.placementYear))) {
      if (reports.has(placementYear)) continue;
      const rows = form.rows.filter((r) => r.placementYear === placementYear && r.graduated > 0);
      if (!rows.length) continue;
      const total = (key) => rows.reduce((sum, row) => sum + row[key], 0);
      reports.set(placementYear, {
        placementYear, kind: 'nirf', scope: CATEGORIES[category], sourceUrl: form.sourceUrl,
        totals: { placed: total('placed'), graduated: total('graduated'), higherStudies: total('higherStudies'), percentage: share(total('placed'), total('graduated')) },
        programmes: rows.map(({ programme, placed, graduated, higherStudies, medianCtc }) => ({ name: programme, placed, graduated, higherStudies, percentage: share(placed, graduated), medianCtc })),
        notes: rows.filter((r) => r.salaryUnclear).map((r) => `${r.programme}: the median salary is left out because the form’s figure and its wording do not clearly match.`),
      });
    }
  }
  return [...reports.values()].sort((a, b) => b.placementYear.localeCompare(a.placementYear));
}
