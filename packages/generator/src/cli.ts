/**
 * `npx localaze-generate`: the typed source and catalogs for one published
 * release.
 *
 * See `contract/generator-contract.md`. This file is the only part of the
 * generator that touches the network or the filesystem; the decisions are in
 * `plan.ts`, where the tests reach them without either.
 */
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve, isAbsolute } from 'node:path';

import { emitTypeScript } from './emitter.js';
import { plan } from './plan.js';

export const usage = `Generates typed Localaze translations for one published release.

Usage:
  npx localaze-generate --key <integration key> --version <x.y.z>
  npx localaze-generate --manifest <file> --catalogs <dir>

Options:
  --key          Integration key. Carries the project and the environment.
                 Read from LOCALAZE_KEY when not given; prefer that in CI,
                 since a flag shows in the process list.
  --version      Release to generate from. A build should pin it.
                 Omitted means the environment's live release.
  --base-url     Default https://localaze.com. Must be https, except to
                 localhost, 127.0.0.1, ::1 or 10.0.2.2.
  --out          Generated file. Default src/localaze.g.ts
  --assets       Catalog directory. Default assets/localaze
  --allow-gaps   Generate even when a translation is missing.
  --manifest     Read the manifest from a file instead of the server.
  --catalogs     Read <language>.json catalogs from a directory.
  --help         Show this text.
`;

export interface Io {
  readonly out: (text: string) => void;
  readonly err: (text: string) => void;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly fetch: typeof fetch;
}

const defaultIo: Io = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
  env: process.env,
  fetch: (...args) => fetch(...args),
};

const FLAGS = new Set(['allow-gaps', 'help']);
const VALUED = new Set(['key', 'version', 'base-url', 'out', 'assets', 'manifest', 'catalogs']);

/** Runs the generator and returns the process exit code. */
export async function run(argv: readonly string[], io: Io = defaultIo): Promise<number> {
  let options: Map<string, string | null>;
  try {
    options = parse(argv);
  } catch (error) {
    io.err(`error: ${(error as Error).message}\n\n${usage}`);
    return 64;
  }
  if (options.has('help')) {
    io.out(usage);
    return 0;
  }

  const manifestPath = options.get('manifest') ?? null;
  const catalogsPath = options.get('catalogs') ?? null;
  const offline = manifestPath !== null || catalogsPath !== null;
  if (offline && (manifestPath === null || catalogsPath === null)) {
    io.err('error: --manifest and --catalogs go together.\n');
    return 64;
  }
  const key = options.get('key') ?? io.env.LOCALAZE_KEY ?? '';
  if (!offline && key === '') {
    io.err('error: --key is required, or --manifest with --catalogs.\n');
    return 64;
  }

  const allowGaps = options.has('allow-gaps');
  const baseUrl = options.get('base-url') ?? 'https://localaze.com';
  if (!offline) {
    // Before any request: the key must not cross the network in cleartext.
    const problem = baseUrlProblem(baseUrl);
    if (problem !== null) return fail(io, [problem]);
  }
  const inputs = offline
    ? readOffline(manifestPath!, catalogsPath!)
    : await fetchInputs(io, key, options.get('version') ?? null, baseUrl, allowGaps);
  if (inputs.problems.length > 0) return fail(io, inputs.problems);

  const result = plan({ manifest: inputs.manifest!, catalogs: inputs.catalogs, allowGaps });
  for (const warning of result.warnings) io.err(`warning: ${warning}\n`);
  const planned = result.plan;
  if (planned === null) return fail(io, result.problems);

  const out = options.get('out') ?? 'src/localaze.g.ts';
  const assets = options.get('assets') ?? 'assets/localaze';
  // Every catalog path is resolved and checked before anything is written. The
  // plan has already refused a language outside the tag pattern; this holds
  // even if it had not, because no server value decides where a file goes.
  const catalogPaths = new Map<string, string>();
  const outside: string[] = [];
  for (const language of planned.languages) {
    const path = catalogPath(assets, language);
    if (path === null) outside.push(`The catalog for ${JSON.stringify(language)} would be written outside ${assets}.`);
    else catalogPaths.set(language, path);
  }
  if (outside.length > 0) return fail(io, outside);
  try {
    write(out, emitTypeScript(planned));
    for (const language of planned.languages) {
      write(catalogPaths.get(language)!, planned.catalogs.get(language)!);
    }
  } catch (error) {
    return fail(io, [`Could not write: ${(error as Error).message}`]);
  }
  io.out(
    `Generated ${out} from ${planned.version} (${planned.environment}): ` +
      `${planned.keys.length} keys, ${planned.languages.length} languages. Catalogs in ${assets}/.\n`,
  );
  return 0;
}

/** Where `language`'s catalog goes, resolved; null when that is not inside `assets`. */
export function catalogPath(assets: string, language: string): string | null {
  const root = resolve(assets);
  const path = resolve(root, `${language}.json`);
  const within = relative(root, path);
  if (within === '' || within.startsWith('..') || isAbsolute(within) || dirname(path) !== root) return null;
  return path;
}

function fail(io: Io, problems: readonly string[]): number {
  io.err(`Generation failed:\n${problems.map((p) => `  - ${p}\n`).join('')}`);
  return 1;
}

function write(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

function parse(argv: readonly string[]): Map<string, string | null> {
  const options = new Map<string, string | null>();
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]!;
    if (!argument.startsWith('--')) throw new Error(`Unexpected argument "${argument}".`);
    const equals = argument.indexOf('=');
    const name = argument.slice(2, equals < 0 ? undefined : equals);
    if (FLAGS.has(name)) {
      options.set(name, null);
    } else if (VALUED.has(name)) {
      if (equals >= 0) options.set(name, argument.slice(equals + 1));
      else if (index + 1 < argv.length) options.set(name, argv[++index]!);
      else throw new Error(`--${name} needs a value.`);
    } else {
      throw new Error(`Unknown option "--${name}".`);
    }
  }
  return options;
}

interface Inputs {
  readonly manifest: string | null;
  readonly catalogs: Map<string, string>;
  readonly problems: string[];
}

/** The largest response the generator reads: 5 MiB, as on a device. */
export const maxBodyBytes = 5 * 1024 * 1024;

const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]', '10.0.2.2']);

/**
 * Why `baseUrl` is refused, or null. `https`, or `http` to a host that never
 * leaves the machine; the same rule as the runtime's
 * (`contract/runtime-contract.md` §6).
 */
export function baseUrlProblem(baseUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return `--base-url ${JSON.stringify(baseUrl)} is not a URL.`;
  }
  if (url.hostname === '') return `--base-url ${JSON.stringify(baseUrl)} has no host.`;
  if (url.protocol === 'https:') return null;
  if (url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname.toLowerCase())) return null;
  return `--base-url ${baseUrl} must use https; http is allowed only to localhost, 127.0.0.1, ::1 and 10.0.2.2.`;
}

function readOffline(manifestPath: string, catalogsPath: string): Inputs {
  let manifest: string;
  try {
    manifest = readFileSync(manifestPath, 'utf8');
  } catch {
    return { manifest: null, catalogs: new Map(), problems: [`No manifest at ${manifestPath}.`] };
  }
  // Every catalog present; a missing language is the plan's to report,
  // alongside every other problem.
  const catalogs = new Map<string, string>();
  const problems: string[] = [];
  try {
    if (!statSync(catalogsPath).isDirectory()) throw new Error('not a directory');
    for (const name of readdirSync(catalogsPath).sort()) {
      const path = resolve(catalogsPath, name);
      if (name.endsWith('.json') && statSync(path).isFile()) {
        catalogs.set(name.slice(0, -'.json'.length), readFileSync(path, 'utf8'));
      }
    }
  } catch {
    problems.push(`No catalog directory at ${catalogsPath}.`);
  }
  return { manifest, catalogs, problems };
}

async function fetchInputs(
  io: Io,
  key: string,
  version: string | null,
  baseUrl: string,
  allowGaps: boolean,
): Promise<Inputs> {
  const base = baseUrl.replace(/\/+$/, '');
  try {
    const manifestUrl = new URL(`${base}/api/v1/read/manifest`);
    if (version !== null && version !== '') manifestUrl.searchParams.set('version', version);
    manifestUrl.searchParams.set('strict', allowGaps ? 'false' : 'true');
    const manifest = await get(io, key, manifestUrl);
    if (manifest.problems.length > 0) return { manifest: null, catalogs: new Map(), problems: manifest.problems };

    const parsed = JSON.parse(manifest.body!) as { version: string; languages: string[] };
    // Pinned to the version the manifest returned, even when the caller did not
    // pin: a release published between the requests would otherwise pair one
    // version's manifest with another's catalogs.
    const catalogs = new Map<string, string>();
    const problems: string[] = [];
    for (const language of parsed.languages) {
      const url = new URL(`${base}/api/v1/read/translations/${encodeURIComponent(language)}`);
      url.searchParams.set('format', 'resolved');
      url.searchParams.set('version', parsed.version);
      const catalog = await get(io, key, url);
      problems.push(...catalog.problems);
      if (catalog.body !== null) catalogs.set(language, catalog.body);
    }
    return { manifest: manifest.body, catalogs, problems };
  } catch (error) {
    return { manifest: null, catalogs: new Map(), problems: [`Could not reach ${base}: ${(error as Error).message}`] };
  }
}

/**
 * One GET. A redirect to another origin is refused, so the key never leaves
 * the server it was given to; a same-origin one is followed up to five times.
 * The 30-second timeout covers the body, which is capped at 5 MiB.
 */
async function get(io: Io, key: string, url: URL): Promise<{ body: string | null; problems: string[] }> {
  const signal = AbortSignal.timeout(30_000);
  let current = url;
  for (let hop = 0; ; hop++) {
    const response = await io.fetch(current, {
      headers: { 'X-Localaze-Key': key, Accept: 'application/json' },
      redirect: 'manual',
      signal,
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      const next = location === null ? null : new URL(location, current);
      await response.body?.cancel().catch(() => undefined);
      if (next === null || next.origin !== url.origin) {
        return { body: null, problems: [`${current.pathname} redirected to ${next?.origin ?? 'nowhere'}, another origin; not followed.`] };
      }
      if (hop >= 5) return { body: null, problems: [`${url.pathname} redirected more than 5 times.`] };
      current = next;
      continue;
    }
    const body = await readCapped(response);
    if (body === null) {
      return { body: null, problems: [`${current.pathname} returned more than ${maxBodyBytes} bytes.`] };
    }
    if (response.status === 200) return { body, problems: [] };
    return { body: null, problems: problemsOf(current, response.status, body) };
  }
}

/** The body as text, or null once it crosses the cap. Read as a stream, so an oversized one is abandoned early. */
async function readCapped(response: Response): Promise<string | null> {
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared > maxBodyBytes) {
    await response.body?.cancel().catch(() => undefined);
    return null;
  }
  if (response.body === null) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBodyBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** The server's RFC 9457 problem, read for its detail and any gaps. */
function problemsOf(url: URL, status: number, body: string): string[] {
  let detail = '';
  const gaps: string[] = [];
  try {
    const problem = JSON.parse(body) as { detail?: unknown; gaps?: unknown };
    if (typeof problem.detail === 'string') detail = `: ${problem.detail}`;
    if (Array.isArray(problem.gaps)) {
      for (const gap of problem.gaps) gaps.push(typeof gap === 'string' ? gap : JSON.stringify(gap));
    }
  } catch {
    // Not a problem document. The status alone says enough.
  }
  const hint = status === 401 || status === 403 ? ' Check the integration key.' : '';
  return [`${url.pathname} returned ${status}${detail === '' ? '.' : detail}${hint}`, ...gaps];
}
