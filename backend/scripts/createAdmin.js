import { ensureAdmin } from './adminAccount.js';
import { runScript } from './runScript.js';

await runScript(async () => {
  const { user, college, created } = await ensureAdmin();
  if (created) console.log(`Platform admin created for ${user.email}, working on ${college.name}`);
  else console.log(`An account for ${user.email} already exists (role: ${user.role}). Nothing was changed.`);
});
