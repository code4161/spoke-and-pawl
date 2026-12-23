// Compares the AI Connect packages in use with the latest releases. Exits with 1 when one is behind, so a weekly run
// in CI tells the team before a customer does.
import { readFileSync } from 'node:fs';

const { dependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const used = Object.entries(dependencies).filter(([name]) => name.startsWith('@tensorpass/'));
const rows = await Promise.all(used.map(async ([name, version]) => {
  const answer = await fetch(`https://registry.npmjs.org/${name}/latest`, { signal: AbortSignal.timeout(20_000) });
  if (!answer.ok) throw new Error(`${name}: the registry answered ${answer.status}`);
  return { name, version, latest: (await answer.json()).version };
}));
const behind = rows.filter((row) => row.version !== row.latest);
for (const row of rows) console.log(`${row.name} ${row.version}${row.version === row.latest ? ' is the latest' : `, latest ${row.latest}`}`);
if (behind.length > 0) {
  console.log(`\nRead https://github.com/tensorpass/aiconnect/releases, then:\n  npm install ${behind.map((row) => `${row.name}@${row.latest}`).join(' ')}\n  npm run check`);
  process.exitCode = 1;
}
