// Bundles the engine for native hosts and seeds the shared repository's meanings.
import { build } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = path.join(root, 'android/app/src/main/assets');
await fs.mkdir(assets, { recursive: true });

await build({
  entryPoints: [path.join(root, 'engine/src/host.ts')],
  bundle: true,
  format: 'iife',
  globalName: 'SpoorHost',
  target: 'es2020',
  outfile: path.join(assets, 'spoor-engine.js'),
});
for (const f of ['engine.html', 'dashboard.html']) await fs.copyFile(path.join(root, 'engine/ui', f), path.join(assets, f));

const { builtinMeanings } = await import(path.join(root, 'dist/engine/src/meanings.js'));
const meaningsFile = path.join(root, 'shared-repo/meanings.json');
try {
  await fs.access(meaningsFile);
} catch {
  await fs.writeFile(meaningsFile, JSON.stringify(builtinMeanings(), null, 2) + '\n');
}
console.log('bundled engine into', path.relative(root, assets));
