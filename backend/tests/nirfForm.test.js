import { describe, expect, it } from 'vitest';
import { amountInWords, parseNirfForm, reportsFromForms } from '../utils/nirfForm.js';

/** The text pdftotext gives for a form, with line breaks inside cells as in the real files. */
const form = ({ year = 2026, category = 'E', rows, heading = 'UG [4 Years Program(s)]' } = {}) => `National Institutional Ranking Framework
Welcome to Data Capturing System: ENGINEERING
Submitted Institute Data for NIRF'${year}'
Institute Name: Example Institute [IR-${category}-U-0001]
Placement & Higher Studies
${heading}: Placement & higher studies for previous 3 years
Academic Year No. of first year students intake in the year
${(rows ?? [
    '2019-20 740 957 2020-21 0 2022-23 903 794 1500000(Fifteen lakh) 74',
    '2020-21 740 1063 2021-22 0 2023-24 986 756 1400000(Fourteen\nlakh)\n114',
    '2021-22 740 979 2022-23 0 2024-25 928 783 1450000(Fourteen Lakh Fifty Thousand Rupees Only) 79',
  ]).join('\n')}
Ph.D Student Details
2021-22 1 1 2022-23 1 2024-25 9 9 100000(One lakh) 0`;

describe('reading a NIRF form', () => {
  it('reads each graduating year of a programme', () => {
    const parsed = parseNirfForm(form());
    expect(parsed).toMatchObject({ name: 'Example Institute', category: 'E', year: 2026, problems: [] });
    expect(parsed.rows.map((r) => [r.placementYear, r.graduated, r.placed, r.medianCtc, r.higherStudies])).toEqual([
      ['2022-23', 903, 794, 15, 74], ['2023-24', 986, 756, 14, 114], ['2024-25', 928, 783, 14.5, 79],
    ]);
  });

  it.each([
    ['a missing year', ['2019-20 1 1 2020-21 0 2022-23 90 79 100000(One lakh) 4'], /1 of 3 years/],
    ['years that do not fit the course', ['2020-21 9 9 2022-23 90 79 100000(One lakh) 4', '2021-22 9 9 2023-24 90 79 100000(One lakh) 4', '2022-23 9 9 2024-25 90 79 100000(One lakh) 4'], /course length/],
    ['more students than graduated', ['2019-20 9 9 2022-23 90 79 100000(One lakh) 40', '2020-21 9 9 2023-24 90 79 100000(One lakh) 4', '2021-22 9 9 2024-25 90 79 100000(One lakh) 4'], /more students/],
  ])('leaves out a table with %s', (_, rows, reason) => {
    const parsed = parseNirfForm(form({ rows }));
    expect(parsed.rows).toEqual([]);
    expect(parsed.problems[0]).toMatch(reason);
  });

  it('leaves out a salary whose figure and wording differ, and says so', () => {
    const parsed = parseNirfForm(form({ rows: ['2019-20 9 9 2022-23 90 79 100000(Ten Lakh) 4', '2020-21 9 9 2023-24 90 79 500000(Five Lakh) 4', '2021-22 9 9 2024-25 90 0 0(Zero) 4'] }));
    expect(parsed.rows.map((r) => r.medianCtc)).toEqual([null, 5, null]);
    const reports = reportsFromForms([{ ...parsed, sourceUrl: 'https://x.edu/a.pdf' }]);
    expect(reports.map((r) => r.notes.length)).toEqual([0, 0, 1]);
  });

  it('keeps earlier years from older forms, with the newest form winning', () => {
    const older = ['2018-19 9 9 2021-22 50 40 400000(Four Lakh) 1', '2019-20 9 9 2022-23 50 41 400000(Four Lakh) 1', '2020-21 9 9 2023-24 50 42 400000(Four Lakh) 1'];
    const reports = reportsFromForms([form({ year: 2025, rows: older }), form()].map((text, i) => ({ ...parseNirfForm(text), sourceUrl: `https://x.edu/${i}.pdf` })));
    expect(reports.map((r) => [r.placementYear, r.totals.placed, r.sourceUrl])).toEqual([
      ['2024-25', 783, 'https://x.edu/1.pdf'], ['2023-24', 756, 'https://x.edu/1.pdf'], ['2022-23', 794, 'https://x.edu/1.pdf'], ['2021-22', 40, 'https://x.edu/0.pdf'],
    ]);
  });

  it.each([
    ['Nine Lakhs Sixty Eight Thousand Only', 968000], ['Tewnty two lakh fifty thousand', 2250000], ['Rupees Ten Lacs', 1000000],
    ['Seventeen Laksh', 1700000], ['SixtyFive thousand', 65000], ['Four Lakhs Fifty Fix Thousand', null], ['', null],
  ])('reads "%s" as %s', (text, amount) => expect(amountInWords(text)).toBe(amount));

  it('reads only the first form when a file joins several, so nobody is counted twice', () => {
    const joined = parseNirfForm(`${form({ category: 'O' })}\n${form({ category: 'E', heading: 'PG [4 Years Program(s)]' })}`);
    expect(joined).toMatchObject({ category: 'O', problems: [] });
    expect(joined.rows.map((r) => r.programme)).toEqual(Array(3).fill('Undergraduate, 4 years'));
  });

  it('refuses text that is not a form', () => expect(() => parseNirfForm('Placement brochure')).toThrow(/not a NIRF form/));
});
