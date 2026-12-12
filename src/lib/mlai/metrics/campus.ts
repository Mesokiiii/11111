// # Логистика кампуса и временные слоты
// # Назначение: Реализует вспомогательные функции для разбора корпусов и слотов звонков, расчёта времени перехода, вероятности опоздания и фильтрации занятий по чётности недели.
// # Методы и экспорты: paritiesOverlap, extractBuildingCode, getBuildingDistance, getSlotIndex, computeTardinessProbability, filterLessonsForWeek

import type { LessonParity, ScheduleLesson } from '@/lib/tstu/types';
import { BELL_SLOTS, BUILDING_DISTANCE_MIN } from './constants';

export function paritiesOverlap(a: LessonParity, b: LessonParity): boolean {
  return a === 'every' || b === 'every' || a === b;
}

export function extractBuildingCode(room: string): string {
  const match = room.trim().match(/^([А-ЯЁA-Z]{1,3})[\s-]/i);
  if (!match) return 'Проч';
  const code = match[1];
  const normalized =
    code.charAt(0).toUpperCase() + code.slice(1).toLowerCase();
  if (normalized === 'Хт') return 'ХТ';
  return normalized;
}

export function getBuildingDistance(a: string, b: string): number {
  if (a === b || a === 'Проч' || b === 'Проч') return 0;
  return BUILDING_DISTANCE_MIN[a]?.[b] ?? 12;
}

export function getSlotIndex(time: string): number {
  const exact = BELL_SLOTS.indexOf(time as (typeof BELL_SLOTS)[number]);
  if (exact !== -1) return exact;

  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return 0;
  const mins =
    Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
  const slotMins = [510, 615, 735, 840, 945, 1050, 1155];
  let bestIdx = 0;
  let bestDiff = Infinity;
  for (let i = 0; i < slotMins.length; i += 1) {
    const diff = Math.abs(mins - slotMins[i]);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}

/** Logistic tardiness probability P_late = 1 / (1 + exp(-(D - breakMin) / 3)). */
export function computeTardinessProbability(
  transitMinutes: number,
  availableBreakMinutes: number
): number {
  if (transitMinutes <= 0) return 0;
  const x = (transitMinutes - availableBreakMinutes) / 3.0;
  return 1 / (1 + Math.exp(-x));
}

/** Filters raw group lessons to a concrete single week (blue or red). */
export function filterLessonsForWeek(
  lessons: ScheduleLesson[],
  parity: 'blue' | 'red'
): ScheduleLesson[] {
  return lessons.filter((l) => l.parity === 'every' || l.parity === parity);
}
