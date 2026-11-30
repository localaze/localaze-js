/**
 * What the generated code promised its call sites, and checking a catalog
 * against it.
 *
 * See `contract/runtime-contract.md` section 4.
 */
import { parseParamType, type LocalazeCatalog, type LocalazeParam, type LocalazeParamType } from './catalog';

/**
 * Keys to the parameters each accessor takes.
 *
 * Emitted into the generated source and never fetched, because it describes the
 * code that was compiled rather than the content that arrives.
 */
export class LocalazeSignature {
  private constructor(readonly keys: ReadonlyMap<string, readonly LocalazeParam[]>) {}

  /**
   * Builds a signature from the compact form generated code emits:
   * `[['inbox.unread', [['count', 'NUMBER']]]]`. Entries rather than an object
   * literal, so no key can be mistaken for `__proto__`.
   */
  static of(
    entries: ReadonlyArray<readonly [string, ReadonlyArray<readonly [string, string]>]>,
  ): LocalazeSignature {
    const keys = new Map<string, LocalazeParam[]>();
    for (const [key, params] of entries) {
      keys.set(
        key,
        params.map(([name, type]) => ({ name, type: parseParamType(type) })),
      );
    }
    return new LocalazeSignature(keys);
  }

  /**
   * Why `catalog` cannot be applied; empty when it can.
   *
   * - A **missing key** is incompatible. Generated code has an accessor for it
   *   and nothing to render.
   * - A parameter whose **name or type** differs is incompatible. `{$count}`
   *   gaining `:number` keeps the key and the name while changing what every
   *   call site passes.
   * - An **added key**, or an **extra parameter** on a known key, is fine. The
   *   signature is a floor, not an equality.
   */
  incompatibilities(catalog: LocalazeCatalog): string[] {
    const problems: string[] = [];
    for (const [key, expected] of this.keys) {
      const message = catalog.messages.get(key);
      if (message === undefined) {
        problems.push(`${key} is missing`);
        continue;
      }
      const declared = new Map<string, LocalazeParamType>();
      for (const param of message.params) declared.set(param.name, param.type);

      for (const param of expected) {
        const actual = declared.get(param.name);
        if (actual === undefined) {
          problems.push(`${key} no longer takes "${param.name}"`);
        } else if (actual !== param.type) {
          problems.push(
            `${key}.${param.name} is now ${actual.toLowerCase()}, generated as ${param.type.toLowerCase()}`,
          );
        }
      }
    }
    return problems;
  }

  accepts(catalog: LocalazeCatalog): boolean {
    return this.incompatibilities(catalog).length === 0;
  }
}
