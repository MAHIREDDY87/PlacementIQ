import { describe, expect, it } from 'vitest';
import { estimateSemester, parseDetails, parseGradesheet, rollFromEmail } from '../../frontend/src/utils/gradesheet.js';

/** Text laid out as on a page: the position is the column of each word. */
const page = (text) => text.split('\n').map((line) => [...line.matchAll(/\S+/g)].map((m) => ({ text: m[0], x: m.index * 6, width: m[0].length * 6 })));
const read = (text) => parseGradesheet(page(text)).map((r) => [r.semester, r.sgpa, r.cgpa]);
const FOUR = [[1, 8.1, 8.1], [2, 8.5, 8.3], [3, 7.9, 8.17], [4, 9, 8.38]];

describe('reading a grade sheet', () => {
  it('finds a table of semesters', () => {
    expect(read('Semester   SGPA   CGPA\n1   8.10   8.10\n2   8.50   8.30\n3   7.90   8.17\n4   9.00   8.38')).toEqual(FOUR);
    expect(read('Semester   Credits   SGPA   CGPA\nI          22        8.10   8.10\nII         9         8.50   8.30\nIII        24        7.90   8.17\nIV         10        9.00   8.38')).toEqual(FOUR);
    expect(read('Semester    CGPA   SGPA\nSemester 1  8.10   8.10\nSemester 2  8.30   8.50')).toEqual(FOUR.slice(0, 2));
  });
  it('finds a block for each semester, with grades in between', () => {
    expect(read('Name: A  Roll 12\nSemester: I\nMA101 Maths 4 A 10\nSGPA: 8.10 CGPA: 8.10\n2nd Semester\nPH102 Physics 3 B 8\nSGPA : 8.50/10  CGPA : 8.30/10\nSEMESTER-III\nSGPA=7.90 CGPA=8.17\nFourth Semester\nS.G.P.A. 9.00\nC.G.P.A. 8.38\nFinal CGPA 8.38')).toEqual(FOUR);
    expect(read('Semester I\nSGPA   CGPA\n8.10   8.10\nSemester II\nSGPA   CGPA\n8.50   8.30')).toEqual(FOUR.slice(0, 2));
  });
  it('finds semesters printed across the page', () => {
    expect(read('Semester  I     II    III   IV\nSGPA      8.10  8.50  7.90  9.00\nCGPA      8.10  8.30  8.17  8.38')).toEqual(FOUR);
    expect(read('Semester I                    Semester II\nMaths A                       Physics B\nSGPA 8.10 CGPA 8.10           SGPA 8.50 CGPA 8.30\nSemester III                  Semester IV\nSGPA 7.90 CGPA 8.17           SGPA 9.00 CGPA 8.38')).toEqual(FOUR);
  });
  it('uses the order when no semester is named, and finds nothing in other text', () => {
    expect(read('SGPA: 8.10 CGPA: 8.10\nSGPA: 8.50 CGPA: 8.30')).toEqual(FOUR.slice(0, 2));
    expect(read('Monsoon Semester 2024-25\nMathematics 4 A\nTotal 480')).toEqual([]);
    expect(read('')).toEqual([]);
  });
});

describe('a sheet by session, as at IIT (ISM)', () => {
  // One table: the session and its scores are printed once, beside the middle of its courses.
  const table = (sessions, y0 = 700, pageNumber = 1) => {
    let y = y0;
    const cell = (text, x, at) => ({ text, x, width: text.length * 6, y: at, page: pageNumber });
    const out = [[cell('CREDIT', 430, y), cell('GRADE', 478, y), cell('SGPA', 521, y), cell('CGPA', 552, y)]];
    for (const [name, sgpa, cgpa, courses] of sessions) {
      const top = y - 10;
      const middle = top - ((courses.length - 1) * 10) / 2;
      const lines = courses.map(([code, grade], i) => [cell(code, 67, top - i * 10), cell('C PROGRAMMING', 111, top - i * 10), cell('9', 448, top - i * 10), cell(grade, 487, top - i * 10)]);
      const scores = [cell(sgpa, 523, middle), cell(cgpa, 555, middle)];
      const row = lines.find((l) => l[0].y === middle);
      if (row) row.push(...scores); else lines.push(scores);
      lines.push([cell('2023-2024', 18, middle + 5)], [cell(name, 18, middle - 5)]);
      out.push(...lines.sort((a, b) => b[0].y - a[0].y));
      y = top - (courses.length - 1) * 10;
    }
    return out;
  };
  const row = (r) => [r.semester, r.sgpa, r.cgpa, r.ongoingBacklogs, r.totalBacklogs];

  it('counts semesters in order, and adds a summer to the one before', () => {
    const first = table([['MONSOON', '6.10', '6.10', [['AAA101', 'F'], ['AAA102', 'B+'], ['AAA103', 'C']]], ['WINTER', '7.00', '6.55', [['BBB101', 'A'], ['BBB102', 'F']]], ['SUMMER', '10.00', '6.80', [['AAA101', 'A+']]], ['MONSOON', '7.50', '7.00', [['CCC101', 'B'], ['CCC102', 'F'], ['CCC103', 'S'], ['CCC104', 'F']]]]);
    const second = table([['WINTER', '8.00', '7.20', [['DDD101', 'B'], ['CCC102', 'C']]]], 700, 2);
    expect(parseGradesheet([...first, ...second]).map(row)).toEqual([[1, 6.1, 6.1, 0, 1], [2, 7, 6.8, 1, 1], [3, 7.5, 7, 1, 2], [4, 8, 7.2, 0, 0]]);
    expect(parseGradesheet(second, 4).map(row)).toEqual([[4, 8, 7.2, 0, 0]]);
  });
});

describe('backlogs and details on a grade sheet', () => {
  const backlogs = (text, semester) => parseGradesheet(page(text), semester).map((r) => [r.semester, r.ongoingBacklogs, r.totalBacklogs]);

  it('counts F grades in their own semester, and none by default', () => {
    expect(backlogs('Gender: F\nSemester I\nMA101 Maths 4 F 0\nPH-102 Physics 3 F 0\nCS 103 Coding 3 A 9\nSGPA 6.10 CGPA 6.10\nSemester II\nMA104 Algebra 4 B+ 8\nSGPA 7.00 CGPA 6.50\nF Fail 0')).toEqual([[1, 2, 2], [2, 0, 0]]);
    expect(backlogs('Semester I\nEngineering Drawing 3 F\nThermodynamics 4 C\nSGPA 6.10 CGPA 6.10')).toEqual([[1, 1, 1]]);
    expect(backlogs('Semester SGPA CGPA\n1 8.10 8.10')).toEqual([[1, null, null]]);
  });
  it('closes a backlog when the course is passed later', () => {
    expect(backlogs('Semester I\nMA101 Maths 4 F 0\nPH102 Physics 3 FF 0\nSGPA 5 CGPA 5\nSemester II\nMA101 Maths 4 C 6\nSGPA 6 CGPA 5.5')).toEqual([[1, 1, 2], [2, 0, 0]]);
  });
  it('keeps semesters side by side apart, and reads rows of backlogs', () => {
    expect(backlogs('Semester I                    Semester II\nMA101 Maths 4 A               PH201 Optics 3 F\nSGPA 8.10 CGPA 8.10           SGPA 6.50 CGPA 7.30')).toEqual([[1, 0, 0], [2, 1, 1]]);
    expect(backlogs('Semester  1    2    3\nCgpa      7.1  7.2  7.3\nSgpa      7.1  7.3  7.5\nOngoing Backlogs   0   2   1\nTotal Backlogs     1   2   1')).toEqual([[1, 0, 1], [2, 2, 2], [3, 1, 1]]);
  });
  it('uses the semester a file was attached to when it names none', () => {
    expect(parseGradesheet(page('MA301 Signals 4 F\nSGPA 7.10 CGPA 7.40'), 3)).toEqual([{ semester: 3, sgpa: 7.1, cgpa: 7.4, ongoingBacklogs: 1, totalBacklogs: 1 }]);
  });
  it('finds the program, branch and roll number of any course', () => {
    const cells = (...list) => list.map((text, i) => ({ text, x: i * 250, width: text.length * 6 }));
    expect(parseDetails([cells('Name : A Student', 'Roll No. : 21ab0001'), cells('Programme : Bachelor of Technology', 'Branch : Mining Engineering'), cells('Branch : Other')])).toEqual({ rollNumber: '21AB0001', program: 'B.Tech', branch: 'Mining Engineering' });
    expect(parseDetails([[{ text: 'Department: Department of Civil Engineering Degree: M.Tech', x: 0, width: 300 }]])).toMatchObject({ program: 'M.Tech', branch: 'Civil Engineering' });
    expect(parseDetails([cells('Branch', 'Semester'), cells('SGPA 8.1')])).not.toHaveProperty('branch');
    expect([rollFromEmail('21ab0001@college.edu'), rollFromEmail('asha07@college.edu'), rollFromEmail(undefined)]).toEqual(['21AB0001', '', '']);
  });
});

it('works out the semester from the graduation year', () => {
  const at = (year, day) => estimateSemester(year, new Date(day));
  expect([at(2027, '2026-12-25'), at(2027, '2027-02-01'), at(2028, '2026-09-01'), at(2030, '2026-08-01'), at(2020, '2026-08-01'), at(null, '2026-08-01')]).toEqual([7, 8, 5, 1, null, null]);
});
