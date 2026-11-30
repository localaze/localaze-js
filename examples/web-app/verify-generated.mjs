// Regenerates into a temporary folder and fails if the checked-in output
// differs: the example must always show what the current generator emits.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'localaze-example-'));
// The built generator, called directly: inside this repository it is a
// workspace, and npm links its bin only if it was built before installing.
execFileSync(process.execPath, ['../../packages/generator/lib/bin.js', '--manifest', '../../contract/fixtures/manifest.json', '--catalogs', '../../contract/fixtures/catalogs', '--out', join(dir, 'localaze.g.ts'), '--assets', join(dir, 'assets')], { stdio: 'inherit' });
const files = [['src/localaze.g.ts', 'localaze.g.ts'], ['assets/localaze/az.json', 'assets/az.json'], ['assets/localaze/ru.json', 'assets/ru.json']];
const stale = files.filter(([checkedIn, fresh]) => readFileSync(checkedIn, 'utf8') !== readFileSync(join(dir, fresh), 'utf8'));
if (stale.length > 0) {
  console.error(`Out of date: ${stale.map(([f]) => f).join(', ')}. Run npm run generate.`);
  process.exit(1);
}
console.log('The generated files match the generator.');
