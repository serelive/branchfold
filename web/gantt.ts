import { dateFor, daysBetween, groupByDay, offsetDay, placeInQueue, queueDate, validDay, type QueueChanges, type QueueEntry, type QueueSource } from './queue';
import { updateNode, visibleNodes, type TaskNode } from './tree';

export type Endpoint = 'start' | 'end';
export type Plan = QueueEntry & { start?: string; end?: string; due: string };
type Project = { source: QueueSource; root: TaskNode; rows: Plan[] };

export function ganttProjects(sources: QueueSource[]) {
  const projects: Project[] = [];
  for (const source of sources) for (const root of source.forest) {
    const rows: Plan[] = [];
    for (const node of visibleNodes([root], new Set())) {
      const due = dateFor(node, 'deadlines');
      if (!due) continue;
      const end = node.metadata?.plannedEndDate;
      rows.push({ node, source, due, start: queueDate(node), end: validDay(end) ? end : undefined });
    }
    if (rows.length) projects.push({ source, root, rows });
  }
  return projects;
}

// Keep the calendar bounded even when imported plans span many years.
type Axis = { start: string; days: number; step: number; count: number };

export function ganttAxis(projects: Project[], initial?: Axis): Axis {
  if (!projects.length) return { start: '0001-01-01', days: 0, step: 1, count: 0 };
  let first = '9999-12-31', last = '0001-01-01';
  for (const { rows } of projects) for (const row of rows) {
    for (const day of [row.start, row.end, row.due]) {
      if (day && day < first) first = day;
      if (day && day > last) last = day;
    }
  }
  // Resizing a bar inside the initial range keeps the day grid stationary.
  if (initial && first >= initial.start && daysBetween(initial.start, last) < initial.days) return initial;
  const start = offsetDay(first, -2);
  const span = Math.max(14, daysBetween(start, last) + 3);
  const step = Math.ceil(span / 60);
  const count = Math.ceil(span / step);
  const days = count * step;
  const latestStart = offsetDay('9999-12-31', 1 - days);
  return { start: start < latestStart ? start : latestStart, days, step, count };
}

export function changePlan(sources: QueueSource[], row: Plan, side: Endpoint, day?: string): QueueChanges {
  const { node, source } = row;
  const changes: QueueChanges = new Map();
  if (!sources.includes(source) || !dateFor(node, 'deadlines') || row[side] === day || (day !== undefined && !validDay(day))) return changes;
  if (side === 'start') {
    if (day && row.end && day > row.end) return changes;
    const siblings = day ? groupByDay(sources).get(day) ?? [] : [];
    return placeInQueue([row], siblings, day ? { day } : undefined);
  }
  if (day && row.start && day < row.start) return changes;
  changes.set(source, updateNode(source.forest, node.id, current => {
    const metadata = { ...current.metadata };
    if (day) metadata.plannedEndDate = day;
    else delete metadata.plannedEndDate;
    return { ...current, metadata };
  }));
  return changes;
}
