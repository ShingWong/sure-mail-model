// Canonical flag vocabulary and normalization.
//
// IMAP spells system flags as `\Seen`, `\Answered`, `\Flagged`, `\Deleted`,
// `\Draft` and `\Recent`. The store keeps the bare lowercase token; custom
// keywords (for example `$Forwarded`) are preserved. Order is stable so a
// re-sync does not produce a spurious JSON diff.

export const FLAG_VOCABULARY = [
  "seen",
  "answered",
  "flagged",
  "deleted",
  "draft",
  "recent",
] as const;

export type KnownFlag = (typeof FLAG_VOCABULARY)[number];
export type Flag = KnownFlag | (string & {});

const KNOWN_ORDER = new Map<string, number>(
  FLAG_VOCABULARY.map((flag, index) => [flag, index]),
);

/** Normalize one flag; null means "drop it". */
export function normalizeFlag(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  let flag = value.trim().toLowerCase();
  while (flag.startsWith("\\")) flag = flag.slice(1);
  if (flag === "") return null;
  return flag;
}

/**
 * Normalize a flag set: drop empties, deduplicate, put known system flags in
 * vocabulary order, then custom keywords alphabetically.
 */
export function normalizeFlags(
  values: Iterable<string | null | undefined> | null | undefined,
): string[] {
  if (values == null) return [];
  const seen = new Set<string>();
  for (const value of values) {
    const flag = normalizeFlag(value);
    if (flag !== null) seen.add(flag);
  }
  return [...seen].sort((a, b) => {
    const ai = KNOWN_ORDER.get(a);
    const bi = KNOWN_ORDER.get(b);
    if (ai !== undefined && bi !== undefined) return ai - bi;
    if (ai !== undefined) return -1;
    if (bi !== undefined) return 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });
}

export function hasFlag(flags: readonly string[], flag: string): boolean {
  const normalized = normalizeFlag(flag);
  return normalized !== null && flags.includes(normalized);
}

export function addFlag(flags: readonly string[], flag: string): string[] {
  return normalizeFlags([...flags, flag]);
}

export function removeFlag(flags: readonly string[], flag: string): string[] {
  const normalized = normalizeFlag(flag);
  if (normalized === null) return normalizeFlags(flags);
  return normalizeFlags(flags.filter((item) => item !== normalized));
}
