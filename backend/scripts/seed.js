/* npm run seed            add (or refresh) a fictional demo college
 * npm run seed -- --clear remove it */
import { env } from '../config/env.js';
import { College } from '../models/index.js';
import { password } from '../validators/authValidators.js';
import { runScript } from './runScript.js';
import { DEMO_STUDENT_EMAIL, removeDemoData, seedDemo } from './seedDemo.js';

await runScript(async () => {
  if (env.isProduction && !process.argv.includes('--allow-production')) {
    throw new Error('Refusing to change demo data in production. Add --allow-production if you mean it.');
  }
  const studentPassword = process.env.DEMO_STUDENT_PASSWORD;
  if (studentPassword && !password.safeParse(studentPassword).success) {
    throw new Error('DEMO_STUDENT_PASSWORD needs 8 or more characters with a letter and a number');
  }
  if (process.argv.includes('--clear')) {
    await removeDemoData();
    console.log((await College.exists({ isDemo: true })) ? 'Demo records removed. The demo college stays because real accounts are using it.' : 'Demo data removed.');
    return;
  }
  const summary = await seedDemo({ studentPassword });
  console.log(`${summary.college}: ${summary.companies} company drives, ${summary.students} students, ${summary.offers} verified offers.`);
  console.log('A platform admin can open it under Admin Panel, Colleges.');
  console.log(studentPassword ? `Student: ${DEMO_STUDENT_EMAIL}` : 'Set DEMO_STUDENT_PASSWORD and run again for a student login.');
});
