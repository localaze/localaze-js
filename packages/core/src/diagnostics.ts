/**
 * Reporting what went wrong without throwing.
 *
 * See `contract/runtime-contract.md` section 8.
 */

/** Called with a message naming what failed and why, and the error if any. */
export type LocalazeDiagnostic = (message: string, error?: unknown) => void;

/**
 * Wraps the app's `onDiagnostic`, so a throwing one cannot take the app with
 * it. Every swallowed failure goes through here.
 *
 * @internal
 */
export class Diagnostics {
  constructor(private readonly sink: LocalazeDiagnostic | undefined) {}

  report(message: string, error?: unknown): void {
    const sink = this.sink;
    if (sink === undefined) return;
    try {
      sink(message, error);
    } catch {
      // A broken diagnostic must not break the app.
    }
  }
}

/**
 * What the last fetch did.
 *
 * - `none` — nothing has been fetched yet
 * - `applied` — a newer catalog passed every check
 * - `upToDate` — the server and the app already agree, or the server answered 304
 * - `refusedByPolicy` — a newer version exists and the policy does not take it
 * - `refusedBySignature` — the catalog no longer fits the generated code
 * - `failed` — the network, the server or the payload let us down
 */
export type LocalazeFetchOutcome =
  | 'none'
  | 'applied'
  | 'upToDate'
  | 'refusedByPolicy'
  | 'refusedBySignature'
  | 'failed';

/** The outcome of a fetch, readable so an app can report it rather than guess. */
export interface LocalazeFetchStatus {
  readonly outcome: LocalazeFetchOutcome;
  /** Why, in words. Absent when the outcome says it all. */
  readonly detail?: string;
  /** The version the outcome is about, when there is one. */
  readonly version?: string;
}

/** Before any fetch. */
export const idleFetchStatus: LocalazeFetchStatus = Object.freeze({ outcome: 'none' });
