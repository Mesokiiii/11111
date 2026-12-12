// # HTTP-клиент расписания ТвГТУ
// # Назначение: загружает и кэширует HTML-страницы списка групп и расписания конкретной группы с внешнего эндпоинта ТвГТУ.
// # Методы и экспорты: fetchScheduleGroups, fetchGroupSchedule

import { cacheLife } from 'next/cache';
import { parseGroupScheduleHtml, parseScheduleGroupsHtml } from './parser';
import type { GroupSchedulePayload, ScheduleGroupsPayload } from './types';

const TSTU_SCHEDULE_ENDPOINT =
  'https://new.tstu.tver.ru/api/tver_polytech_bot/schedule_groups';

const FETCH_TIMEOUT_MS = 12_000;

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent': 'TSTU-Schedule-Parser/1.0 (Next.js 16.4)',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Upstream TSTU responded with HTTP ${response.status}`);
  }

  return response.text();
}

/** Fetches and parses all faculties and student groups from TSTU. */
export async function fetchScheduleGroups(): Promise<ScheduleGroupsPayload> {
  'use cache';
  cacheLife('minutes');

  const html = await fetchHtml(TSTU_SCHEDULE_ENDPOINT);
  return parseScheduleGroupsHtml(html);
}

/** Resilient wrapper for SSR/prerender: returns null instead of failing the build on upstream TSTU outages. */
export async function fetchScheduleGroupsSafe(): Promise<ScheduleGroupsPayload | null> {
  'use cache';
  cacheLife('minutes');

  try {
    const html = await fetchHtml(TSTU_SCHEDULE_ENDPOINT);
    return parseScheduleGroupsHtml(html);
  } catch {
    return null;
  }
}

/** Fetches and parses the weekly timetable for a specific TSTU group ID. */
export async function fetchGroupSchedule(
  groupId: string
): Promise<GroupSchedulePayload> {
  'use cache';
  cacheLife('minutes');

  const trimmedId = groupId.trim();
  if (!/^\d+$/.test(trimmedId)) {
    throw new Error('Invalid groupId: expected numeric identifier');
  }

  const url = `${TSTU_SCHEDULE_ENDPOINT}/?schedule_site_group=${encodeURIComponent(trimmedId)}`;
  const html = await fetchHtml(url);
  return parseGroupScheduleHtml(html, trimmedId);
}
