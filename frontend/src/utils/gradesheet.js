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

// The grades a sheet can give.
const isFail = (token) => /^FF?$/.test(token.text);
const isPass = (token) => /^(EX|[OSABCDEP][+]?|AA|AB|BB|BC|CC|CD|DD)$/.test(token.text);
const NOT_A_COURSE = /\b(fail|gender|sex|name|father|section|legend|grading|grade points?)\b/i;

/** The graded courses of a line. Two semesters side by side give two of them. */
function coursesIn(tokens, text) {
  if (NOT_A_COURSE.test(text)) return [];
  const starts = tokens.flatMap((t, i) => (/^[A-Z]{2,5}\d{2,5}[A-Z]?$/.test(t.text) || (/^[A-Z]{2,5}$/.test(t.text) && /^\d{2,5}[A-Z]?$/.test(tokens[i + 1]?.text ?? '')) ? [i] : []));
  // The grade is the last one after the code: a title such as "C Programming" has a letter of its own.
  if (starts.length) {
    return starts.flatMap((start, n) => {
      const part = tokens.slice(start, starts[n + 1]);
      const grade = part.findLast((t) => isFail(t) || isPass(t));
      return grade ? [{ code: part[0].text + (/\d/.test(part[0].text) ? '' : part[1].text), failed: isFail(grade), x: grade.x }] : [];
    });
  }
  // Without a code, a failed course needs at least a name before the grade and a number, such as its credits.
  const grades = tokens.filter((t) => isFail(t) || isPass(t));
  const named = tokens.some((t) => /^[A-Za-z]{3,}$/.test(t.text)) && tokens.some((t) => /^\d/.test(t.text));
  return named && grades.length === 1 && isFail(grades[0]) && grades[0] !== tokens[0] ? [{ code: null, failed: true, x: grades[0].x }] : [];
}

/** Adds each failed course to its semester: `failed` is [still open, ever failed]. Passing it later closes it. */
function countBacklogs(courses, rowOf) {
  courses.forEach((course, i) => {
    const row = rowOf(course.semester);
    if (!row) return;
    row.failed ??= [0, 0];
    if (!course.failed) return;
    const same = (c) => course.code && c.code === course.code;
    if (courses.slice(0, i).some((c) => c.failed && same(c) && c.semester === course.semester)) return;
    row.failed[0] += courses.slice(i + 1).some((c) => !c.failed && same(c)) ? 0 : 1;
    row.failed[1] += 1;
  });
}
const finish = (rows) => rows.sort((a, b) => a.semester - b.semester)
  .map(({ failed, ...row }) => (failed ? { ...row, ongoingBacklogs: row.ongoingBacklogs ?? failed[0], totalBacklogs: row.totalBacklogs ?? failed[1] } : row));

const SESSION = /\b(monsoon|winter|autumn|spring|summer)\b/i;

/**
 * Sheets such as IIT (ISM)'s: one long table of courses, with "2023-2024 MONSOON", the SGPA and the CGPA each
 * printed once, halfway down the courses they belong to. Semesters are counted in order. A summer is part of the
 * semester before it, whose CGPA becomes the one after the summer.
 */
function parseSessions(lines, only) {
  const head = lines.map(tokensOf).find((tokens) => ['sgpa', 'cgpa'].every((key) => tokens.some((t) => measureOf(t) === key)));
  if (!head) return [];
  const columns = ['sgpa', 'cgpa'].map((key) => head.find((t) => measureOf(t) === key).x);
  // Scores may be centred under their heading or at the left edge of a wide column.
  const reach = Math.max(16, Math.abs(columns[1] - columns[0]) * 0.45);
  const rows = lines.filter((cells) => cells.length && cells[0].y !== undefined).map((cells) => ({ page: cells[0].page, y: cells[0].y, tokens: tokensOf(cells), text: cells.map((c) => c.text).join(' ') }));
  const scores = rows.flatMap((row) => {
    const pair = columns.map((x) => nearest(row.tokens.filter((t) => Math.abs(t.x - x) < reach && pointsOf(t) !== null), x));
    return pair.every(Boolean) ? [{ row, sgpa: pointsOf(pair[0]), cgpa: pointsOf(pair[1]) }] : [];
  });
  const sessions = scores.flatMap(({ row, sgpa, cgpa }) => {
    const label = rows.filter((r) => r.page === row.page && Math.abs(r.y - row.y) < 24 && SESSION.test(r.text)).sort((a, b) => Math.abs(a.y - row.y) - Math.abs(b.y - row.y))[0];
    return label ? [{ page: row.page, middle: row.y, sgpa, cgpa, isSummer: /summer/i.test(label.text) }] : [];
  });
  if (!sessions.length) return [];

  let number = 0;
  sessions.forEach((session) => { number += session.isSummer ? 0 : 1; session.semester = Math.max(1, number); });
  if (only && number === 1) sessions.forEach((session) => { session.semester = only; });

  // The scores are in the middle, so a session ends as far below them as it starts above.
  const courses = [];
  for (const page of new Set(sessions.map((s) => s.page))) {
    const here = sessions.filter((s) => s.page === page);
    let at = 0;
    let bottom = null;
    for (const row of rows.filter((r) => r.page === page)) {
      const [course] = coursesIn(row.tokens, row.text);
      if (!course) continue;
      if (bottom !== null && at < here.length - 1 && row.y < bottom - 4) { at += 1; bottom = null; }
      bottom ??= 2 * here[at].middle - row.y;
      courses.push({ ...course, semester: here[at].semester });
    }
  }
  const results = sessions.filter((s) => !s.isSummer && s.semester <= MAX_SEMESTERS).map(({ semester, sgpa, cgpa }) => ({ semester, sgpa, cgpa, ongoingBacklogs: null, totalBacklogs: null }));
  sessions.filter((s) => s.isSummer).forEach((s) => { const row = results.find((r) => r.semester === s.semester); if (row) row.cgpa = s.cgpa; });
  countBacklogs(courses, (semester) => results.find((r) => r.semester === semester));
  return finish(results);
}

const nearest = (list, x) => list.reduce((best, item) => (!best || Math.abs(item.x - x) < Math.abs(best.x - x) ? item : best), null);

/** `lines` is a list of lines, each a list of { text, x, width, y, page }. Returns
 * [{ semester, sgpa, cgpa, ongoingBacklogs, totalBacklogs }]. Backlogs are null when no graded course was seen.
 * `semester` is the one the file was attached to, for sheets that do not name it.
 */
export function parseGradesheet(lines, semester = null) {
  const sessions = parseSessions(lines, semester);
  if (sessions.length) return sessions;
  const results = new Map();
  const loose = { sgpa: [], cgpa: [] };
  const courses = [];
  let current = semester ? [{ semester, x: 0 }] : [];
  let header = null;
  const put = (n, key, value) => {
    if (!results.has(n)) results.set(n, { semester: n, sgpa: null, cgpa: null, ongoingBacklogs: null, totalBacklogs: null });
    // A total repeated at the end of the sheet must not replace a semester's own figure.
    results.get(n)[key] ??= value;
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
      const row = lead || (current.length === 1 ? current[0].semester : 0);
      const usable = numbers.filter((n) => !(lead && (n.t === tokens[0] || (named[0] && n.x === named[0].x))));
      if (row && usable.length >= Object.keys(header).length) {
        // One number for each heading: go by order. Otherwise by the heading each number is under.
        const columns = Object.entries(header).sort((a, b) => a[1] - b[1]);
        const picks = columns.map(([key, x], i) => [key, usable.length === columns.length ? usable[i] : nearest(usable, x)]);
        const apart = new Set(picks.map(([, p]) => p)).size === picks.length;
        if (apart && picks.every(([key, p]) => Math.abs(p.x - header[key]) < 90)) { picks.forEach(([key, p]) => put(row, key, p.value)); continue; }
      }
    }
    if (named.length) current = named;

    const text = cells.map((c) => c.text).join(' ');
    if (/backlogs?/i.test(text)) {
      const values = tokens.map(pointsOf).filter((v) => v !== null);
      if (values.length && values.length === current.length) values.forEach((v, i) => put(current[i].semester, /total/i.test(text) ? 'totalBacklogs' : 'ongoingBacklogs', v));
    } else if (current.length) {
      coursesIn(tokens, text).forEach((c) => courses.push({ ...c, semester: (current.findLast((s) => s.x <= c.x) ?? current[0]).semester }));
    }
  }

  countBacklogs(courses, (n) => results.get(n));

  // No semester was named anywhere: the figures are taken in the order they appear.
  if (!results.size && loose.sgpa.length > 1) loose.sgpa.slice(0, MAX_SEMESTERS).forEach((v, i) => { put(i + 1, 'sgpa', v); if (loose.cgpa.length === loose.sgpa.length) put(i + 1, 'cgpa', loose.cgpa[i]); });
  return finish([...results.values()]);
}

const DEGREES = [[/\bB\.?\s?Tech\b|Bachelor of Technology/i, 'B.Tech'], [/\bM\.?\s?Tech\b|Master of Technology/i, 'M.Tech'], [/\bB\.\s?E\b|Bachelor of Engineering/i, 'B.E.'], [/\bM\.?\s?Sc\b|Master of Science/i, 'M.Sc.'], [/\bB\.?\s?Sc\b|Bachelor of Science/i, 'B.Sc.'], [/\bMBA\b|Master of Business/i, 'MBA'], [/\bMCA\b/i, 'MCA'], [/\bBCA\b/i, 'BCA']];

/** Program, branch and roll number printed on the sheet, where they can be recognised. */
export function parseDetails(lines) {
  const details = {};
  for (const cells of lines) {
    // Words of one phrase stay together, separate columns are kept apart.
    const text = cells.reduce((all, c, i) => {
      const gap = i ? (cells[i - 1].width === undefined ? 99 : c.x - cells[i - 1].x - cells[i - 1].width) : 0;
      return all + (gap > 8 ? '   ' : gap > 1 ? ' ' : '') + c.text;
    }, '');
    details.rollNumber ??= /\b(?:roll|admission|admn|enrol?lment|registration|regn)\.?\s*(?:no|number|num)?\b[\s.:#-]*((?=[A-Z/]*\d)[A-Z0-9/]{4,20})\b/i.exec(text)?.[1].toUpperCase();
    details.program ??= DEGREES.find(([pattern]) => pattern.test(text))?.[1];
    const branch = /\b(?:branch|discipline|speciali[sz]ation|department)(?:\s*\/\s*[A-Za-z]+)?\s*(?::|\s{2,})\s*:?\s*(.+?)(?=\s{2,}|\s+(?:programme?|degree|course|semester|session|roll|admission|admn|enrol?lment|registration|name|year|batch|branch|department|discipline|date|dob)\b|$)/i.exec(text)?.[1].replace(/^department of\s+/i, '').trim();
    if (branch && /[A-Za-z]{2,}/.test(branch) && branch.length <= 100 && !/^(semester|roll|name|session|year|program|course|cgpa|sgpa|admission)/i.test(branch)) details.branch ??= branch;
  }
  return details;
}

/** College addresses often start with the roll number, such as 21XX0001. */
export const rollFromEmail = (email = '') => /^\d{2}[a-z]{2,6}\d{2,6}(?=@)/i.exec(email)?.[0].toUpperCase() ?? '';

/** The semester a student of a four-year course is in, from the year they graduate. Odd semesters start in July. */
export function estimateSemester(graduationYear, now = new Date()) {
  if (!graduationYear) return null;
  const odd = now.getMonth() >= 6;
  const semester = 8 - (graduationYear - (odd ? now.getFullYear() + 1 : now.getFullYear())) * 2 - (odd ? 1 : 0);
  return semester >= 1 && semester <= 8 ? semester : null;
}
