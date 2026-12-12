// # Сервис сбора и кеширования аналитики кампуса
// # Назначение: Батчами загружает и парсит расписания всех групп ТвГТУ, рассчитывает метрики эффективности, тепловые карты, сводки факультетов и граф преподавателей с 30-минутным кешем в памяти.
// # Методы и экспорты: fetchCampusAnalytics

import {
  parseGroupScheduleHtml,
  parseScheduleGroupsHtml,
} from '@/lib/tstu/parser';
import {
  DEFAULT_WEIGHTS,
  WEEKDAYS,
  evaluateWeekLessons,
  filterLessonsForWeek,
} from '@/lib/mlai/metrics';
import { computeTeacherCentrality } from './brandes';
import {
  buildFacultySummaries,
  createHeatmapAccumulator,
  finalizeBuildingHeatmaps,
  recordBuildingSlot,
} from './heatmaps';
import type { CampusAnalyticsPayload, GroupRankItem } from './types';

const TSTU_SCHEDULE_ENDPOINT =
  'https://new.tstu.tver.ru/api/tver_polytech_bot/schedule_groups';

const BATCH_SIZE = 32;
const FETCH_TIMEOUT_MS = 12_000;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes in-memory cache

interface CachedCampusStore {
  expiresAt: number;
  payload: CampusAnalyticsPayload;
}

let cachedStore: CachedCampusStore | null = null;
let inflightBuild: Promise<CampusAnalyticsPayload> | null = null;

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent': 'TSTU-Schedule-Parser/1.0 (Next.js 16.4)',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.text();
}

async function buildCampusAnalytics(): Promise<CampusAnalyticsPayload> {
  const indexHtml = await fetchHtml(TSTU_SCHEDULE_ENDPOINT);
  const groupsPayload = parseScheduleGroupsHtml(indexHtml);
  const activeParity: 'blue' | 'red' =
    groupsPayload.weekParity === 'red' ? 'red' : 'blue';

  const buildingGrids = createHeatmapAccumulator();
  const groupRankings: GroupRankItem[] = [];
  const teacherGroupMap = new Map<string, Set<string>>();
  const teacherFacultyMap = new Map<string, Set<string>>();

  const groups = groupsPayload.groups;

  for (let i = 0; i < groups.length; i += BATCH_SIZE) {
    const batch = groups.slice(i, i + BATCH_SIZE);
    const batchResults = await Promise.all(
      batch.map(async (group) => {
        try {
          const groupHtml = await fetchHtml(group.url);
          const parsed = parseGroupScheduleHtml(groupHtml, group.id);
          return { group, parsed };
        } catch {
          // Skip transient single-group failures so campus analytics stays resilient.
          return null;
        }
      })
    );

    for (const item of batchResults) {
      if (!item) continue;
      const { group, parsed } = item;

      // 1. Collect teacher memberships across all lessons of this group
      for (const lesson of parsed.lessons) {
        if (!lesson.teacher || lesson.teacher === '—') continue;

        let teacherGroups = teacherGroupMap.get(lesson.teacher);
        if (!teacherGroups) {
          teacherGroups = new Set<string>();
          teacherGroupMap.set(lesson.teacher, teacherGroups);
        }
        teacherGroups.add(group.name);

        let teacherFaculties = teacherFacultyMap.get(lesson.teacher);
        if (!teacherFaculties) {
          teacherFaculties = new Set<string>();
          teacherFacultyMap.set(lesson.teacher, teacherFaculties);
        }
        teacherFaculties.add(group.faculty);
      }

      // 2. Active-week lessons for heatmaps and group efficiency evaluation
      const weekLessons = filterLessonsForWeek(parsed.lessons, activeParity);
      if (weekLessons.length === 0) continue;

      for (const lesson of weekLessons) {
        recordBuildingSlot(buildingGrids, lesson);
      }

      // Auto-detect empty Monday/Friday as standard TSTU ВУЦ days
      const busyDays = new Set(parsed.lessons.map((l) => l.day));
      const autoVuc = WEEKDAYS.filter(
        (d) => (d === 'Понедельник' || d === 'Пятница') && !busyDays.has(d)
      );

      const metrics = evaluateWeekLessons(
        weekLessons,
        DEFAULT_WEIGHTS,
        { blockedDays: autoVuc, lockedKeys: [] },
        activeParity
      );

      if (metrics.totalLessons === 0) continue;

      groupRankings.push({
        id: group.id,
        name: group.name,
        faculty: group.faculty,
        efficiencyScore: metrics.efficiencyScore,
        totalLoss: metrics.totalLoss,
        predictedRetention: metrics.predictedRetention,
        transitMinutes: metrics.transitMinutes,
        maxLateProbability: metrics.maxLateProbability,
        gapCount: metrics.gapCount,
        dagInversions: metrics.dagInversions,
        totalLessons: metrics.totalLessons,
      });
    }
  }

  const buildingHeatmaps = finalizeBuildingHeatmaps(buildingGrids);

  // Sort group rankings by efficiencyScore desc, then totalLoss asc
  groupRankings.sort((a, b) => {
    if (b.efficiencyScore !== a.efficiencyScore) {
      return b.efficiencyScore - a.efficiencyScore;
    }
    if (a.totalLoss !== b.totalLoss) {
      return a.totalLoss - b.totalLoss;
    }
    return a.name.localeCompare(b.name, 'ru');
  });

  const facultySummaries = buildFacultySummaries(groupRankings);
  const faculties = facultySummaries
    .map((item) => item.faculty)
    .sort((a, b) => a.localeCompare(b, 'ru'));

  const { teacherCentrality, topGraphNodes, topGraphEdges } =
    computeTeacherCentrality(teacherGroupMap, teacherFacultyMap);

  return {
    fetchedAt: new Date().toISOString(),
    weekParity: groupsPayload.weekParity,
    totalGroupsAnalyzed: groupRankings.length,
    totalTeachersAnalyzed: teacherGroupMap.size,
    faculties,
    buildingHeatmaps,
    facultySummaries,
    groupRankings,
    teacherCentrality,
    topGraphNodes,
    topGraphEdges,
  };
}

/**
 * Fetches and aggregates campus-wide TSTU analytics:
 * building occupancy heatmaps, group efficiency rankings, faculty summaries,
 * and Brandes Betweenness Centrality on the teacher co-occurrence graph.
 */
export async function fetchCampusAnalytics(
  forceRefresh = false
): Promise<CampusAnalyticsPayload> {
  if (!forceRefresh && cachedStore && Date.now() < cachedStore.expiresAt) {
    return cachedStore.payload;
  }

  if (!inflightBuild) {
    inflightBuild = buildCampusAnalytics()
      .then((payload) => {
        cachedStore = {
          expiresAt: Date.now() + CACHE_TTL_MS,
          payload,
        };
        return payload;
      })
      .finally(() => {
        inflightBuild = null;
      });
  }

  return inflightBuild;
}
