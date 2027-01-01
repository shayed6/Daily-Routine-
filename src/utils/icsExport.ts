import { PlannerItem, WaterReminder } from '../types/app';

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
  calendarName = 'My Day Planner'
): string {
  const dtStamp = formatUtcTimestamp(new Date());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//My Day//Planner Routines//EN',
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

export function buildWaterScheduleIcs(
  reminders: WaterReminder[],
  goalMl: number,
  glassSizeMl: number,
  todayISO: string,
  lang: 'bn' | 'en' = 'en'
): string {
  const activeReminders = reminders
    .filter((r) => r.enabled && /^\d{2}:\d{2}$/.test(r.time))
    .slice()
    .sort((a, b) => a.time.localeCompare(b.time));

  const dtStamp = formatUtcTimestamp(new Date());
  const calName = lang === 'bn' ? 'My Day — পানি পানের সময়সূচি' : 'My Day — Water Reminders';
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//My Day//Water Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ];

  const summary =
    lang === 'bn'
      ? `পানি পান করুন (${glassSizeMl} মিলি)`
      : `Drink water (${glassSizeMl} ml)`;
  const description =
    lang === 'bn'
      ? `My Day দৈনিক পানির লক্ষ্য: ${goalMl} মিলি। এখন ১ গ্লাস (${glassSizeMl} মিলি) পানি পান করুন।`
      : `My Day daily hydration goal: ${goalMl} ml. Have 1 glass (${glassSizeMl} ml) of water.`;

  for (const reminder of activeReminders) {
    const start = parseLocalDateTime(todayISO, reminder.time);
    const end = new Date(start.getTime() + 5 * 60 * 1000);
    const safeId = reminder.id.replace(/[^a-zA-Z0-9_-]/g, '');

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:water-${safeId}-${reminder.time.replace(':', '')}@myday.app`);
    lines.push(`DTSTAMP:${dtStamp}`);
    lines.push(`DTSTART:${formatLocalDateTime(start)}`);
    lines.push(`DTEND:${formatLocalDateTime(end)}`);
    lines.push('RRULE:FREQ=DAILY');
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
    lines.push('CATEGORIES:Health,Hydration');
    lines.push('STATUS:CONFIRMED');
    lines.push('BEGIN:VALARM');
    lines.push('TRIGGER:-PT0M');
    lines.push('ACTION:DISPLAY');
    lines.push(`DESCRIPTION:${escapeIcsText(summary)}`);
    lines.push('END:VALARM');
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
