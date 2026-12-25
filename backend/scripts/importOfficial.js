import { runInCollege } from '../config/tenant.js';
import { College, OfficialReport } from '../models/index.js';
import { officialCollege, saveOfficialReports } from '../services/officialReportService.js';

/**
 * Refreshes the official reports of every college already in the database from data/official.
 * Colleges that join later get theirs when they are created.
 */
export async function importOfficialReports() {
  const loaded = [];
  for (const college of await College.find({ isDemo: false }).sort({ name: 1 }).lean()) {
    const official = officialCollege(...college.emailDomains);
    if (!official) continue;
    const { name, website, emailDomains } = official.details;
    await runInCollege(college._id, async () => {
      // The first student may have typed a short name. Later changes by an admin are kept.
      if (!(await OfficialReport.exists({}))) {
        const taken = await College.distinct('emailDomains', { _id: { $ne: college._id } });
        const domains = new Set([...college.emailDomains, ...emailDomains.filter((d) => !taken.includes(d))]);
        await College.updateOne({ _id: college._id }, { name, website, emailDomains: [...domains] });
      }
      await saveOfficialReports(official);
    });
    loaded.push({ college: name, reports: official.reports.length });
  }
  return loaded;
}
