import { DAY, dayOf, dayTick, firstTick, lastTick, tickOf, timeOf, type Endpoint, type Stamp } from './gantt';

export const scales = ['Year', 'Month', 'Week', 'Day', 'Hour', 'Quarter hour'] as const;
export type Scale = typeof scales[number];
export type Period = { start: number; end: number; scale: Scale; combined?: boolean };
export type Calendar = { scale: number; anchor: number; expanded: Period[]; combined: Period[] };
export const initialCalendar = (date: string): Calendar => ({ scale: 2, anchor: dayTick(date), expanded: [], combined: [] });

function floor(tick: number, scale: Scale) {
  if (scale === 'Quarter hour') return Math.floor(tick);
  if (scale === 'Hour') return Math.floor(tick / 4) * 4;
  const date = new Date(Math.floor(tick / DAY) * DAY * 900000);
  if (scale === 'Year') date.setUTCMonth(0, 1);
  if (scale === 'Month') date.setUTCDate(1);
  if (scale === 'Week') date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.getTime() / 900000;
}
export function advance(start: number, scale: Scale, n = 1) {
  const date = new Date(start * 900000);
  if (scale === 'Year') date.setUTCFullYear(date.getUTCFullYear() + n);
  else if (scale === 'Month') date.setUTCMonth(date.getUTCMonth() + n);
  else return start + n * ({ Week: 7 * DAY, Day: DAY, Hour: 4, 'Quarter hour': 1 })[scale];
  return date.getTime() / 900000;
}
const same = (a: Period, b: Period) => a.start === b.start && a.end === b.end && a.scale === b.scale;
export function adjacent(a: Period, b: Period) {
  return a.scale === b.scale && (a.end === b.start || b.end === a.start);
}
export function combine(calendar: Calendar, a: Period, b: Period) {
  if (!adjacent(a, b)) return calendar;
  const merged = { start: Math.min(a.start, b.start), end: Math.max(a.end, b.end), scale: a.scale, combined: true };
  return { ...calendar, combined: [...calendar.combined.filter(p => !same(p, a) && !same(p, b)), merged] };
}
export function togglePeriod(calendar: Calendar, period: Period): Calendar {
  if (period.combined) return { ...calendar, combined: calendar.combined.filter(p => !same(p, period)) };
  const { expanded } = calendar;
  if (expanded.some(p => same(p, period))) {
    const outside = (p: Period) => p.end <= period.start || p.start >= period.end ||
      scales.indexOf(p.scale) < scales.indexOf(period.scale);
    return { ...calendar, expanded: expanded.filter(outside), combined: calendar.combined.filter(outside) };
  }
  if (period.scale === 'Quarter hour') return calendar;
  return { ...calendar, expanded: [...expanded, period] };
}

// Each displayed lower period has one unit of width. Weeks at a month
// boundary stop at that boundary so the headers cover exactly the same days.
export function timeline(calendar: Calendar) {
  const { scale, anchor, expanded, combined } = calendar;
  const unit = scales[scale];
  const origin = floor(anchor, unit);
  const start = Math.max(firstTick, advance(origin, unit, -1));
  const end = Math.min(lastTick, advance(origin, unit, [3, 7, 5, 2, 10][scale]));
  const upper: Period[] = [], lower: Period[] = [];
  function fill(from: number, to: number, level: number) {
    for (let x = from; x < to;) {
      const scale = scales[level];
      const stop = Math.min(to, advance(floor(x, scale), scale));
      const period = { start: x, end: stop, scale };
      if (level === calendar.scale) {
        upper.push(period);
        fill(x, stop, level + 1);
      } else if (expanded.some(p => same(p, period))) {
        fill(x, stop, level + 1);
      } else lower.push(period);
      x = stop;
    }
  }
  fill(start, end, scale);
  // Combine after subdivision so a group may straddle a week or month.
  for (const group of combined) {
    const periods = group.scale === unit ? upper : lower;
    const i = periods.findIndex(p => p.start === group.start);
    const j = periods.findIndex(p => p.end === group.end);
    if (i >= 0 && j > i && periods.slice(i, j + 1).every(p => p.scale === group.scale)) {
      periods.splice(i, j - i + 1, group);
    }
  }
  return { start, end, upper, lower };
}
export type Timeline = ReturnType<typeof timeline>;
export function position(axis: Timeline, tick: number) {
  if (tick <= axis.start) return 0;
  const i = axis.lower.findIndex(p => tick < p.end);
  if (i === -1) return axis.lower.length;
  const p = axis.lower[i];
  return i + (tick - p.start) / (p.end - p.start);
}
export function deadlinePosition(axis: Timeline, due: number) {
  if (due < axis.start || due > axis.end) return;
  return position(axis, due);
}

export function atPosition(axis: Timeline, x: number) {
  const i = Math.max(0, Math.min(axis.lower.length - 1, Math.floor(x)));
  const p = axis.lower[i];
  return p.start + Math.max(0, Math.min(1, x - i)) * (p.end - p.start);
}

export function intervalDelta(axis: Timeline, from: number, to: number) {
  const detailed = (x: number) => {
    const scale = axis.lower[Math.floor(x)]?.scale;
    return scale === 'Hour' || scale === 'Quarter hour';
  };
  const step = detailed(from) || detailed(to) ? 1 : DAY;
  return Math.round((atPosition(axis, to) - atPosition(axis, from)) / step) * step;
}

export function snap(axis: Timeline, x: number, side: Endpoint, original?: Stamp): Stamp {
  const tick = atPosition(axis, x);
  const period = axis.lower[Math.max(0, Math.min(axis.lower.length - 1, Math.floor(x)))];
  if (period.scale === 'Hour' || period.scale === 'Quarter hour') {
    const rounded = Math.min(lastTick - 1, Math.round(tick));
    return { date: dayOf(rounded), time: timeOf(rounded) };
  }
  // A timed drag by one whole day must keep the original wall-clock time.
  const offset = original?.time ? tickOf(original, side) - dayTick(original.date) : side === 'end' ? DAY : 0;
  const date = dayOf(Math.round((tick - offset) / DAY) * DAY);
  return { date, time: original?.time };
}
