/* npm run read-nirf-form -- <file.pdf> <college.ac.in> <address of the file on the college's site> ["College name"]
 * Adds one college's placement figures to data/official/nirf.json from the NIRF form on its website.
 * Needs pdftotext, which comes with Git for Windows and with the poppler package elsewhere. */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseNirfForm, reportsFromForms } from '../utils/nirfForm.js';

const DATA = new URL('../data/official/nirf.json', import.meta.url);

try {
  const [file, domain, sourceUrl, typedName] = process.argv.slice(2);
  if (!file || !/^[a-z0-9.-]+\.[a-z]+$/.test(domain ?? '') || !/^https?:\/\//.test(sourceUrl ?? '')) {
    throw new Error('Usage: npm run read-nirf-form -- form.pdf college.ac.in https://college.ac.in/form.pdf "College name"');
  }
  const form = parseNirfForm(execFileSync('pdftotext', ['-raw', file, '-'], { encoding: 'utf8' }));
  for (const problem of form.problems) console.warn(`Left out: ${problem}`);
  const reports = reportsFromForms([{ ...form, sourceUrl }]);
  if (!reports.length) throw new Error('No placement figures could be read from this form');

  const data = JSON.parse(readFileSync(DATA, 'utf8'));
  let college = data.colleges.find((c) => c.emailDomains.includes(domain));
  if (!college) {
    college = { name: typedName || form.name, emailDomains: [domain], website: new URL(sourceUrl).origin, reports: [] };
    data.colleges.push(college);
  }
  const years = new Set(reports.map((r) => r.placementYear));
  college.reports = [...reports, ...college.reports.filter((r) => !years.has(r.placementYear))].sort((a, b) => b.placementYear.localeCompare(a.placementYear));
  data.colleges.sort((a, b) => a.name.localeCompare(b.name));
  const { colleges, ...source } = data;
  const head = JSON.stringify(source, null, 2).slice(0, -2);
  writeFileSync(DATA, `${head},\n"colleges": [\n${colleges.map((c) => JSON.stringify(c)).join(',\n')}\n]\n}\n`);
  for (const r of reports) for (const p of r.programmes) console.log(`${r.placementYear}  ${p.name}: ${p.placed} of ${p.graduated} placed, median ${p.medianCtc ?? 'not clear'} LPA`);
  console.log(`Saved for ${college.name}. Compare these with the form, then run: npm run import-official`);
} catch (error) {
  console.error(error.code === 'ENOENT' && error.syscall?.includes('pdftotext') ? 'pdftotext is not installed' : error.message);
  process.exitCode = 1;
}
