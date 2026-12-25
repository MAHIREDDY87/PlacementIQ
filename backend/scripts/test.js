/* Runs Vitest from the real on-disk path. On Windows a terminal opened at "c:\..." instead of
 * "C:\..." makes Vitest load itself twice and fail with "failed to find the runner". */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = fs.realpathSync.native(here).replace(/^[a-z]:/, (drive) => drive.toUpperCase());
const child = spawn(process.execPath, [path.join(root, 'node_modules', 'vitest', 'vitest.mjs'), 'run', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
child.on('exit', (code) => process.exit(code ?? 1));
