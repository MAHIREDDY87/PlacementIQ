/* npm run migrate:colleges [-- college.ac.in]
 * Moves a database from before colleges were separated. Safe to run again.
 * Records without a college go to the one named, or to the only college there is. */
import mongoose from 'mongoose';
import { ROLES } from '../config/constants.js';
import { College, User } from '../models/index.js';
import { collegeForEmail, ensureOfficialCollege, findCollegeByDomain } from '../services/collegeService.js';
import { getAllowedEmailDomains } from '../services/settingsService.js';
import { importOfficialReports } from './importOfficial.js';
import { runScript } from './runScript.js';

const NO_COLLEGE = { collegeId: { $exists: false } };

export async function migrateColleges(domain) {
  const users = User.collection;
  // Old indexes would stop two colleges having the same season or role name.
  for (const model of Object.values(mongoose.models)) await model.syncIndexes();
  await importOfficialReports();

  const allowed = await getAllowedEmailDomains();
  for (const user of await users.find({ ...NO_COLLEGE, role: ROLES.STUDENT }).toArray()) {
    const college = await collegeForEmail(user.email, allowed, user.collegeName || user.email.split('@')[1]);
    if (college) await users.updateOne({ _id: user._id }, { $set: { collegeId: college._id }, $unset: { collegeName: '' } });
  }

  const colleges = await College.find({ isDemo: false }).lean();
  const target = domain ? (await findCollegeByDomain(domain)) ?? (await ensureOfficialCollege(domain)) : colleges.length === 1 ? colleges[0] : null;
  const owned = Object.values(mongoose.models).filter((m) => m.schema.path('collegeId') && m !== User);
  const left = await Promise.all([...owned, User].map((m) => m.collection.countDocuments(NO_COLLEGE)));
  if (!left.some(Boolean)) return { moved: 0 };
  if (!target) throw new Error(`Name the college the older records belong to: npm run migrate:colleges -- ${colleges[0]?.emailDomains[0] ?? 'yourcollege.ac.in'}`);

  let moved = 0;
  for (const model of owned) {
    for (const record of await model.collection.find(NO_COLLEGE).toArray()) {
      try {
        await model.collection.updateOne({ _id: record._id }, { $set: { collegeId: target._id } });
        moved += 1;
      } catch (error) {
        if (error.code !== 11000 || model.modelName !== 'Role') throw error;
        await replaceRole(record, target._id);
      }
    }
  }
  // Existing admins could manage everything, so they keep that as platform admins.
  const admins = await users.updateMany({ ...NO_COLLEGE, role: ROLES.ADMIN }, { $set: { collegeId: target._id, isPlatformAdmin: true }, $unset: { collegeName: '' } });
  return { moved: moved + admins.modifiedCount, college: target.name };
}

/** A new college starts with the standard roles. The older record is the one in use, so it wins. */
async function replaceRole(record, collegeId) {
  const roles = mongoose.model('Role').collection;
  await roles.deleteOne({ collegeId, normalizedName: record.normalizedName });
  await roles.updateOne({ _id: record._id }, { $set: { collegeId } });
}

if (process.argv[1]?.endsWith('migrateColleges.js')) {
  await runScript(async () => {
    const { moved, college } = await migrateColleges(process.argv[2]);
    console.log(moved ? `${moved} records now belong to ${college}` : 'Every record already has a college');
  });
}
