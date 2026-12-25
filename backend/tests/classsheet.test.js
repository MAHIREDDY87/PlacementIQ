import { describe, expect, it } from 'vitest';
import { parseClassSheet } from '../../frontend/src/utils/classsheet.js';

const rowsOf = (text) => text.split('\n').map((line) => line.split(/\s+/).map((word, x) => ({ text: word, x })));
const read = (text) => {
  const { score: found } = parseClassSheet(rowsOf(text));
  return found && [found.scoreType, found.obtained, found.total, found.percentage];
};

describe('reading a class 10 or class 12 marksheet', () => {
  it('finds the total', () => {
    expect(read('Mathematics 100 95\nGrand Total : 967 / 1000\nResult PASS')).toEqual(['Marks', 967, 1000, 96.7]);
    expect(read('TOTAL MARKS 1000 967 NINE SIX SEVEN')).toEqual(['Marks', 967, 1000, 96.7]);
    expect(read('Maximum Marks: 500\nTotal Marks Obtained: 432')).toEqual(['Marks', 432, 500, 86.4]);
    expect(read('Total 95 100\nAggregate 450 out of 500')).toEqual(['Marks', 450, 500, 90]);
  });
  it('finds a percentage', () => {
    expect(read('Percentage of Marks : 88.25 %')).toEqual(['Percentage', null, null, 88.25]);
    expect(read('Pass percentage required is 33')).toBeNull();
  });
  it('adds the five subjects of a CBSE sheet, and leaves six to the student', () => {
    const five = '301 ENGLISH CORE 075 020 095 NINETY FIVE A1\n041 MATHEMATICS 070 020 090 NINETY A1\n042 PHYSICS 060 030 090 NINETY A1\n043 CHEMISTRY 058 030 088 EIGHTY EIGHT A2\n083 COMPUTER SCIENCE 067 030 097 NINETY SEVEN A1';
    expect(read(five)).toEqual(['Marks', 460, 500, 92]);
    expect(read(`${five}\n048 PHYSICAL EDUCATION 065 030 095 NINETY FIVE A1`)).toBeNull();
  });
  it('turns a CGPA into a percentage only for CBSE', () => {
    expect(read('Central Board of Secondary Education\nCumulative Grade Point Average (CGPA) : 9.8')).toEqual(['CGPA', 9.8, 10, 93.1]);
    expect(read('Board of Secondary Education, Telangana\nCGPA : 9.8')).toBeNull();
  });
  it('finds nothing in other text', () => {
    expect(read('Roll No 1234567 Year 2021\nTotal 967')).toBeNull();
    expect(read('')).toBeNull();
  });

  // Words as they come out of a scan of a state board certificate, with its usual noise. The names are made up.
  const SCAN = `Foard of Secondary\nANDHRA PRADESH, INDIA\nSECONDARY SCHOOL CERTIFICATE\nSUNRISE (EM) HS SAMPLETOWN, SAMPLE DISTRICT\nhas Registered and PASSED SSC Examination held in JUNE 2021 in FIRST
DATE OF BIRTH 01/01/2005\nTHE CANDIDATE SECURED THE FOLLOWING PERCENTAGE OF MARKS\nSUBJECTS | Marks Secured Lark\nFIRST LANGUAGE :[ TELUGU 91 NINE ONE\nSECOND LANGUAGE : ( HINDI 1} 82 EIGHT TWO\nTHIRD LANGUAGE ENGLISH 93 NINE THREE
7\n= 94 NINE\n| MATHEMATICS FOUR\n95 NINE FIVE\nGENERAL SCIENCE\nSOCIAL STUDIES 86 EIGHT SIX\nGRAND TOTAL FIVE FOUR ONE [A\n(FALE 541\nIGH SCHOOL SECRETARY\nBOARD OF SECONDARY EDUCATION`;
  it('reads a scan whose subjects add up to the total', () => {
    expect(parseClassSheet(rowsOf(SCAN), 'tenth')).toEqual({
      score: { scoreType: 'Marks', obtained: 541, total: 600, percentage: 90.17 },
      details: { board: 'Board of Secondary Education, Andhra Pradesh', institution: 'SUNRISE (EM) HS SAMPLETOWN, SAMPLE DISTRICT', startYear: 2020, endYear: 2021 },
    });
  });
  it('uses the words when a figure was misread', () => {
    const clean = 'SUBJECTS Marks\n' + [['A', 91, 'NINE ONE'], ['B', 62, 'EIGHT TWO'], ['C', 93, 'NINE THREE'], ['D', 94, 'NINE FOUR'], ['E', 95, 'NINE FIVE'], ['F', 66, 'EIGHT SIX']].map((r) => r.join(' ')).join('\n');
    expect(read(`${clean}\nGRAND TOTAL: FIVE FOUR ONE`)).toEqual(['Marks', 541, 600, 90.17]);
    expect(read(`${clean}\nGRAND TOTAL: FIVE SEVEN ONE`)).toBeNull();
  });
  it('takes a lone total only when its words agree and the board is known', () => {
    expect(read(SCAN.replace('= 94 NINE', 'NINE'))).toEqual(['Marks', 541, 600, 90.17]);
    expect(read(SCAN.replace('= 94 NINE', 'NINE').replace('541', '547'))).toBeNull();
    const inter = 'BOARD OF INTERMEDIATE EDUCATION\nANDHRA PRADESH\nExamination held in MARCH 2023\nGroup MPC\nTOTAL MARKS 967 NINE SIX SEVEN';
    expect(read(inter)).toEqual(['Marks', 967, 1000, 96.7]);
    expect(parseClassSheet(rowsOf(inter), 'twelfth').details).toEqual({ board: 'Board of Intermediate Education, Andhra Pradesh', startYear: 2021, endYear: 2023, branch: 'MPC' });
    expect(read(inter.replace('ANDHRA PRADESH', 'ELSEWHERE'))).toBeNull();
  });
});
