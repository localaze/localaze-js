/**
 * Semantic versions and the update policy.
 *
 * See `contract/runtime-contract.md` section 5.
 */

/** A semantic version, compared numerically field by field. */
export interface LocalazeVersion {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
}

const FIELD = /^\d+$/;

/**
 * Returns null for anything that is not `major.minor.patch`.
 *
 * A malformed version is refused rather than coerced, because guessing what
 * `latest` or `2.0` meant is how a major update gets applied by accident.
 */
export function parseVersion(raw: string | null | undefined): LocalazeVersion | null {
  if (typeof raw !== 'string') return null;
  const fields = raw.trim().split('.');
  if (fields.length !== 3 || !fields.every((field) => FIELD.test(field))) return null;
  const [major, minor, patch] = fields.map(Number) as [number, number, number];
  if (![major, minor, patch].every(Number.isSafeInteger)) return null;
  return { major, minor, patch };
}

/**
 * String comparison would put `1.10.0` below `1.9.0`, which only shows up once a
 * project has shipped ten minor releases.
 */
export function compareVersions(a: LocalazeVersion, b: LocalazeVersion): number {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

/**
 * Which updates an app is willing to take.
 *
 * A major release is refused under every policy, including `range`. `LZ-62`
 * defines major as signature-breaking by construction.
 */
export interface LocalazeUpdatePolicy {
  readonly name: string;
  /** Whether this policy would make a request at all. Only `none` would not. */
  readonly fetches: boolean;
  /**
   * Whether `candidate` may replace `current`. Already known: the candidate is
   * greater and has the same major.
   */
  permits(current: LocalazeVersion, candidate: LocalazeVersion): boolean;
}

export const LocalazeUpdatePolicy = Object.freeze({
  /** Never fetch. The app ships with what it was built with. */
  none: Object.freeze<LocalazeUpdatePolicy>({
    name: 'none',
    fetches: false,
    permits: () => false,
  }),

  /** Wording fixes only. */
  patchOnly: Object.freeze<LocalazeUpdatePolicy>({
    name: 'patchOnly',
    fetches: true,
    permits: (current, candidate) => current.minor === candidate.minor,
  }),

  /**
   * Wording fixes and added keys. The default, and exactly the set that leaves
   * every existing call site valid.
   */
  minorAndPatch: Object.freeze<LocalazeUpdatePolicy>({
    name: 'minorAndPatch',
    fetches: true,
    permits: () => true,
  }),

  /** Same major, and within `from` and `to` inclusive. */
  range({ from, to }: { from: string; to: string }): LocalazeUpdatePolicy {
    return Object.freeze<LocalazeUpdatePolicy>({
      name: `range(${from}..${to})`,
      fetches: true,
      permits: (_current, candidate) => {
        const lower = parseVersion(from);
        const upper = parseVersion(to);
        if (lower === null || upper === null) return false;
        return compareVersions(candidate, lower) >= 0 && compareVersions(candidate, upper) <= 0;
      },
    });
  },
});

/**
 * Whether `candidate` may replace `current` under `policy`.
 *
 * Three gates: the policy fetches at all, the candidate is newer, and the major
 * matches. The major gate sits outside the policy on purpose, so no policy can
 * forget it.
 */
export function versionAccepts(
  current: string | null | undefined,
  candidate: string | null | undefined,
  policy: LocalazeUpdatePolicy,
): boolean {
  if (!policy.fetches) return false;
  const from = parseVersion(current);
  const to = parseVersion(candidate);
  if (from === null || to === null) return false;
  if (compareVersions(to, from) <= 0) return false;
  if (to.major !== from.major) return false;
  return policy.permits(from, to);
}
