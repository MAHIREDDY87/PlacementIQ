import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { OfficialReport } from '../models/index.js';

const FOLDER = new URL('../data/official/', import.meta.url);
let catalogue;

/**
 * Every college in data/official, by email domain: { details, reports }. A file holds one college or
 * a "colleges" list. A placement cell's own report has more detail, so it replaces a NIRF entry.
 */
function officialColleges() {
  if (catalogue) return catalogue;
  const entries = readdirSync(fileURLToPath(FOLDER)).filter((file) => file.endsWith('.json')).flatMap((file) => {
    const { colleges, college, reports, ...source } = JSON.parse(readFileSync(new URL(file, FOLDER), 'utf8'));
    const list = colleges ?? [{ ...college, reports }];
    return list.map(({ reports: own, ...details }) => ({ details, reports: own.map((report) => ({ ...source, ...report })) }));
  });
  entries.sort((a, b) => (b.reports[0].kind === 'nirf') - (a.reports[0].kind === 'nirf'));
  catalogue = new Map(entries.flatMap((entry) => entry.details.emailDomains.map((domain) => [domain, entry])));
  return catalogue;
}

export const officialDomains = () => [...officialColleges().keys()];

/** The official entry for any of these domains, or null. */
export const officialCollege = (...domains) => domains.map((d) => officialColleges().get(d)).find(Boolean) ?? null;

/** Adds or refreshes a college's official reports. Call inside runInCollege. */
export async function saveOfficialReports({ reports }, session = null) {
  const saved = new Map((await OfficialReport.find().session(session)).map((r) => [r.placementYear, r]));
  for (const report of reports) {
    const document = saved.get(report.placementYear) ?? new OfficialReport();
    document.set(report);
    await document.save({ session });
  }
}

export const listOfficialReports = () =>
  OfficialReport.find().select('-__v -createdAt -updatedAt').sort({ placementYear: -1 }).lean();
