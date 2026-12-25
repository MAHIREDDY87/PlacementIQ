import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInCollege } from '../config/tenant.js';
import { College, OfficialReport } from '../models/index.js';
import { createCollege, findCollegeByDomain } from '../services/collegeService.js';

const FOLDER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'official');

/** Loads every file in data/official. Running it again updates the same reports. */
export async function importOfficialReports() {
  const loaded = [];
  for (const file of (await fs.readdir(FOLDER)).filter((f) => f.endsWith('.json'))) {
    const { college: details, reports, ...source } = JSON.parse(await fs.readFile(path.join(FOLDER, file), 'utf8'));
    const college = (await findCollegeByDomain(details.emailDomains[0])) ?? (await createCollege(details));
    await runInCollege(college._id, async () => {
      // The first student may have typed a short name. Later changes by an admin are kept.
      if (!(await OfficialReport.exists({}))) {
        await College.updateOne({ _id: college._id }, { name: details.name, website: details.website });
      }
      for (const report of reports) {
        const document = (await OfficialReport.findOne({ placementYear: report.placementYear })) ?? new OfficialReport();
        document.set({ ...source, ...report });
        await document.save();
      }
    });
    loaded.push({ college: details.name, reports: reports.length });
  }
  return loaded;
}
