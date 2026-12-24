// 語法檢查：自動涵蓋 dist/、scripts/ 與瀏覽器測試的 JavaScript，新增檔案不必再改 package.json。
import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const root = new URL('../', import.meta.url);
const list = async (dir) => (await readdir(new URL(dir, root)))
  .filter((name) => /\.m?js$/.test(name))
  .map((name) => dir + name);

const files = [...await list('dist/'), ...await list('scripts/'), 'tests/browser.js'];
const results = await Promise.allSettled(
  files.map((file) => run(process.execPath, ['--check', file], { cwd: root })),
);
const failed = results.filter((result) => result.status === 'rejected');
for (const { reason } of failed) console.error(reason.stderr || reason.message);
console.log(`語法檢查 ${files.length} 個檔案，失敗 ${failed.length} 個`);
process.exitCode = failed.length ? 1 : 0;
