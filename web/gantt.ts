import { dateFor, groupByDay, localDay, placeInQueue, queueDate, validDay, type QueueChanges, type QueueEntry, type QueueSource } from './queue';
import { updateNode, type TaskNode } from './tree';

// Wall-clock coordinates, independent of UTC offset and daylight-saving changes.
export const DAY = 96;
export const dayTick = (date: string) => Date.parse(date) / 900000;
export function localTick(now = new Date()) {
  return dayTick(localDay(now)) + now.getHours() * 4 + (now.getMinutes() * 60 + now.getSeconds()) / 900;
}
export const firstTick = dayTick('0001-01-01');
export const lastTick = dayTick('9999-12-31') + DAY;
export function dayOf(tick: number) {
  return new Date(Math.max(firstTick, Math.min(lastTick - 1, tick)) * 900000).toISOString().slice(0, 10);
}
export function timeOf(tick: number) {
  return new Date(tick * 900000).toISOString().slice(11, 16);
}
export type Endpoint = 'start' | 'end';
export type Stamp = { date: string; time?: string };

export function stamp(date: unknown, time?: unknown): Stamp | undefined {
  if (!validDay(date)) return;
  return typeof time === 'string' && /^([01]\d|2[0-3]):(00|15|30|45)$/.test(time) ? { date, time } : { date };
}
export function tickOf(value: Stamp, side: Endpoint) {
  const minutes = value.time?.split(':').map(Number);
  return dayTick(value.date) + (minutes ? minutes[0] * 4 + minutes[1] / 15 : side === 'end' ? DAY : 0);
}
export function plan(node: TaskNode) {
  const fields = node.metadata;
  return {
    start: stamp(queueDate(node), fields?.queueTime),
    end: stamp(fields?.plannedEndDate, fields?.plannedEndTime),
    due: dateFor(node, 'deadlines'),
  };
}
export function inOrder(start?: Stamp, end?: Stamp) {
  return !start || !end || (start.date <= end.date && tickOf(start, 'start') <= tickOf(end, 'end'));
}

export type PlanEdit = Partial<Record<Endpoint, Stamp | undefined>>;

// At midnight the same boundary closes one day and opens the next.
export function interval(a: number, b: number) {
  const left = Math.min(a, b), right = Math.max(a, b);
  return {
    start: left % DAY ? { date: dayOf(left), time: timeOf(left) } : { date: dayOf(left) },
    end: right % DAY ? { date: dayOf(right), time: timeOf(right) } : { date: dayOf(right - 1) },
  };
}

// Apply one wall-clock offset to both ends, even across differently sized columns.
export function shiftInterval(start: Stamp, end: Stamp, delta: number) {
  const left = tickOf(start, 'start') + delta;
  const right = tickOf(end, 'end') + delta;
  if (!Number.isInteger(delta) || left < firstTick || right > lastTick || left >= right) return;
  const moved = interval(left, right);
  // Keep an explicitly entered midnight distinct from an inclusive whole day.
  if (start.time && !moved.start.time) moved.start = { date: dayOf(left), time: '00:00' };
  if (end.time && !moved.end.time && right < lastTick) moved.end = { date: dayOf(right), time: '00:00' };
  return moved;
}

export function changePlan(sources: QueueSource[], entry: QueueEntry, edit: PlanEdit): QueueChanges {
  const { source, node } = entry;
  const previous = plan(node);
  const next = { ...previous, ...edit };
  let changes: QueueChanges = new Map();
  if (!sources.includes(source) || !inOrder(next.start, next.end)) return changes;
  const endpoints = ['start', 'end'] as const;
  for (const value of Object.values(edit)) {
    if (value && (!validDay(value.date) || stamp(value.date, value.time)?.time !== value.time)) return changes;
  }
  if (endpoints.every(key => previous[key]?.date === next[key]?.date && previous[key]?.time === next[key]?.time)) return changes;
  if (previous.start?.date !== next.start?.date) {
    const day = next.start?.date;
    const siblings = day ? groupByDay(sources).get(day) ?? [] : [];
    changes = placeInQueue([entry], siblings, day ? { day } : undefined);
  }
  changes.set(source, updateNode(changes.get(source) ?? source.forest, node.id, current => {
    const { metadata, ...rest } = current;
    const fields = { ...metadata };
    if ('start' in edit) {
      if (edit.start?.time) fields.queueTime = edit.start.time;
      else delete fields.queueTime;
    }
    if ('end' in edit) {
      if (edit.end) fields.plannedEndDate = edit.end.date;
      else delete fields.plannedEndDate;
      if (edit.end?.time) fields.plannedEndTime = edit.end.time;
      else delete fields.plannedEndTime;
    }
    return Object.keys(fields).length ? { ...rest, metadata: fields } : rest;
  }));
  return changes;
}
