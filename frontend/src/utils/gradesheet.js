/**
 * Finds the SGPA and CGPA of each semester in the text of a grade sheet. Colleges print these differently,
 * so this only suggests numbers: the student checks them before anything is saved.
 */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const WORDS = ['FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH'];
export const MAX_SEMESTERS = 10;

function semesterOf(token) {
  if (!token) return 0;
  const text = token.text.toUpperCase();
  const named = Math.max(ROMAN.indexOf(text), WORDS.indexOf(text)) + 1;
  const value = named || Number(/^0?(\d{1,2})(ST|ND|RD|TH)?$/.exec(text)?.[1] ?? 0);
  return value <= MAX_SEMESTERS ? value : 0;
}
const isSemesterWord = (token) => /^SEM(ESTER)?$/i.test(token?.text ?? '');
const pointsOf = (token) => (/^\d{1,2}(\.\d+)?$/.test(token?.text ?? '') && Number(token.text) <= 10 ? Number(token.text) : null);
const measureOf = (token) => {
  const text = token.text.toUpperCase().replaceAll('.', '');
  if (/^(SGPA|SPI|GPA)$/.test(text)) return 'sgpa';
  return /^(CGPA|CPI|OGPA)$/.test(text) ? 'cgpa' : null;
};

/** Splits "Semester-IV", "SGPA:8.2" and "8.2/10" into words, keeping roughly where each one is on the line. */
function tokensOf(cells) {
  return cells.flatMap(({ text, x, width = 0 }) => {
    const clean = text.replace(/\/\s*10(\.0+)?(?!\d)/g, (m) => ' '.repeat(m.length));
    return [...clean.matchAll(/[^\s:;=()[\]|,/*_-]+/g)].map((m) => ({ text: m[0].replace(/\.$/, ''), x: x + (width * (m.index + m[0].length / 2)) / (text.length || 1) }));
  }).filter((t) => t.text);
}

/** Semesters named on a line: "Semester IV", "4th Semester", or "Semester I II III IV" across a table. */
function semestersIn(tokens) {
  const found = [];
  tokens.forEach((token, i) => {
    if (!isSemesterWord(token)) return;
    let next = i + 1;
    while (semesterOf(tokens[next]) && !tokens[next].text.includes('.')) {
      found.push({ semester: semesterOf(tokens[next]), x: tokens[next].x });
      next += 1;
      if (pointsOf(tokens[next]) !== null && tokens[next].text.includes('.')) break;
    }
    if (next === i + 1 && semesterOf(tokens[i - 1])) found.push({ semester: semesterOf(tokens[i - 1]), x: token.x });
  });
  return found;
}

const nearest = (list, x) => list.reduce((best, item) => (!best || Math.abs(item.x - x) < Math.abs(best.x - x) ? item : best), null);

/** `lines` is a list of lines, each a list of { text, x, width }. Returns [{ semester, sgpa, cgpa }]. */
export function parseGradesheet(lines) {
  const results = new Map();
  const loose = { sgpa: [], cgpa: [] };
  let current = [];
  let header = null;
  const put = (semester, key, value) => {
    if (!results.has(semester)) results.set(semester, { semester, sgpa: null, cgpa: null });
    // A total repeated at the end of the sheet must not replace a semester's own figure.
    results.get(semester)[key] ??= value;
  };

  for (const cells of lines) {
    const tokens = tokensOf(cells);
    const named = semestersIn(tokens);
    const labels = tokens.map((t, i) => ({ key: measureOf(t), x: t.x, i })).filter((l) => l.key);

    if (labels.length) {
      if (named.length) current = named;
      const last = labels.at(-1).i;
      const valuesAfter = (i) => { const list = []; while (pointsOf(tokens[i + 1]) !== null) { i += 1; list.push({ value: pointsOf(tokens[i]), x: tokens[i].x }); } return list; };
      if (!tokens.slice(labels[0].i).some((t) => pointsOf(t) !== null)) {
        header = Object.fromEntries(labels.map((l) => [l.key, l.x]));
        continue;
      }
      header = null;
      const counts = {};
      const read = labels.map((l) => ({ ...l, values: valuesAfter(l.i) }));
      // "SGPA CGPA 8.2 8.4": the numbers follow both names.
      const tail = valuesAfter(last);
      if (labels.length === 2 && last === labels[0].i + 1 && tail.length === 2) read.forEach((r, i) => { r.values = [tail[i]]; });
      for (const { key, values } of read) {
        if (values.length > 1) {
          values.forEach((v, i) => put(current.length === values.length ? current[i].semester : i + 1, key, v.value));
        } else if (values.length) {
          const same = read.filter((r) => r.key === key && r.values.length).length;
          const nth = counts[key] ?? 0;
          counts[key] = nth + 1;
          const target = current.length === same ? current[nth] : nearest(current, values[0].x);
          if (target) put(target.semester, key, values[0].value);
          else loose[key].push(values[0].value);
        }
      }
      continue;
    }

    if (header) {
      const numbers = tokens.map((t) => ({ value: pointsOf(t), x: t.x, t })).filter((n) => n.value !== null);
      const lead = named[0]?.semester || (numbers.length > Object.keys(header).length || !tokens[0]?.text.match(/^\d/) ? semesterOf(tokens[0]) : 0);
      const semester = lead || (current.length === 1 ? current[0].semester : 0);
      const usable = numbers.filter((n) => !(lead && (n.t === tokens[0] || (named[0] && n.x === named[0].x))));
      if (semester && usable.length >= Object.keys(header).length) {
        // One number for each heading: go by order. Otherwise by the heading each number is under.
        const columns = Object.entries(header).sort((a, b) => a[1] - b[1]);
        const picks = columns.map(([key, x], i) => [key, usable.length === columns.length ? usable[i] : nearest(usable, x)]);
        const apart = new Set(picks.map(([, p]) => p)).size === picks.length;
        if (apart && picks.every(([key, p]) => Math.abs(p.x - header[key]) < 90)) { picks.forEach(([key, p]) => put(semester, key, p.value)); continue; }
      }
    }
    if (named.length) current = named;
  }

  // No semester was named anywhere: the figures are taken in the order they appear.
  if (!results.size && loose.sgpa.length > 1) loose.sgpa.slice(0, MAX_SEMESTERS).forEach((v, i) => { put(i + 1, 'sgpa', v); if (loose.cgpa.length === loose.sgpa.length) put(i + 1, 'cgpa', loose.cgpa[i]); });
  return [...results.values()].sort((a, b) => a.semester - b.semester);
}

/** The semester a student of a four-year course is in, from the year they graduate. Odd semesters start in July. */
export function estimateSemester(graduationYear, now = new Date()) {
  if (!graduationYear) return null;
  const odd = now.getMonth() >= 6;
  const semester = 8 - (graduationYear - (odd ? now.getFullYear() + 1 : now.getFullYear())) * 2 - (odd ? 1 : 0);
  return semester >= 1 && semester <= 8 ? semester : null;
}
