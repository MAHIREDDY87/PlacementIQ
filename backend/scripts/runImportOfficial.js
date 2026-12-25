/* npm run import-official   refresh the official reports of your colleges from data/official */
import { importOfficialReports } from './importOfficial.js';
import { runScript } from './runScript.js';

await runScript(async () => {
  const loaded = await importOfficialReports();
  for (const { college, reports } of loaded) console.log(`${college}: ${reports} yearly reports`);
  if (!loaded.length) console.log('None of your colleges has official reports in data/official yet');
});
