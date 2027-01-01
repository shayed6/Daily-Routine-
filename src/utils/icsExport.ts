import { PlannerItem } from '../types/app';

export type IcsExportScope = 'routines' | 'all' | 'selectedDate';

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line: string): string {
  const maxBytes = 75;
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= maxBytes) return line;

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const limit = chunks.length === 0 ? maxBytes : maxBytes - 1;
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) chunks.push(current);

  return chunks.join('\r\n ');
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatUtcTimestamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}` +
    `${pad2(date.getUTCMonth() + 1)}` +
    `${pad2(date.getUTCDate())}T` +
    `${pad2(date.getUTCHours())}` +
    `${pad2(date.getUTCMinutes())}` +
    `${pad2(date.getUTCSeconds())}Z`
  );
}

function parseLocalDateTime(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map((v) => Number(v));
  const [hh, mm] = (timeStr || '09:00').split(':').map((v) => Number(v));
  return new Date(
    Number.isFinite(y) ? y : 2027,
    Number.isFinite(m) ? m - 1 : 0,
    Number.isFinite(d) ? d : 1,
    Number.isFinite(hh) ? hh : 9,
    Number.isFinite(mm) ? mm : 0,
    0,
    0
  );
}

function formatLocalDateTime(date: Date): string {
  return (
    `${date.getFullYear()}` +
    `${pad2(date.getMonth() + 1)}` +
    `${pad2(date.getDate())}T` +
    `${pad2(date.getHours())}` +
    `${pad2(date.getMinutes())}` +
    `${pad2(date.getSeconds())}`
  );
}

export function isRoutinePlannerItem(item: PlannerItem): boolean {
  return (
    item.section === 'routines' ||
    item.repeatMode === 'daily' ||
    item.repeatMode === 'weekly'
  );
}

export function doesPlannerItemMatchDate(item: PlannerItem, iso: string): boolean {
  if (item.date === iso) return true;
  if (iso < item.date) return false;
  if (item.repeatMode === 'daily' || item.section === 'routines') return true;
  if (item.repeatMode === 'weekly') {
    const startDay = new Date(item.date + 'T12:00:00').getDay();
    const targetDay = new Date(iso + 'T12:00:00').getDay();
    return startDay === targetDay;
  }
  return false;
}

export function buildPlannerIcs(
  items: PlannerItem[],
  calendarName = 'Daily Routine Planner'
): string {
  const dtStamp = formatUtcTimestamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Daily Routine//Planner Routines//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calendarName)}`,
  ];

  for (const item of items) {
    const start = parseLocalDateTime(item.date, item.time);
    const duration =
      item.durationMinutes && item.durationMinutes > 0 ? item.durationMinutes : 30;
    const end = new Date(start.getTime() + duration * 60 * 1000);

    const safeUid = item.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const descriptionParts = [
      `Type: ${item.section}`,
      `Category: ${item.category}`,
      `Priority: ${item.priority}`,
    ];
    if (item.note?.trim()) {
      descriptionParts.push('', item.note.trim());
    }

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${safeUid || 'item'}-${formatLocalDateTime(start)}@dailyroutine.app`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${formatLocalDateTime(start)}`);
    lines.push(`DTEND:${formatLocalDateTime(end)}`);
    lines.push(`SUMMARY:${escapeIcsText(item.title)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descriptionParts.join('\n'))}`);
    lines.push(`CATEGORIES:${escapeIcsText(`${item.section},${item.category}`)}`);
    lines.push('STATUS:CONFIRMED');

    if (item.repeatMode === 'weekly') {
      lines.push('RRULE:FREQ=WEEKLY');
    } else if (item.repeatMode === 'daily' || item.section === 'routines') {
      lines.push('RRULE:FREQ=DAILY');
    }

    if (item.reminder || item.section === 'reminders') {
      lines.push('BEGIN:VALARM');
      lines.push('TRIGGER:-PT10M');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${escapeIcsText(item.title)}`);
      lines.push('END:VALARM');
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');

  return lines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function downloadIcsFile(content: string, filename: string): void {
  const safeFilename = filename.endsWith('.ics') ? filename : `${filename}.ics`;
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeFilename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
