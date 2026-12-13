/**
 * Wraps a user-provided string (e.g. a player name) in Unicode First-Strong-Isolate marks,
 * so an Arabic name inside a German sentence (or the reverse) keeps its own direction
 * and does not reorder the surrounding words or numbers.
 */
export function bidi(s: string): string {
  return `⁨${s}⁩`;
}
