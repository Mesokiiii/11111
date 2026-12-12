// # Парсер факультетов и учебных групп ТвГТУ
// # Назначение: разбирает коды академических групп на метаданные и извлекает список факультетов и групп из элемента select#schedule_site_group.
// # Методы и экспорты: parseGroupMetadata, parseScheduleGroupsHtml

import type { ScheduleGroup, ScheduleGroupsPayload } from '../types';
import { decodeHtmlText, parseWeekInfo, stripHtmlTags } from './html';

const BASE_SCHEDULE_URL =
  'https://new.tstu.tver.ru/api/tver_polytech_bot/schedule_groups';

/** Parses structured parts from a TSTU group code such as "Б.ИВТ.ВМКСС.23.03". */
export function parseGroupMetadata(
  name: string
): Pick<ScheduleGroup, 'degreeCode' | 'programCode' | 'year' | 'groupNumber'> {
  const parts = name
    .split('.')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length >= 4) {
    const degreeCode = parts[0];
    const groupNumber = parts[parts.length - 1];
    const yearRaw = parts[parts.length - 2];
    const year = /^\d{2}$/.test(yearRaw) ? `20${yearRaw}` : yearRaw;
    const programCode = parts.slice(1, parts.length - 2).join('.');

    return { degreeCode, programCode, year, groupNumber };
  }

  return {
    degreeCode: parts[0] ?? '—',
    programCode: parts[1] ?? name,
    year: '—',
    groupNumber: '—',
  };
}

/** Extracts all faculties and groups from the #schedule_site_group select element. */
export function parseScheduleGroupsHtml(html: string): ScheduleGroupsPayload {
  const selectMatch = html.match(
    /<select[^>]*id=["']schedule_site_group["'][^>]*>([\s\S]*?)<\/select>/i
  );

  if (!selectMatch) {
    throw new Error('Could not locate #schedule_site_group element in HTML');
  }

  const selectInner = selectMatch[1];
  const { weekLabel, weekParity } = parseWeekInfo(html);
  const groups: ScheduleGroup[] = [];
  const facultySet = new Set<string>();

  const tokenRegex =
    /<optgroup[^>]*label=["']([^"']+)["'][^>]*>|<option[^>]*value=["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi;

  let currentFaculty = 'Без факультета';
  let tokenMatch: RegExpExecArray | null;

  while ((tokenMatch = tokenRegex.exec(selectInner)) !== null) {
    if (tokenMatch[1] !== undefined) {
      currentFaculty = decodeHtmlText(tokenMatch[1]);
      facultySet.add(currentFaculty);
      continue;
    }

    const id = decodeHtmlText(tokenMatch[2] ?? '');
    const name = stripHtmlTags(tokenMatch[3] ?? '');
    if (!id || !name) continue;

    facultySet.add(currentFaculty);
    const metadata = parseGroupMetadata(name);
    groups.push({
      id,
      name,
      faculty: currentFaculty,
      ...metadata,
      url: `${BASE_SCHEDULE_URL}/?schedule_site_group=${encodeURIComponent(id)}`,
    });
  }

  return {
    weekLabel,
    weekParity,
    fetchedAt: new Date().toISOString(),
    totalGroups: groups.length,
    faculties: Array.from(facultySet),
    groups,
  };
}
