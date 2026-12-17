import { dateFor, groupByDay, placeInQueue, queueDate, validDay, type QueueChanges, type QueueEntry, type QueueSource } from './queue';
import { updateNode, type TaskNode } from './tree';

// Wall-clock coordinates, independent of UTC offset and daylight-saving changes.
export const DAY = 96;
export const dayTick = (date: string) => Date.parse(date) / 900000;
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

export function changePlan(sources: QueueSource[], entry: QueueEntry, side: Endpoint, value?: Stamp): QueueChanges {
  const { source, node } = entry;
  const previous = plan(node);
  const next = { ...previous, [side]: value };
  let changes: QueueChanges = new Map();
  if (!sources.includes(source) || !inOrder(next.start, next.end)) return changes;
  if (value && (!validDay(value.date) || stamp(value.date, value.time)?.time !== value.time)) return changes;
  if (previous[side]?.date === value?.date && previous[side]?.time === value?.time) return changes;
  if (side === 'start' && previous.start?.date !== value?.date) {
    const siblings = value ? groupByDay(sources).get(value.date) ?? [] : [];
    changes = placeInQueue([entry], siblings, value ? { day: value.date } : undefined);
    if (!value) return changes;
  }
  changes.set(source, updateNode(changes.get(source) ?? source.forest, node.id, current => {
    const { metadata, ...rest } = current;
    const fields = { ...metadata };
    if (side === 'end') {
      if (value) fields.plannedEndDate = value.date;
      else delete fields.plannedEndDate;
    }
    const key = side === 'start' ? 'queueTime' : 'plannedEndTime';
    if (value?.time) fields[key] = value.time;
    else delete fields[key];
    return Object.keys(fields).length ? { ...rest, metadata: fields } : rest;
  }));
  return changes;
}
