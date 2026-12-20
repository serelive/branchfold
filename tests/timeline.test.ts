import { expect, it } from 'vitest';
import { DAY, changePlan, dayTick, interval, shiftInterval, inOrder, plan, stamp, tickOf } from '../web/gantt';
import { adjacent, atPosition, combine, deadlinePosition, initialCalendar, intervalDelta, position, snap, timeline, togglePeriod } from '../web/timeline';
import { exportMarkdown, importMarkdown } from '../web/markdown';
import { placeInQueue } from '../web/queue';
import { parseForest, serializeForest } from '../web/tree';

const date = '2028-02-29';
const calendar = initialCalendar(date);
const axis = timeline(calendar);
const index = axis.lower.findIndex(p => p.start === dayTick(date));
const day = axis.lower[index];

it('refines independent days and nested hours without disturbing the rest of the week', () => {
  let view = togglePeriod(calendar, day);
  const hour = timeline(view).lower[index + 9];
  view = togglePeriod(view, hour);
  view = togglePeriod(view, axis.lower[index + 1]);
  const mixed = timeline(view);
  expect(mixed.upper).toEqual(axis.upper);
  expect(mixed.lower.slice(0, index)).toEqual(axis.lower.slice(0, index));
  expect(mixed.lower.filter(p => p.scale === 'Quarter hour')).toHaveLength(4);
  expect(mixed.lower.filter(p => p.scale === 'Hour')).toHaveLength(47);
  expect(position(mixed, day.start + 37)).toBe(index + 10);
  expect(snap(mixed, index + 10, 'start')).toEqual({ date, time: '09:15' });
  expect(deadlinePosition(mixed, day.end)).toBe(index + 27);
  expect(timeline(togglePeriod(view, day)).lower[index]).toEqual(day);
  expect(togglePeriod(view, day).expanded).toEqual([axis.lower[index + 1]]);
});

it('combines only compatible neighbors and recovers the original timeline', () => {
  const next = axis.lower[index + 1];
  expect(adjacent(day, axis.upper[0])).toBe(false);
  expect(combine(calendar, day, axis.lower[index + 2])).toBe(calendar);
  const view = combine(calendar, next, day);
  const mixed = timeline(view);
  expect(mixed.lower).toHaveLength(axis.lower.length - 1);
  expect(position(mixed, day.end)).toBe(index + .5);
  expect(deadlinePosition(mixed, day.end)).toBe(index + .5);
  expect(atPosition(mixed, index + .75)).toBe(day.end + DAY / 2);
  expect(timeline(togglePeriod(view, mixed.lower[index]))).toEqual(axis);
  expect(timeline(combine(calendar, axis.upper[0], axis.upper[1])).upper).toHaveLength(5);
});

it('partitions month, year and week windows without gaps across leap days and calendar limits', () => {
  for (const anchor of ['0001-01-01', date, '9999-12-31']) for (const scale of [0, 1, 2]) {
    const view = timeline({ ...initialCalendar(anchor), scale });
    for (const periods of [view.upper, view.lower]) {
      expect(periods[0].start).toBe(view.start);
      expect(periods.at(-1)?.end).toBe(view.end);
      periods.forEach((p, i) => { if (i) expect(periods[i - 1].end).toBe(p.start); });
    }
    expect(view.lower.length).toBeLessThan(60);
  }
});

it('partitions fine scales across midnight and locates noon halfway through a day', () => {
  const noon = day.start + DAY / 2;
  expect(position(axis, noon)).toBe(index + .5);
  for (const scale of [3, 4]) {
    const view = timeline({ ...calendar, anchor: day.start + 95, scale });
    expect(view.lower.every(p => p.end - p.start === (scale === 3 ? 4 : 1))).toBe(true);
    expect(view.lower.some(p => p.start === day.end)).toBe(true);
    expect(atPosition(view, position(view, day.start + 95.5))).toBe(day.start + 95.5);
  }
});

it('keeps local times exact on a nonuniform axis and preserves date-only semantics', () => {
  const end = { date, time: '17:45' };
  expect(tickOf({ date }, 'end')).toBe(day.end);
  expect(snap(axis, position(axis, tickOf(end, 'end')) + 1, 'end', end)).toEqual({ date: '2028-03-01', time: '17:45' });
  expect(inOrder(end, { date, time: '17:30' })).toBe(false);
  expect(stamp(date, '12:11')).toEqual({ date });
  expect(stamp('2027-02-29')).toBeUndefined();
});

it('round-trips optional times with Queue and unrelated metadata and clears a removed start', () => {
  const original = importMarkdown('- [ ] Plan <!--branchfold:{"tool":"Notion","note":"keep","deadlineDate":"2028-03-02"}-->');
  const source = { forest: original };
  const start = { date, time: '08:15' }, end = { date, time: '17:45' };
  for (const side of ['start', 'end'] as const) {
    const changes = changePlan([source], { source, node: source.forest[0] }, { [side]: side === 'start' ? start : end });
    source.forest = changes.get(source)!;
  }
  const md = exportMarkdown(source.forest);
  expect(md.match(/<!--branchfold:/g)).toHaveLength(1);
  for (const [node] of [importMarkdown(md), parseForest(serializeForest(source.forest))]) {
    expect(plan(node)).toEqual({ start, end, due: '2028-03-02' });
    expect(node.tool).toBe('Notion');
    expect(node.metadata?.note).toBe('keep');
  }
  const entry = { source, node: source.forest[0] };
  expect(changePlan([source], entry, { end: { date, time: '08:12' } }).size).toBe(0);
  const moved = placeInQueue([entry], [], { day: '2028-02-28' }).get(source)!;
  expect(moved[0].metadata?.queueTime).toBe(start.time);
  const removed = placeInQueue([entry], []).get(source)!;
  expect(removed[0].metadata?.queueTime).toBeUndefined();
  expect(plan(removed[0]).end).toEqual(end);
});

it('maps shared boundaries to inclusive dates and replaces an old plan in one edit', () => {
  const node = importMarkdown('- [ ] Plan <!--branchfold:{"plannedEndDate":"2027-12-01","deadlineDate":"2028-03-01"}-->')[0];
  const source = { forest: [node] };
  const edit = interval(day.end, day.start);
  expect(edit).toEqual({ start: { date }, end: { date } });
  const changed = changePlan([source], { source, node }, edit).get(source)!;
  expect(plan(changed[0])).toEqual({ ...edit, due: '2028-03-01' });
  expect(changed[0].metadata?.queueOrder).toBe(1);
  expect(interval(day.start + 37, day.start + 39)).toEqual({
    start: { date, time: '09:15' }, end: { date, time: '09:45' }
  });
  expect(interval(day.end - 1, day.end)).toEqual({ start: { date, time: '23:45' }, end: { date } });
  expect(interval(day.end, day.end + 1).start).toEqual({ date: '2028-03-01' });
});

it('shifts a whole interval across midnight and rejects moves outside the calendar', () => {
  const tomorrow = '2028-03-01';
  expect(shiftInterval({ date }, { date }, DAY)).toEqual({ start: { date: tomorrow }, end: { date: tomorrow } });
  expect(shiftInterval({ date }, { date }, 1)).toEqual({
    start: { date, time: '00:15' }, end: { date: tomorrow, time: '00:15' }
  });
  expect(shiftInterval({ date, time: '23:45' }, { date: tomorrow, time: '00:00' }, DAY)).toEqual({
    start: { date: tomorrow, time: '23:45' }, end: { date: '2028-03-02', time: '00:00' }
  });
  expect(shiftInterval({ date: '0001-01-01' }, { date }, -1)).toBeUndefined();
  expect(shiftInterval({ date }, { date: '9999-12-31' }, 1)).toBeUndefined();
});

it('measures a drag at the grabbed point across coarse and expanded columns', () => {
  expect(intervalDelta(axis, index + .25, index + 1.25)).toBe(DAY);
  const detailed = timeline(togglePeriod(calendar, day));
  expect(intervalDelta(detailed, index + .25, index + 1.25)).toBe(4);
  expect(intervalDelta(detailed, index - .5, index + .5)).toBe(50);
});
