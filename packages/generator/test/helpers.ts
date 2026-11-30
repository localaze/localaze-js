import { mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { run, type Io } from '../src/cli';

export const fixtures = resolve(__dirname, '../../../contract/fixtures');
export const fixture = (path: string) => readFileSync(join(fixtures, path), 'utf8');

export interface Outcome {
  code: number;
  out: string;
  err: string;
  dir: string;
  written: string[];
}

/** Runs the command offline in a fresh directory, over edited fixture inputs. */
export async function generate(
  options: {
    manifest?: (manifest: any) => void;
    catalogs?: (catalogs: Record<string, any>) => void;
    args?: string[];
  } = {},
): Promise<Outcome> {
  const dir = mkdtempSync(join(tmpdir(), 'localaze-gen-'));
  const manifest = JSON.parse(fixture('manifest.json'));
  options.manifest?.(manifest);
  const catalogs: Record<string, any> = { az: JSON.parse(fixture('catalogs/az.json')), ru: JSON.parse(fixture('catalogs/ru.json')) };
  options.catalogs?.(catalogs);

  mkdirSync(join(dir, 'in/catalogs'), { recursive: true });
  writeFileSync(join(dir, 'in/manifest.json'), JSON.stringify(manifest));
  for (const [language, body] of Object.entries(catalogs)) {
    if (body !== undefined) writeFileSync(join(dir, `in/catalogs/${language}.json`), JSON.stringify(body));
  }

  let out = '';
  let err = '';
  const io: Io = { out: (t) => (out += t), err: (t) => (err += t), env: {}, fetch };
  const code = await run(
    [
      '--manifest', join(dir, 'in/manifest.json'),
      '--catalogs', join(dir, 'in/catalogs'),
      '--out', join(dir, 'out/localaze.g.ts'),
      '--assets', join(dir, 'out/assets'),
      ...(options.args ?? []),
    ],
    io,
  );
  let written: string[] = [];
  try {
    written = readdirSync(join(dir, 'out'), { recursive: true }).map(String).sort();
  } catch {
    // Nothing written.
  }
  return { code, out, err, dir, written };
}
