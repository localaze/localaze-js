/**
 * The resolved message shape, and parsing it.
 *
 * Catalogs arrive already parsed by the server, as variants and typed parameter
 * references. Nothing here parses MessageFormat 2, so no MF2 library ships to a
 * device.
 *
 * See `contract/runtime-contract.md` section 2.
 */

/** The three types a parameter can have. Upper case, as on the wire. */
export type LocalazeParamType = 'STRING' | 'NUMBER' | 'DATETIME';

/**
 * An unknown type reads as a string rather than failing, so a newer server
 * cannot break an older SDK.
 */
export function parseParamType(wire: unknown): LocalazeParamType {
  return wire === 'NUMBER' || wire === 'DATETIME' ? wire : 'STRING';
}

/** A parameter, with the type its MF2 function annotation implied. */
export interface LocalazeParam {
  readonly name: string;
  readonly type: LocalazeParamType;
}

/** Literal text, or a reference to a parameter. */
export type LocalazePart =
  | { readonly text: string }
  | { readonly variable: string; readonly type: LocalazeParamType };

/** A message resolved into parts and variants. */
export interface LocalazeMessage {
  /** Parameters the message selects on. Empty for a simple message. */
  readonly selectors: readonly string[];
  /** Every parameter, with its type. */
  readonly params: readonly LocalazeParam[];
  /** Variant category to its ordered parts. A simple message has only `*`. */
  readonly variants: ReadonlyMap<string, readonly LocalazePart[]>;
}

/** One language's messages, and the release they came from. */
export interface LocalazeCatalog {
  readonly version: string;
  /** A `Map`, not an object, so a key such as `__proto__` is only a key. */
  readonly messages: ReadonlyMap<string, LocalazeMessage>;
}

export const emptyCatalog: LocalazeCatalog = Object.freeze({
  version: '0.0.0',
  messages: new Map<string, LocalazeMessage>(),
});

/**
 * The parts for `category`, falling back to the catch-all.
 *
 * `LZ-07` guarantees `*` is present on every message, which is what makes this
 * fallback safe rather than optimistic.
 */
export function partsFor(
  message: LocalazeMessage,
  category: string | null | undefined,
): readonly LocalazePart[] | undefined {
  if (category != null) {
    const exact = message.variants.get(category);
    if (exact !== undefined) return exact;
  }
  return message.variants.get('*');
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function entries(value: JsonObject): [string, unknown][] {
  return Object.keys(value).map((key) => [key, value[key]]);
}

function parseMessage(raw: unknown): LocalazeMessage | null {
  if (!isObject(raw) || !isObject(raw.variants)) return null;

  const variants = new Map<string, LocalazePart[]>();
  for (const [category, rawParts] of entries(raw.variants)) {
    if (!Array.isArray(rawParts)) continue;
    const parts: LocalazePart[] = [];
    for (const rawPart of rawParts) {
      if (!isObject(rawPart)) continue;
      if (typeof rawPart.text === 'string') {
        parts.push({ text: rawPart.text });
      } else if (typeof rawPart.var === 'string') {
        parts.push({ variable: rawPart.var, type: parseParamType(rawPart.type) });
      }
      // A part with neither is dropped here rather than carried and skipped
      // later; the effect a caller sees is the same and the model stays clean.
    }
    variants.set(category, parts);
  }
  if (variants.size === 0) return null;

  const selectors = Array.isArray(raw.selectors)
    ? raw.selectors.filter((s): s is string => typeof s === 'string')
    : [];
  const params: LocalazeParam[] = [];
  if (Array.isArray(raw.params)) {
    for (const entry of raw.params) {
      if (isObject(entry) && typeof entry.name === 'string') {
        params.push({ name: entry.name, type: parseParamType(entry.type) });
      }
    }
  }
  return { selectors, params, variants };
}

/**
 * Parses a catalog, returning null rather than throwing.
 *
 * A catalog file and a read-API response body have the same shape, so a
 * bundled asset and a fetched payload go through this one parser. Malformed
 * JSON, a missing `messages` object, and a body that is not an object all
 * return null, and the caller keeps whatever it already had.
 */
export function parseCatalog(body: string, fallbackVersion?: string): LocalazeCatalog | null {
  let decoded: unknown;
  try {
    decoded = JSON.parse(body);
  } catch {
    return null;
  }
  if (!isObject(decoded) || !isObject(decoded.messages)) return null;

  const messages = new Map<string, LocalazeMessage>();
  for (const [key, raw] of entries(decoded.messages)) {
    const message = parseMessage(raw);
    if (message !== null) messages.set(key, message);
  }
  const version = decoded.version;
  return {
    version: typeof version === 'string' ? version : (fallbackVersion ?? '0.0.0'),
    messages,
  };
}
