/**
 * Puzzle numbering.
 *
 * There is ONE global puzzle day, defined by the calendar in Seattle
 * (America/Los_Angeles, including daylight saving). Every player in the world
 * switches to the next puzzle at the same instant: midnight Pacific time.
 * Puzzle #1 is the epoch date below.
 *
 * Never change EPOCH_DATE or PUZZLE_TIME_ZONE after launch: they renumber
 * (or re-time) every puzzle. (Moved once, before the public launch, from
 * 2026-12-16 to 2026-12-24; browsers clear pre-launch progress on their next
 * visit: see EPOCH_DATE in apps/web/src/lib/storage.ts.)
 */
export const PUZZLE_TIME_ZONE = "America/Los_Angeles";
export const EPOCH_DATE = "2026-12-24";

/**
 * Results finished before this instant are pre-launch testing: browsers clear
 * them once (apps/web/src/lib/storage.ts) and account sync ignores them
 * (`sinceProgressReset`). Set it to the release time whenever EPOCH_DATE
 * moves before launch: `pnpm launch:reset <YYYY-MM-DD>` updates both.
 */
export const PROGRESS_RESET_AT = "2026-12-24T23:30:00Z";

const MS_PER_DAY = 86_400_000;
const EPOCH_UTC_MS = Date.parse(`${EPOCH_DATE}T00:00:00Z`);

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PUZZLE_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

const HOUR_MS = 3_600_000;

/** Wall-clock fields of `date` in the puzzle time zone, straight from Intl (slow). */
function intlParts(date: Date) {
  const f: Partial<Record<Intl.DateTimeFormatPartTypes, number>> = {};
  for (const p of partsFormatter.formatToParts(date)) f[p.type] = Number(p.value);
  return {
    year: f.year ?? Number.NaN,
    month: f.month ?? Number.NaN,
    day: f.day ?? Number.NaN,
    hour: f.hour ?? Number.NaN,
    minute: f.minute ?? Number.NaN,
    second: f.second ?? Number.NaN,
  };
}

/**
 * The zone's UTC offset for each UTC hour, cached. Seattle's offset is a whole
 * number of hours and only changes on a UTC hour (2am local), so one Intl call
 * per hour is exact; day.test.ts checks it against Intl across a year.
 */
const offsetByHour = new Map<number, number>();
function offsetForHour(hour: number): number {
  let offset = offsetByHour.get(hour);
  if (offset === undefined) {
    if (offsetByHour.size >= 20_000) offsetByHour.clear();
    const p = intlParts(new Date(hour * HOUR_MS));
    offset = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - hour * HOUR_MS;
    offsetByHour.set(hour, offset);
  }
  return offset;
}

/** Wall-clock fields of `date` in the puzzle time zone. */
function zonedParts(date: Date) {
  const ms = date.getTime();
  const wall = new Date(ms + offsetForHour(Math.floor(ms / HOUR_MS)));
  return {
    year: wall.getUTCFullYear(),
    month: wall.getUTCMonth() + 1,
    day: wall.getUTCDate(),
    hour: wall.getUTCHours(),
    minute: wall.getUTCMinutes(),
    second: wall.getUTCSeconds(),
  };
}

/** For tests: the same fields computed directly with Intl. */
export const intlZonedPartsForTest = intlParts;
export const zonedPartsForTest = zonedParts;

/** Offset of the puzzle time zone from UTC at `date`, in ms (e.g. -8h for PST). */
function zoneOffsetMs(date: Date): number {
  const p = zonedParts(date);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wallAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Puzzle number in effect at the instant `now` (Pacific calendar day). */
export function puzzleNumberAt(now: Date = new Date()): number {
  const p = zonedParts(now);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day) - EPOCH_UTC_MS) / MS_PER_DAY) + 1;
}

/** The instant puzzle `n` unlocks: midnight Pacific on its date. */
export function puzzleStartsAt(n: number): Date {
  const dateUtcMs = EPOCH_UTC_MS + (n - 1) * MS_PER_DAY;
  // Midnight is never inside a DST transition (those happen at 2am), so the
  // offset at 08:00 UTC that day — always within the same Pacific date's
  // first hours — is the offset in effect at midnight.
  const offset = zoneOffsetMs(new Date(dateUtcMs + 8 * 3_600_000));
  return new Date(dateUtcMs - offset);
}

/** Milliseconds until the next puzzle unlocks (next midnight in Seattle). */
export function msUntilNextPuzzle(now: Date = new Date()): number {
  return puzzleStartsAt(puzzleNumberAt(now) + 1).getTime() - now.getTime();
}

/**
 * The highest puzzle number that may be published at `now`. `aheadDays` of
 * future puzzles are included so a delayed deploy never leaves players
 * without a puzzle at midnight; their answers are visible early to anyone who
 * looks, which is the accepted trade-off of client-side answers.
 */
export function latestPublishablePuzzleNumber(now: Date = new Date(), aheadDays = 1): number {
  return puzzleNumberAt(now) + aheadDays;
}

/** Calendar date (YYYY-MM-DD, Pacific) that puzzle `n` belongs to. */
export function dateForPuzzleNumber(n: number): string {
  return new Date(EPOCH_UTC_MS + (n - 1) * MS_PER_DAY).toISOString().slice(0, 10);
}
