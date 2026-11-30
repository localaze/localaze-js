/**
 * The network seam.
 *
 * An interface rather than a direct `fetch`, so every failure row in the
 * contract is reachable with a fake. See `contract/runtime-contract.md`
 * section 10.
 */

/** What came back. Never an exception. */
export interface LocalazeResponse {
  /** HTTP status; 0 for a request that never completed. */
  readonly status: number;
  readonly body?: string | null;
  readonly etag?: string | null;
  /** Why the request never completed, when status is 0. */
  readonly error?: unknown;
}

/** One GET, with headers. Implementations must not throw or reject. */
export interface LocalazeTransport {
  get(url: string, headers: Readonly<Record<string, string>>): Promise<LocalazeResponse>;
}

/** A request that never completed. */
export function failedResponse(error: unknown): LocalazeResponse {
  return { status: 0, body: null, etag: null, error };
}
