// # Утилиты форматирования iCalendar (RFC 5545)
// # Назначение: экранирует текст, сворачивает длинные строки, форматирует даты/время, парсит русские даты и генерирует детерминированные UID.
// # Методы и экспорты: RU_DAY_OFFSET_FROM_MONDAY, escapeIcsText, foldIcsLine, formatLocalDateTime, formatUtcStamp, parseHm, addMinutes, getMondayOfDate, parseRuDate, makeUid

export const RU_DAY_OFFSET_FROM_MONDAY: Record<string, number> = {
  понедельник: 0,
  вторник: 1,
  среда: 2,
  четверг: 3,
  пятница: 4,
  суббота: 5,
  воскресенье: 6,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Folds lines longer than 75 octets per RFC 5545 section 3.1. */
export function foldIcsLine(line: string): string {
  if (line.length <= 72) return line;
  const parts: string[] = [];
  let cursor = 0;
  while (cursor < line.length) {
    const chunkLen = cursor === 0 ? 72 : 71;
    parts.push((cursor === 0 ? '' : ' ') + line.slice(cursor, cursor + chunkLen));
    cursor += chunkLen;
  }
  return parts.join('\r\n');
}

export function formatLocalDateTime(date: Date, hours: number, minutes: number): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(hours)}${pad2(minutes)}00`
  );
}

export function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}` +
    `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

export function parseHm(time: string): { h: number; m: number } {
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { h: 9, m: 0 };
  return {
    h: Number.parseInt(match[1], 10),
    m: Number.parseInt(match[2], 10),
  };
}

export function addMinutes(h: number, m: number, deltaMin: number): { h: number; m: number } {
  const total = h * 60 + m + deltaMin;
  return { h: Math.floor(total / 60) % 24, m: total % 60 };
}

export function getMondayOfDate(now: Date): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const jsDay = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = jsDay === 0 ? 1 : 1 - jsDay; // On Sunday, anchor to upcoming Monday
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

export function parseRuDate(dateStr: string): Date | null {
  const m = dateStr.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  return new Date(
    Number.parseInt(m[3], 10),
    Number.parseInt(m[2], 10) - 1,
    Number.parseInt(m[1], 10)
  );
}

export function makeUid(seed: string): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `tstu-${(hash >>> 0).toString(16)}@tstu-schedule.local`;
}
