import { describe, expect, it } from 'vitest';
import { estimateSemester, parseGradesheet } from '../../frontend/src/utils/gradesheet.js';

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

it('works out the semester from the graduation year', () => {
  const at = (year, day) => estimateSemester(year, new Date(day));
  expect([at(2027, '2026-12-25'), at(2027, '2027-02-01'), at(2028, '2026-09-01'), at(2030, '2026-08-01'), at(2020, '2026-08-01'), at(null, '2026-08-01')]).toEqual([7, 8, 5, 1, null, null]);
});
