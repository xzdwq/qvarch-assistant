/** ISO dates of git (`%aI`) compare as text — the earliest / latest of a non-empty list. */

export function earliestDate<T>(items: T[], dateOf: (item: T) => string): string {
  return items.reduce((min, item) => (dateOf(item) < min ? dateOf(item) : min), dateOf(items[0]));
}

export function latestDate<T>(items: T[], dateOf: (item: T) => string): string {
  return items.reduce((max, item) => (dateOf(item) > max ? dateOf(item) : max), dateOf(items[0]));
}

/**
 * The lower bound of a patch-id walk: `since`, but not older than `windowDays` before `now`. `git log -p`
 * over years of history takes minutes; older content is matched by subject + author date (no diff — cheap).
 */
export function boundedPatchIdSince(since: string, windowDays: number, now: Date): string {
  const floor = new Date(now.getTime() - windowDays * 86400000).toISOString();
  return since > floor ? since : floor;
}
