import { ISO_DATE, dayjs } from "./dates";
import type { DateRange } from "./period";
import { inRange } from "./period";

/** One night, keyed by the calendar date Garmin gives it (the wake-up day). Durations in seconds, HR in bpm. */
export type Night = {
  date: string;
  sleepSeconds: number;
  deepSeconds: number | null;
  lightSeconds: number | null;
  remSeconds: number | null;
  awakeSeconds: number | null;
  /** Garmin sleep score, 0–100 */
  score: number | null;
  /** Average heart rate while asleep */
  avgHr: number | null;
  /** Lowest heart rate sample while asleep */
  minHr: number | null;
  restingHr: number | null;
  /** Average overnight HRV, ms */
  hrv: number | null;
  /** Average breaths per minute */
  respiration: number | null;
};

export type SleepSummary = {
  nights: number;
  /** Mean of the nightly average sleep HR */
  avgHr: number | null;
  /** Lowest sleep HR reached in the range, and the night it happened */
  minHr: { value: number; date: string } | null;
  avgSleep: number | null;
  avgScore: number | null;
  /** Average seconds per stage, over nights that report stages */
  stages: { deep: number; light: number; rem: number; awake: number } | null;
  avgRestingHr: number | null;
  avgHrv: number | null;
  avgRespiration: number | null;
};

function mean(values: (number | null)[]): number | null {
  const present = values.filter((v): v is number => v !== null);
  return present.length > 0 ? present.reduce((a, b) => a + b, 0) / present.length : null;
}

export function summarizeSleep(all: Night[], range: DateRange): SleepSummary {
  const nights = all.filter((n) => inRange(n.date, range));

  let minHr: SleepSummary["minHr"] = null;
  for (const n of nights) if (n.minHr !== null && (minHr === null || n.minHr < minHr.value)) minHr = { value: n.minHr, date: n.date };

  const staged = nights.filter((n) => n.deepSeconds !== null && n.lightSeconds !== null && n.remSeconds !== null);
  const stages =
    staged.length > 0
      ? {
          deep: mean(staged.map((n) => n.deepSeconds))!,
          light: mean(staged.map((n) => n.lightSeconds))!,
          rem: mean(staged.map((n) => n.remSeconds))!,
          awake: mean(staged.map((n) => n.awakeSeconds ?? 0))!,
        }
      : null;

  return {
    nights: nights.length,
    avgHr: mean(nights.map((n) => n.avgHr)),
    minHr,
    avgSleep: mean(nights.map((n) => n.sleepSeconds)),
    avgScore: mean(nights.map((n) => n.score)),
    stages,
    avgRestingHr: mean(nights.map((n) => n.restingHr)),
    avgHrv: mean(nights.map((n) => n.hrv)),
    avgRespiration: mean(nights.map((n) => n.respiration)),
  };
}

/** One bar of the sleep-score chart: a night, or an ISO week of nights. */
export type SleepBar = {
  /** The day, or the Monday of the week */
  key: string;
  /** What the bars are visually grouped by: the week's Monday for days, `YYYY-MM` for weeks */
  group: string;
  /** Sleep score (mean over the week's scored nights), null when no night has one */
  score: number | null;
  /** Sleep duration (mean per tracked night), null without a tracked night */
  sleepSeconds: number | null;
  nights: number;
};

/** One bar per calendar day of the range, grouped by ISO week. */
export function dailySleep(all: Night[], range: DateRange): SleepBar[] {
  const byDate = new Map(all.map((n) => [n.date, n]));
  const bars: SleepBar[] = [];
  for (let d = dayjs(range.from); !d.isAfter(dayjs(range.to)); d = d.add(1, "day")) {
    const night = byDate.get(d.format(ISO_DATE));
    bars.push({
      key: d.format(ISO_DATE),
      group: d.startOf("isoWeek").format(ISO_DATE),
      score: night?.score ?? null,
      sleepSeconds: night?.sleepSeconds ?? null,
      nights: night ? 1 : 0,
    });
  }
  return bars;
}

/** One bar per ISO week touching the range, grouped by the month holding most of the week (its Thursday). */
export function weeklySleep(all: Night[], range: DateRange): SleepBar[] {
  const byWeek = new Map<string, Night[]>();
  for (const n of all) {
    if (!inRange(n.date, range)) continue;
    const week = dayjs(n.date).startOf("isoWeek").format(ISO_DATE);
    byWeek.set(week, [...(byWeek.get(week) ?? []), n]);
  }
  const bars: SleepBar[] = [];
  for (let w = dayjs(range.from).startOf("isoWeek"); !w.isAfter(dayjs(range.to)); w = w.add(1, "week")) {
    const key = w.format(ISO_DATE);
    const nights = byWeek.get(key) ?? [];
    bars.push({
      key,
      group: w.add(3, "day").format("YYYY-MM"),
      score: mean(nights.map((n) => n.score)),
      sleepSeconds: mean(nights.map((n) => n.sleepSeconds)),
      nights: nights.length,
    });
  }
  return bars;
}
