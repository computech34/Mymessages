import { prisma } from "@/lib/prisma";

export const DEFAULT_TIMEZONE =
  process.env.APP_TIMEZONE || "Africa/Nairobi";

export type PrefixStatus = "observed" | "predicted" | "confirmed";
export type PositionMode = "FIXED" | "ALPHA_INC" | "NUM_INC";

export interface SeriesRuleConfig {
  seriesIdentifier: string;
  pos1Mode: PositionMode;
  pos1Step: number;
  pos1Min: string;
  pos1Max: string;
  pos2Mode: PositionMode;
  pos2Step: number;
  pos2Min: string;
  pos2Max: string;
  pos3Mode: PositionMode;
  pos3Step: number;
  pos3Min: string;
  pos3Max: string;
  nextSeries: string | null;
  transitionStartPrefix: string | null;
  isActive: boolean;
}

const HISTORICAL_OBSERVATIONS: Array<{
  calendarDate: string;
  prefix: string;
  seriesIdentifier: string;
  notes: string;
}> = [
  {
    calendarDate: "2026-12-30",
    prefix: "ULU",
    seriesIdentifier: "UL-SERIES",
    notes: "Historical observation (30 Dec 2026)",
  },
  {
    calendarDate: "2026-12-31",
    prefix: "ULV",
    seriesIdentifier: "UL-SERIES",
    notes: "Historical observation (31 Dec 2026)",
  },
  {
    calendarDate: "2027-01-01",
    prefix: "VA1",
    seriesIdentifier: "V-SERIES",
    notes: "Observed series transition to V-SERIES (1 Jan 2027)",
  },
];

const DEFAULT_RULES: SeriesRuleConfig[] = [
  {
    seriesIdentifier: "UL-SERIES",
    pos1Mode: "FIXED",
    pos1Step: 0,
    pos1Min: "U",
    pos1Max: "U",
    pos2Mode: "FIXED",
    pos2Step: 0,
    pos2Min: "L",
    pos2Max: "L",
    pos3Mode: "ALPHA_INC",
    pos3Step: 1,
    pos3Min: "A",
    pos3Max: "V",
    nextSeries: "V-SERIES",
    transitionStartPrefix: "VA1",
    isActive: true,
  },
  {
    seriesIdentifier: "V-SERIES",
    pos1Mode: "FIXED",
    pos1Step: 0,
    pos1Min: "V",
    pos1Max: "V",
    pos2Mode: "ALPHA_INC",
    pos2Step: 1,
    pos2Min: "A",
    pos2Max: "Z",
    pos3Mode: "NUM_INC",
    pos3Step: 1,
    pos3Min: "1",
    pos3Max: "9",
    nextSeries: "X-SERIES",
    transitionStartPrefix: "XA1",
    isActive: true,
  },
  {
    seriesIdentifier: "X-SERIES",
    pos1Mode: "FIXED",
    pos1Step: 0,
    pos1Min: "X",
    pos1Max: "X",
    pos2Mode: "ALPHA_INC",
    pos2Step: 1,
    pos2Min: "A",
    pos2Max: "Z",
    pos3Mode: "NUM_INC",
    pos3Step: 1,
    pos3Min: "1",
    pos3Max: "9",
    nextSeries: null,
    transitionStartPrefix: null,
    isActive: true,
  },
];

/**
 * Returns YYYY-MM-DD for the given instant in the configured timezone (default Africa/Nairobi).
 */
export function getNairobiDateString(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIMEZONE
): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/**
 * Adds a signed integer number of days to a YYYY-MM-DD calendar date.
 */
export function addDaysToCalendarDate(
  calendarDate: string,
  days: number
): string {
  const [y, m, d] = calendarDate.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

export function isValidThreeCharPrefix(prefix: string): boolean {
  return /^[A-Z0-9]{3}$/.test(prefix);
}

function stepChar(
  ch: string,
  mode: PositionMode,
  step: number,
  minCh: string,
  maxCh: string
): { next: string; overflowed: boolean } {
  if (mode === "FIXED" || step === 0) {
    return { next: ch, overflowed: false };
  }

  if (mode === "ALPHA_INC") {
    const minCode = minCh.charCodeAt(0);
    const maxCode = maxCh.charCodeAt(0);
    const curCode = ch.charCodeAt(0);
    const nextCode = curCode + step;
    if (nextCode > maxCode) {
      return { next: String.fromCharCode(minCode), overflowed: true };
    }
    return { next: String.fromCharCode(nextCode), overflowed: false };
  }

  // NUM_INC
  const minNum = parseInt(minCh, 10);
  const maxNum = parseInt(maxCh, 10);
  const curNum = parseInt(ch, 10);
  if (Number.isNaN(curNum)) {
    return { next: minCh, overflowed: false };
  }
  const nextNum = curNum + step;
  if (nextNum > maxNum) {
    return { next: String(minNum), overflowed: true };
  }
  return { next: String(nextNum), overflowed: false };
}

/**
 * Computes the next 3-character prefix from a previous prefix using per-position rules.
 * Supports independent position progression and series transitions (e.g. V-SERIES -> XA1).
 */
export function computeNextPrefix(
  currentPrefix: string,
  rule: SeriesRuleConfig
): {
  nextPrefix: string;
  nextSeriesIdentifier: string;
  transitioned: boolean;
} {
  const [c1, c2, c3] = currentPrefix.toUpperCase().split("");

  const r1 = stepChar(
    c1,
    rule.pos1Mode,
    rule.pos1Step,
    rule.pos1Min,
    rule.pos1Max
  );
  const r2 = stepChar(
    c2,
    rule.pos2Mode,
    rule.pos2Step,
    rule.pos2Min,
    rule.pos2Max
  );
  const r3 = stepChar(
    c3,
    rule.pos3Mode,
    rule.pos3Step,
    rule.pos3Min,
    rule.pos3Max
  );

  const anyOverflow = r1.overflowed || r2.overflowed || r3.overflowed;

  if (anyOverflow && rule.nextSeries && rule.transitionStartPrefix) {
    return {
      nextPrefix: rule.transitionStartPrefix.toUpperCase(),
      nextSeriesIdentifier: rule.nextSeries,
      transitioned: true,
    };
  }

  return {
    nextPrefix: `${r1.next}${r2.next}${r3.next}`,
    nextSeriesIdentifier: rule.seriesIdentifier,
    transitioned: false,
  };
}

/**
 * Analyses historical prefixes to show per-position transitions.
 */
export function analyzePrefixHistory(
  records: Array<{ calendarDate: string; prefix: string; status: string }>
) {
  const sorted = [...records].sort((a, b) =>
    a.calendarDate.localeCompare(b.calendarDate)
  );
  return sorted.map((rec, idx) => {
    const prev = idx > 0 ? sorted[idx - 1] : null;
    const posChanges = prev
      ? {
          pos1Changed: prev.prefix[0] !== rec.prefix[0],
          pos2Changed: prev.prefix[1] !== rec.prefix[1],
          pos3Changed: prev.prefix[2] !== rec.prefix[2],
        }
      : { pos1Changed: false, pos2Changed: false, pos3Changed: false };

    return {
      ...rec,
      previousPrefix: prev?.prefix ?? null,
      ...posChanges,
    };
  });
}

/**
 * Ensures default series rules and historical observations exist in SQLite.
 * Never overwrites existing records.
 */
export async function ensurePrefixEngineInitialized() {
  for (const rule of DEFAULT_RULES) {
    await prisma.prefixSeriesRule.upsert({
      where: { seriesIdentifier: rule.seriesIdentifier },
      update: {},
      create: rule,
    });
  }

  for (const obs of HISTORICAL_OBSERVATIONS) {
    const existing = await prisma.dailyPrefix.findUnique({
      where: { calendarDate: obs.calendarDate },
    });
    if (!existing) {
      await prisma.dailyPrefix.create({
        data: {
          calendarDate: obs.calendarDate,
          prefix: obs.prefix,
          status: "observed",
          seriesIdentifier: obs.seriesIdentifier,
          isActive: true,
          notes: obs.notes,
        },
      });
      await prisma.prefixTransitionHistory.create({
        data: {
          calendarDate: obs.calendarDate,
          previousPrefix: null,
          newPrefix: obs.prefix,
          action: "OBSERVED_SEED",
          seriesIdentifier: obs.seriesIdentifier,
          reason: obs.notes,
        },
      });
    }
  }
}

/**
 * Reliable automated daily process:
 * 1. Detect current Nairobi date (or targetDate).
 * 2. Return existing observed/confirmed/predicted prefix if already recorded.
 * 3. Otherwise step forward from the latest recorded date using configured series rules,
 *    marking auto-calculated candidates as "predicted".
 */
export async function ensureDailyPrefixForDate(targetDate?: string) {
  await ensurePrefixEngineInitialized();

  const dateStr = targetDate || getNairobiDateString();

  const existing = await prisma.dailyPrefix.findUnique({
    where: { calendarDate: dateStr },
  });
  if (existing) {
    return existing;
  }

  const latest = await prisma.dailyPrefix.findFirst({
    where: { calendarDate: { lt: dateStr } },
    orderBy: { calendarDate: "desc" },
  });

  if (!latest) {
    // Fallback if all records were somehow cleared
    return prisma.dailyPrefix.create({
      data: {
        calendarDate: dateStr,
        prefix: "VA1",
        status: "predicted",
        seriesIdentifier: "V-SERIES",
        isActive: true,
        notes: "Fallback initialization",
      },
    });
  }

  const rules = await prisma.prefixSeriesRule.findMany({
    where: { isActive: true },
  });
  const ruleMap = new Map(
    rules.map((r) => [
      r.seriesIdentifier,
      {
        ...r,
        pos1Mode: r.pos1Mode as PositionMode,
        pos2Mode: r.pos2Mode as PositionMode,
        pos3Mode: r.pos3Mode as PositionMode,
      },
    ])
  );

  let cursorDate = latest.calendarDate;
  let cursorPrefix = latest.prefix;
  let cursorSeries = latest.seriesIdentifier;
  let lastCreated = latest;

  while (cursorDate < dateStr) {
    const nextDate = addDaysToCalendarDate(cursorDate, 1);
    const alreadyExists = await prisma.dailyPrefix.findUnique({
      where: { calendarDate: nextDate },
    });

    if (alreadyExists) {
      cursorDate = nextDate;
      cursorPrefix = alreadyExists.prefix;
      cursorSeries = alreadyExists.seriesIdentifier;
      lastCreated = alreadyExists;
      continue;
    }

    const rule =
      ruleMap.get(cursorSeries) ??
      ruleMap.get("V-SERIES") ??
      DEFAULT_RULES[1];

    const { nextPrefix, nextSeriesIdentifier, transitioned } =
      computeNextPrefix(cursorPrefix, rule);

    lastCreated = await prisma.dailyPrefix.create({
      data: {
        calendarDate: nextDate,
        prefix: nextPrefix,
        status: "predicted",
        seriesIdentifier: nextSeriesIdentifier,
        isActive: true,
        notes: transitioned
          ? `Series transition from ${cursorSeries} (${cursorPrefix})`
          : `Auto-predicted from ${cursorPrefix}`,
      },
    });

    await prisma.prefixTransitionHistory.create({
      data: {
        calendarDate: nextDate,
        previousPrefix: cursorPrefix,
        newPrefix: nextPrefix,
        action: transitioned ? "SERIES_TRANSITION" : "AUTO_PREDICTED",
        seriesIdentifier: nextSeriesIdentifier,
        reason: transitioned
          ? `Transitioned from ${cursorSeries} (${cursorPrefix}) to ${nextSeriesIdentifier}`
          : `Progressed from ${cursorPrefix} using ${cursorSeries} rules`,
      },
    });

    cursorDate = nextDate;
    cursorPrefix = nextPrefix;
    cursorSeries = nextSeriesIdentifier;
  }

  return lastCreated;
}

/**
 * Generates upcoming predicted prefixes for the next N days without mutating past dates.
 */
export async function ensureUpcomingPredictions(daysAhead = 5) {
  const today = getNairobiDateString();
  const target = addDaysToCalendarDate(today, daysAhead);
  await ensureDailyPrefixForDate(target);
}
