// # Утилиты разбора HTML-разметки ТвГТУ
// # Назначение: декодирует HTML-сущности, очищает теги, извлекает атрибут rowspan ячеек таблицы и определяет текущую учебную неделю и её чётность.
// # Методы и экспорты: decodeHtmlText, stripHtmlTags, extractRowspan, parseWeekInfo

import type { WeekParity } from '../types';

const HTML_ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#039;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/** Decodes common HTML entities and normalizes whitespace. */
export function decodeHtmlText(raw: string): string {
  return raw
    .replace(
      /&(amp|lt|gt|quot|#039|apos|nbsp);/g,
      (entity) => HTML_ENTITIES[entity] ?? entity
    )
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strips all HTML tags from a fragment and decodes entities. */
export function stripHtmlTags(fragment: string): string {
  return decodeHtmlText(fragment.replace(/<[^>]+>/g, ' '));
}

/** Extracts a positive integer rowspan value from table cell attributes. */
export function extractRowspan(tdAttributes: string): number {
  const match = tdAttributes.match(/rowspan=["'](\d+)["']/i);
  const parsed = match ? Number.parseInt(match[1], 10) : 1;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/** Extracts current week label and parity ("синяя" / "красная") from page HTML. */
export function parseWeekInfo(html: string): {
  weekLabel: string;
  weekParity: WeekParity;
} {
  const match = html.match(
    /<div[^>]*class="[^"]*alert-primary[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  );
  const weekLabel = match ? stripHtmlTags(match[1]) : 'Неделя не указана';
  const normalized = weekLabel.toLowerCase();

  let weekParity: WeekParity = 'unknown';
  if (normalized.includes('син')) {
    weekParity = 'blue';
  } else if (normalized.includes('красн')) {
    weekParity = 'red';
  }

  return { weekLabel, weekParity };
}
