#!/usr/bin/env node
// Every case in contract/conformance.json must be a test here, named by its id.
// A case added to the contract fails this check until this SDK covers it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const { cases } = JSON.parse(readFileSync(join(root, 'contract/conformance.json'), 'utf8'));

const tests = readdirSync(join(root, 'packages'))
  .flatMap((pkg) => {
    const dir = join(root, 'packages', pkg, 'test');
    try {
      return readdirSync(dir, { recursive: true }).map((file) => join(dir, String(file)));
    } catch {
      return [];
    }
  })
  .filter((file) => /\.test\.tsx?$/.test(file))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n');

// Cases for server runtimes (contract section 14) do not apply here: every
// runtime in this repository serves one person on one device or page.
const applicable = cases.filter((c) => c.applies !== 'server');
const missing = applicable.map((c) => c.id).filter((id) => !tests.includes(`it('${id}'`));
if (missing.length > 0) {
  console.error(`Conformance cases with no test:\n${missing.map((id) => `  - ${id}`).join('\n')}`);
  process.exit(1);
}
console.log(
  `All ${applicable.length} conformance cases that apply here have a test; ${cases.length - applicable.length} are for server runtimes.`,
);
