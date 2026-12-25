import crypto from 'node:crypto';
import {
  Application, AuditLog, Bulletin, AcademicRecord, College, Diary, Company, CompanyRole, MonthlySnapshot, PlacementResult, OfficialReport, PlacementSeason, Role, StudentFile, StudentOffer, Submission, User,
} from '../models/index.js';
import { STANDARD_ROLES } from '../config/standardRoles.js';
import { runInCollege } from '../config/tenant.js';
import { hashPassword } from '../services/authService.js';
import { createCollege } from '../services/collegeService.js';
import { ensureRoles } from '../services/roleService.js';
import { round } from '../utils/stats.js';
import { COMPANIES, DEPARTMENT_SIZES, SEASONS } from './demoData.js';

/** Small seeded generator, so every run produces the same demo data. */
function createRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['Aarav', 'Diya', 'Ishaan', 'Meera', 'Kabir', 'Ananya', 'Rohan', 'Sara', 'Vikram', 'Nisha', 'Arjun', 'Tara'];
const LAST = ['Demo', 'Sample', 'Example', 'Placeholder'];
export const DEMO_STUDENT_EMAIL = 'student@demo.placementiq.example';

const DEMO_DOMAIN = 'demo.placementiq.example';

/** Demo data has a college of its own, so removing it can never touch a real college. */
export async function removeDemoData() {
  const college = await College.findOne({ isDemo: true });
  if (!college) return;
  await runInCollege(college._id, async () => {
    // Children first, so an interrupted run never leaves dangling references.
    for (const model of [MonthlySnapshot, StudentFile, Application, AcademicRecord, Bulletin, Diary, StudentOffer, PlacementResult, CompanyRole, Submission, Company, PlacementSeason, OfficialReport, Role, AuditLog]) {
      await model.deleteMany({});
    }
  });
  if (await User.exists({ collegeId: college._id, isDemo: false })) return;
  await User.deleteMany({ collegeId: college._id });
  await college.deleteOne();
}

export async function seedDemo(options) {
  await removeDemoData();
  const college =
    (await College.findOne({ isDemo: true })) ??
    (await createCollege({ name: 'Demo College (fictional)', emailDomains: [DEMO_DOMAIN], isDemo: true }));
  return runInCollege(college._id, () => fillDemoCollege(college, options));
}

async function fillDemoCollege(college, { admin, studentPassword }) {
  const random = createRandom(20262027);
  const roleIds = await ensureRoles();
  // Nobody can sign in with this hash. Only the single demo login below gets a usable password.
  const lockedPassword = await hashPassword(crypto.randomBytes(32).toString('base64'));
  const departments = Object.keys(DEPARTMENT_SIZES);
  const summary = { college: college.name, companies: 0, offers: 0, students: 0 };

  for (const [seasonIndex, season] of SEASONS.entries()) {
    const startYear = Number(season.name.slice(0, 4));
    const students = departments.flatMap((department) =>
      Array.from({ length: Math.round(DEPARTMENT_SIZES[department] * season.growth) }, () => ({ department })));
    const users = await User.insertMany(
      students.map(({ department }, i) => ({
        name: `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]} ${i + 1}`,
        email: `s${startYear}.${i + 1}@demo.placementiq.example`,
        password: lockedPassword, role: 'student', department, graduationYear: startYear + 1, collegeId: college._id, isDemo: true,
      })),
    );
    summary.students += users.length;

    await PlacementSeason.create({
      name: season.name,
      startDate: new Date(Date.UTC(startYear, 6, 1)),
      endDate: new Date(Date.UTC(startYear + 1, 5, 30)),
      isActive: seasonIndex === SEASONS.length - 1,
      eligibleStudents: departments.map((department) => ({
        department, count: users.filter((u) => u.department === department).length,
      })),
      isDemo: true,
    });

    const offersHeld = new Map();
    for (const [i, [name, companyType, location, jobs]] of COMPANIES.entries()) {
      const status = season.statuses[i];
      if (!status) continue;
      const visitDay = {
        Upcoming: Date.UTC(startYear + 1, 0, 12 + i),
        'Registration Open': Date.UTC(startYear, 11, 29),
        'In Progress': Date.UTC(startYear, 11, 14 + (i % 6)),
        'Results Pending': Date.UTC(startYear, 11, 2 + (i % 6)),
      }[status] ?? Date.UTC(startYear, 7 + (i % 4), 4 + ((i * 5) % 22));
      const visitDate = new Date(visitDay);
      const company = await Company.create({
        name, companyType, location, visitDate, placementYear: season.name, recruitmentStatus: status,
        driveType: i % 7 === 3 ? 'Virtual' : 'On-campus',
        description: `${name} is a fictional company used to demonstrate PlacementIQ.`,
        registeredCount: status === 'Upcoming' ? null : 60 + Math.floor(random() * 90),
        sourceType: 'Other', sourceName: 'Fictional demo data', verification: ['Verified', 'Verified', 'Pending verification', 'Unverified'][i % 4],
        notes: 'Demo record', createdBy: admin?._id, isDemo: true,
      });
      summary.companies += 1;

      await CompanyRole.create(jobs.map(([role, title, pkg, eligibleBranches]) => ({
        companyId: company._id, roleId: roleIds.get(role), originalJobTitle: title,
        description: `${title} role at ${name}. Demo listing.`,
        eligibleBranches, minimumCGPA: pkg >= 20 ? 7.5 : 6.5, activeBacklogsAllowed: pkg >= 12 ? 0 : 1,
        package: round(pkg * season.growth, 1), jobLocation: location,
        applicationDeadline: new Date(visitDay - 5 * 864e5),
        requiredSkills: STANDARD_ROLES.find(([r]) => r === role)[3], isDemo: true,
      })), { ordered: true });

      if (status !== 'Completed' && status !== 'Results Pending') continue;

      const chosenHere = new Set();
      const offers = [];
      for (const [role, , pkg, branches, typical] of jobs) {
        const target = Math.max(1, Math.round(typical * (0.8 + random() * 0.4) * season.growth));
        // Students already holding offers are less likely to be picked again, as in most policies.
        const pool = users
          .filter((u) => (!branches.length || branches.includes(u.department)) && !chosenHere.has(u._id))
          .map((u) => ({ u, weight: random() * (1 + (offersHeld.get(u._id) ?? 0) * 1.2) }))
          .sort((a, b) => a.weight - b.weight)
          .slice(0, target);
        pool.forEach(({ u }) => {
          chosenHere.add(u._id);
          offersHeld.set(u._id, (offersHeld.get(u._id) ?? 0) + 1);
          const roll = random();
          offers.push({
            studentId: u._id, companyId: company._id, roleId: roleIds.get(role), placementYear: season.name,
            offerStatus: roll < 0.68 ? 'Accepted' : roll < 0.84 ? 'Offer Received' : 'Declined',
            package: round(pkg * season.growth * (0.95 + random() * 0.15), 1),
            selectionDate: new Date(visitDay + 6 * 864e5),
            verificationStatus: status === 'Completed' ? 'Verified' : 'Pending', isDemo: true,
          });
        });
      }
      if (status !== 'Completed') {
        offers.forEach((o) => Object.assign(o, { offerStatus: 'Selected' }));
        await StudentOffer.insertMany(offers);
        continue;
      }
      await StudentOffer.insertMany(offers);
      summary.offers += offers.length;

      const packages = (list) => {
        const values = list.map((o) => o.package);
        return { highestPackage: Math.max(...values), averagePackage: round(values.reduce((a, b) => a + b, 0) / values.length) };
      };
      const registered = company.registeredCount;
      await PlacementResult.create({
        companyId: company._id, placementYear: season.name, status: 'Published',
        totalRegistered: registered, totalParticipated: Math.round(registered * (0.75 + random() * 0.2)),
        totalSelected: offers.length,
        // One line per role, even when a company opened two jobs under the same role.
        roleResults: [...new Set(offers.map((o) => o.roleId))].map((roleId) => {
          const own = offers.filter((o) => o.roleId === roleId);
          const job = jobs.find(([r]) => roleIds.get(r) === roleId);
          return { roleId, selectedCount: own.length, package: round(job[2] * season.growth, 1), ...packages(own) };
        }),
        ...packages(offers),
        recruitmentCompletedAt: new Date(visitDay + 6 * 864e5),
        resultsPublishedAt: new Date(visitDay + 9 * 864e5),
        verifiedBy: admin?._id ?? null, verifiedAt: new Date(visitDay + 8 * 864e5), isDemo: true,
      });
    }
  }

  if (studentPassword) {
    const student = await User.create({
      name: 'Demo Student', email: DEMO_STUDENT_EMAIL, password: await hashPassword(studentPassword),
      role: 'student', department: departments[0], graduationYear: 2027, collegeId: college._id, isDemo: true,
    });
    await Submission.create({
      submittedBy: student._id, companyName: 'Fernhill Robotics (fictional)', roleName: 'Embedded Systems Engineer',
      description: 'Demo submission: this company contacted our student club about a campus visit.', isDemo: true,
    });
  }
  return summary;
}
