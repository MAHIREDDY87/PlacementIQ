/* npm run import-official   load the published yearly reports in data/official */
import { importOfficialReports } from './importOfficial.js';
import { runScript } from './runScript.js';

await runScript(async () => {
  for (const { college, reports } of await importOfficialReports()) console.log(`${college}: ${reports} yearly reports`);
});
