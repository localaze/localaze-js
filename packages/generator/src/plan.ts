/**
 * Everything the generator decides before it writes a line of TypeScript.
 *
 * The checks of `contract/generator-contract.md` §4 all live here, so the
 * emitter receives a plan that is already known to compile. Nothing in this
 * file touches the network or the filesystem.
 */

export type ParamType = 'STRING' | 'NUMBER' | 'DATETIME';

export interface PlannedParam {
  /** The name the catalog uses, passed to the runtime unchanged. */
  readonly name: string;
  /** The lower-camel identifier the accessor declares. */
  readonly identifier: string;
  readonly type: ParamType;
}

export interface PlannedKey {
  readonly key: string;
  readonly accessor: string;
  readonly params: readonly PlannedParam[];
  /** The parameter the message selects on, or null for a simple message. */
  readonly selector: string | null;
  /** The source-language text, for the documentation comment. */
  readonly preview: string;
}

export interface PlannedPlural {
  readonly language: string;
  /** Category and condition, sorted by category name. */
  readonly categories: ReadonlyArray<readonly [string, string]>;
}

export interface GenerationPlan {
  readonly environment: string;
  readonly version: string;
  readonly contentHash: string;
  readonly sourceLanguage: string;
  /** The manifest's languages, in its order. */
  readonly languages: readonly string[];
  readonly keys: readonly PlannedKey[];
  readonly plurals: readonly PlannedPlural[];
  /** Language to the catalog exactly as it was read. */
  readonly catalogs: ReadonlyMap<string, string>;
}

export interface PlanResult {
  readonly plan: GenerationPlan | null;
  /** Each one fails generation. */
  readonly problems: readonly string[];
  /** Reported, not fatal. Only `--allow-gaps` produces these. */
  readonly warnings: readonly string[];
}

/**
 * Members of the generated type, plus members a base type already has on at
 * least one platform. Reserved on every platform alike.
 */
export const reservedAccessors: ReadonlySet<string> = new Set([
  'runtime',
  'forLocale',
  'supportedLocales',
  'sourceLocale',
  'generatedFrom',
  'contentHash',
  'hashCode',
  'toString',
  'equals',
  'runtimeType',
  'noSuchMethod',
]);

const TYPES: ReadonlySet<string> = new Set(['STRING', 'NUMBER', 'DATETIME']);
const OPERANDS: ReadonlySet<string> = new Set(['n', 'i', 'v']);
const IDENTIFIER = /^[A-Za-z][A-Za-z0-9]*$/;
const RULE_CHARACTERS = /^[niv0-9\s()%=!<>&|]*$/;
const CATEGORY = /^[a-z]+$/;
/**
 * The platform's own pattern for a language tag (`LanguageRequest`). A language
 * becomes a file name under `--assets` and part of an identifier, so nothing
 * outside it is ever written.
 */
export const LANGUAGE = /^[a-z]{2}(-[A-Za-z0-9]{2,8})*$/;
const PREVIEW_LENGTH = 80;

/** `auth.sign_out` becomes `authSignOut`. The same rule names parameters. */
export function lowerCamel(raw: string): string {
  let out = '';
  for (const segment of raw.split(/[._-]/)) {
    if (segment === '') continue;
    const head = segment.slice(0, 1);
    out += (out === '' ? head.toLowerCase() : head.toUpperCase()) + segment.slice(1);
  }
  return out;
}

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const own = (object: Json, key: string) => Object.prototype.hasOwnProperty.call(object, key);

interface ManifestKey {
  readonly key: string;
  readonly params: ReadonlyArray<readonly [string, ParamType]>;
  readonly selects: boolean;
}

/**
 * Plans generation from a manifest and one catalog per language, each the raw
 * text the server returned or a build saved.
 */
export function plan(input: {
  manifest: string;
  catalogs: ReadonlyMap<string, string>;
  allowGaps?: boolean;
}): PlanResult {
  const problems: string[] = [];
  const warnings: string[] = [];

  const parsed = decode(input.manifest, 'The manifest', problems);
  if (parsed === null) return { plan: null, problems, warnings };

  const version = requiredString(parsed, 'version', problems);
  const sourceLanguage = requiredString(parsed, 'sourceLanguage', problems);
  const languages = requiredStrings(parsed.languages, 'languages', problems);
  const keys = manifestKeys(parsed.keys, problems);
  const rules = pluralRules(parsed.pluralRules, problems);
  if (problems.length === 0) checkLanguages(sourceLanguage, languages, problems);
  if (problems.length > 0) return { plan: null, problems, warnings };

  const messages = new Map<string, Json>();
  for (const language of languages) {
    const raw = input.catalogs.get(language);
    if (raw === undefined) {
      problems.push(`No catalog for language "${language}".`);
      continue;
    }
    const catalog = decode(raw, `The "${language}" catalog`, problems);
    if (catalog === null) continue;
    if (catalog.version !== version) {
      problems.push(
        `The "${language}" catalog is version ${String(catalog.version)}, but the manifest is ${version}.`,
      );
    }
    if (!isObject(catalog.messages)) {
      problems.push(`The "${language}" catalog has no "messages".`);
      continue;
    }
    messages.set(language, catalog.messages);
  }

  for (const key of keys) {
    for (const [language, body] of messages) {
      if (!own(body, key.key)) {
        (input.allowGaps === true ? warnings : problems).push(`${key.key} is missing in ${language}.`);
      }
    }
  }

  const planned = planKeys(keys, sourceLanguage, languages, messages, problems);
  const plurals = planPlurals(languages, rules, problems);
  if (problems.length > 0) return { plan: null, problems, warnings };

  return {
    plan: {
      environment: typeof parsed.environment === 'string' ? parsed.environment : 'unknown',
      version,
      contentHash: typeof parsed.contentHash === 'string' ? parsed.contentHash : '',
      sourceLanguage,
      languages,
      keys: planned,
      plurals,
      catalogs: new Map(languages.map((language) => [language, input.catalogs.get(language)!])),
    },
    problems,
    warnings,
  };
}

/** Every language matches the platform's pattern, and the source is among them. */
function checkLanguages(sourceLanguage: string, languages: readonly string[], problems: string[]): void {
  for (const language of new Set([sourceLanguage, ...languages])) {
    if (!LANGUAGE.test(language)) {
      problems.push(`Language ${JSON.stringify(language)} is not a language tag (${LANGUAGE.source}).`);
    }
  }
  if (!languages.includes(sourceLanguage)) {
    problems.push(`The source language "${sourceLanguage}" is not one of the manifest's languages (${languages.join(', ')}).`);
  }
}

function planKeys(
  keys: readonly ManifestKey[],
  sourceLanguage: string,
  languages: readonly string[],
  messages: ReadonlyMap<string, Json>,
  problems: string[],
): PlannedKey[] {
  const planned: PlannedKey[] = [];
  const owners = new Map<string, string>();

  for (const key of keys) {
    const accessor = lowerCamel(key.key);
    if (!IDENTIFIER.test(accessor)) {
      problems.push(
        `Key "${key.key}" gives no valid accessor name ("${accessor}"). ` +
          'Use ASCII letters and digits, starting with a letter.',
      );
    } else if (reservedAccessors.has(accessor)) {
      problems.push(`Key "${key.key}" would generate "${accessor}", which is reserved.`);
    } else if (owners.has(accessor)) {
      problems.push(`Keys "${owners.get(accessor)}" and "${key.key}" both generate the accessor "${accessor}".`);
    } else {
      owners.set(accessor, key.key);
    }

    const params: PlannedParam[] = [];
    const seen = new Map<string, string>();
    for (const [name, type] of key.params) {
      const identifier = lowerCamel(name);
      if (!IDENTIFIER.test(identifier)) {
        problems.push(`Parameter "${name}" of "${key.key}" gives no valid identifier ("${identifier}").`);
      } else if (seen.has(identifier)) {
        problems.push(`Parameters "${seen.get(identifier)}" and "${name}" of "${key.key}" both generate "${identifier}".`);
      } else {
        seen.set(identifier, name);
      }
      params.push({ name, identifier, type });
    }

    const reference = referenceMessage(key.key, sourceLanguage, languages, messages);
    planned.push({
      key: key.key,
      accessor,
      params,
      selector: key.selects ? selectorOf(key, reference, problems) : null,
      preview: preview(reference),
    });
  }
  return planned;
}

/** The source language's message, or the first language that has the key. */
function referenceMessage(
  key: string,
  sourceLanguage: string,
  languages: readonly string[],
  messages: ReadonlyMap<string, Json>,
): Json | null {
  for (const language of [sourceLanguage, ...languages]) {
    const body = messages.get(language);
    if (body !== undefined && own(body, key) && isObject(body[key])) return body[key] as Json;
  }
  return null;
}

function selectorOf(key: ManifestKey, reference: Json | null, problems: string[]): string | null {
  const selectors = reference?.selectors;
  if (!Array.isArray(selectors) || selectors.length === 0 || typeof selectors[0] !== 'string') {
    problems.push(`"${key.key}" selects, but no catalog names its selector.`);
    return null;
  }
  const name = selectors[0];
  const declared = key.params.find(([param]) => param === name);
  if (declared === undefined) {
    problems.push(`"${key.key}" selects on $${name}, which the manifest does not declare.`);
    return null;
  }
  if (declared[1] !== 'NUMBER') {
    problems.push(`"${key.key}" selects on $${name}, a ${declared[1]}. Only NUMBER selection runs on device.`);
    return null;
  }
  return name;
}

/** The `*` variant as text, variables as `{$name}`, on one line. */
function preview(message: Json | null): string {
  const variants = message?.variants;
  const parts = isObject(variants) ? variants['*'] : undefined;
  if (!Array.isArray(parts)) return '';

  let out = '';
  for (const part of parts) {
    if (!isObject(part)) continue;
    if (typeof part.text === 'string') out += part.text;
    else if (typeof part.var === 'string') out += `{$${part.var}}`;
  }
  const line = out.replace(/[\r\n\t]+/g, ' ');
  if (line.length <= PREVIEW_LENGTH) return line;

  // Never cut a surrogate pair in half: a lone surrogate is not text.
  let end = PREVIEW_LENGTH;
  const last = line.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return `${line.slice(0, end)}…`;
}

function planPlurals(
  languages: readonly string[],
  rules: ReadonlyMap<string, ReadonlyArray<readonly [string, string]>>,
  problems: string[],
): PlannedPlural[] {
  const plurals: PlannedPlural[] = [];
  for (const language of languages) {
    const categories = rules.get(language) ?? [];
    for (const [category, condition] of categories) {
      if (!CATEGORY.test(category)) {
        problems.push(`The "${language}" plural rules name an unrecognised category "${category}".`);
      }
      const unknown = new Set(
        (condition.match(/[A-Za-z_]+/g) ?? []).filter((token) => !OPERANDS.has(token)),
      );
      if (unknown.size > 0) {
        problems.push(
          `The "${language}" rule for "${category}" uses ${[...unknown].join(', ')}. Only n, i and v are supported.`,
        );
      } else if (!RULE_CHARACTERS.test(condition)) {
        problems.push(`The "${language}" rule for "${category}" is not a recognised condition: ${condition}`);
      }
    }
    plurals.push({ language, categories });
  }
  return plurals;
}

// ── Parsing ──────────────────────────────────────────────────────────────────

function decode(raw: string, what: string, problems: string[]): Json | null {
  try {
    const decoded: unknown = JSON.parse(raw);
    if (isObject(decoded)) return decoded;
    problems.push(`${what} is not a JSON object.`);
  } catch (error) {
    problems.push(`${what} is not valid JSON: ${(error as Error).message}`);
  }
  return null;
}

function requiredString(json: Json, field: string, problems: string[]): string {
  const value = json[field];
  if (typeof value === 'string' && value !== '') return value;
  problems.push(`The manifest has no "${field}".`);
  return '';
}

function requiredStrings(value: unknown, field: string, problems: string[]): string[] {
  if (Array.isArray(value) && value.length > 0 && value.every((e) => typeof e === 'string')) {
    return value as string[];
  }
  problems.push(`The manifest has no "${field}".`);
  return [];
}

function manifestKeys(value: unknown, problems: string[]): ManifestKey[] {
  if (!Array.isArray(value)) {
    problems.push('The manifest has no "keys".');
    return [];
  }
  const keys: ManifestKey[] = [];
  for (const entry of value) {
    if (!isObject(entry) || typeof entry.key !== 'string' || !Array.isArray(entry.params)) {
      problems.push(`The manifest has a key entry it cannot read: ${JSON.stringify(entry)}`);
      continue;
    }
    const params: Array<readonly [string, ParamType]> = [];
    for (const param of entry.params) {
      if (isObject(param) && typeof param.name === 'string' && typeof param.type === 'string' && TYPES.has(param.type)) {
        params.push([param.name, param.type as ParamType]);
      } else {
        problems.push(`"${entry.key}" declares a parameter it cannot read: ${JSON.stringify(param)}`);
      }
    }
    keys.push({ key: entry.key, params, selects: entry.selects === true });
  }
  return keys;
}

function pluralRules(
  value: unknown,
  problems: string[],
): Map<string, ReadonlyArray<readonly [string, string]>> {
  const rules = new Map<string, ReadonlyArray<readonly [string, string]>>();
  if (value === undefined || value === null) return rules;
  if (!isObject(value)) {
    problems.push('The manifest\'s "pluralRules" is not an object.');
    return rules;
  }
  for (const language of Object.keys(value)) {
    const categories = value[language];
    if (!isObject(categories)) {
      problems.push(`The manifest has plural rules it cannot read for "${language}".`);
      continue;
    }
    // Name order, per generator-contract.md §7, so every platform agrees.
    const entries = Object.keys(categories)
      .filter((category) => typeof categories[category] === 'string')
      .map((category) => [category, categories[category] as string] as const)
      .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    rules.set(language, entries);
  }
  return rules;
}
