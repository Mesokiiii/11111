// # Тепловые карты корпусов и сводки факультетов
// # Назначение: Собирает матрицу загруженности корпусов по дням и парам (6x6), вычисляет пики и процент простоя, а также агрегирует средние показатели по факультетам.
// # Методы и экспорты: HEATMAP_BUILDINGS, HeatmapAccumulator, createHeatmapAccumulator, recordBuildingSlot, finalizeBuildingHeatmaps, buildFacultySummaries

import type { ScheduleLesson } from '@/lib/tstu/types';
import {
  BELL_SLOTS,
  WEEKDAYS,
  extractBuildingCode,
  getSlotIndex,
} from '@/lib/mlai/metrics';
import type { BuildingHeatmap, FacultySummary, GroupRankItem } from './types';

export const HEATMAP_BUILDINGS = ['Все', 'ХТ', 'Уч', 'Вц', 'Ц', 'М', 'Л'] as const;

const HEATMAP_SLOTS = BELL_SLOTS.slice(0, 6);
const DAY_INDEX_MAP = new Map<string, number>(
  WEEKDAYS.map((day, idx) => [day, idx])
);

export type HeatmapAccumulator = Map<string, Set<string>[][]>;

/**
 * Creates a 6 weekdays x 6 bell slots occupancy grid accumulator per campus building.
 */
export function createHeatmapAccumulator(): HeatmapAccumulator {
  const buildingGrids: HeatmapAccumulator = new Map<string, Set<string>[][]>();
  for (const bld of HEATMAP_BUILDINGS) {
    buildingGrids.set(
      bld,
      Array.from({ length: WEEKDAYS.length }, () =>
        Array.from({ length: HEATMAP_SLOTS.length }, () => new Set<string>())
      )
    );
  }
  return buildingGrids;
}

/**
 * Records a single lesson into the campus-wide ('Все') and building-specific occupancy grids.
 */
export function recordBuildingSlot(
  buildingGrids: HeatmapAccumulator,
  lesson: Pick<ScheduleLesson, 'day' | 'time' | 'room' | 'subject' | 'teacher'>
): void {
  const dayIdx = DAY_INDEX_MAP.get(lesson.day);
  if (dayIdx === undefined) return;

  const slotIdx = getSlotIndex(lesson.time);
  if (slotIdx < 0 || slotIdx >= HEATMAP_SLOTS.length) return;

  const bld = extractBuildingCode(lesson.room);
  const normalizedRoom = lesson.room.trim().toLowerCase();
  const classKey =
    bld !== 'Проч' && normalizedRoom && normalizedRoom !== '—'
      ? `${bld}|${normalizedRoom}`
      : `${bld}|${normalizedRoom}|${lesson.subject.trim().toLowerCase()}|${lesson.teacher.trim().toLowerCase()}`;

  const allGrid = buildingGrids.get('Все');
  if (allGrid) {
    allGrid[dayIdx][slotIdx].add(classKey);
  }

  const bldGrid = buildingGrids.get(bld);
  if (bldGrid) {
    bldGrid[dayIdx][slotIdx].add(classKey);
  }
}

/**
 * Converts accumulated building occupancy sets into finalized BuildingHeatmap metrics.
 */
export function finalizeBuildingHeatmaps(
  buildingGrids: HeatmapAccumulator
): BuildingHeatmap[] {
  const totalHeatmapCells = WEEKDAYS.length * HEATMAP_SLOTS.length;

  return HEATMAP_BUILDINGS.map((building) => {
    const grid = buildingGrids.get(building)!;
    const matrix: number[][] = [];
    let totalSlots = 0;
    let peakCount = 0;
    let peakDayIdx = 0;
    let peakSlotIdx = 0;

    for (let d = 0; d < WEEKDAYS.length; d += 1) {
      const row: number[] = [];
      for (let s = 0; s < HEATMAP_SLOTS.length; s += 1) {
        const count = grid[d][s].size;
        row.push(count);
        totalSlots += count;
        if (count > peakCount) {
          peakCount = count;
          peakDayIdx = d;
          peakSlotIdx = s;
        }
      }
      matrix.push(row);
    }

    const idlePercent =
      peakCount === 0
        ? 100
        : Math.round(
            (1 - totalSlots / (peakCount * totalHeatmapCells)) * 1000
          ) / 10;

    return {
      building,
      totalSlots,
      peakCount,
      peakDay: peakCount > 0 ? WEEKDAYS[peakDayIdx] : '—',
      peakTime: peakCount > 0 ? HEATMAP_SLOTS[peakSlotIdx] : '—',
      idlePercent: Math.max(0, Math.min(100, idlePercent)),
      matrix,
    };
  });
}

/**
 * Aggregates per-faculty efficiency, retention, and transit summaries sorted by avgEfficiency desc.
 */
export function buildFacultySummaries(
  groupRankings: GroupRankItem[]
): FacultySummary[] {
  const facultyAgg = new Map<
    string,
    { count: number; effSum: number; retSum: number; transitSum: number }
  >();

  for (const item of groupRankings) {
    const entry = facultyAgg.get(item.faculty) ?? {
      count: 0,
      effSum: 0,
      retSum: 0,
      transitSum: 0,
    };
    entry.count += 1;
    entry.effSum += item.efficiencyScore;
    entry.retSum += item.predictedRetention;
    entry.transitSum += item.transitMinutes;
    facultyAgg.set(item.faculty, entry);
  }

  return Array.from(facultyAgg.entries())
    .map(([faculty, agg]) => ({
      faculty,
      groupsCount: agg.count,
      avgEfficiency: Math.round((agg.effSum / agg.count) * 10) / 10,
      avgRetention: Math.round((agg.retSum / agg.count) * 10) / 10,
      avgTransitMinutes: Math.round((agg.transitSum / agg.count) * 10) / 10,
    }))
    .sort((a, b) => {
      if (b.avgEfficiency !== a.avgEfficiency) {
        return b.avgEfficiency - a.avgEfficiency;
      }
      return a.faculty.localeCompare(b.faculty, 'ru');
    });
}
