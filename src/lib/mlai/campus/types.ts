// # Типы аналитики кампуса ТвГТУ
// # Назначение: Описывает структуры данных для тепловых карт корпусов, рейтингов групп, сводок по факультетам и графа центральности преподавателей.
// # Методы и экспорты: BuildingHeatmap, GroupRankItem, FacultySummary, TeacherCentralityItem, GraphEdge, CampusAnalyticsPayload

import type { WeekParity } from '@/lib/tstu/types';

export interface BuildingHeatmap {
  building: string;
  totalSlots: number;
  peakCount: number;
  peakDay: string;
  peakTime: string;
  idlePercent: number;
  matrix: number[][];
}

export interface GroupRankItem {
  id: string;
  name: string;
  faculty: string;
  efficiencyScore: number;
  totalLoss: number;
  predictedRetention: number;
  transitMinutes: number;
  maxLateProbability: number;
  gapCount: number;
  dagInversions: number;
  totalLessons: number;
}

export interface FacultySummary {
  faculty: string;
  groupsCount: number;
  avgEfficiency: number;
  avgRetention: number;
  avgTransitMinutes: number;
}

export interface TeacherCentralityItem {
  name: string;
  shortName: string;
  faculties: string[];
  facultiesCount: number;
  groupsCount: number;
  degree: number;
  betweenness: number;
  normalizedBetweenness: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight: number;
}

export interface CampusAnalyticsPayload {
  fetchedAt: string;
  weekParity: WeekParity;
  totalGroupsAnalyzed: number;
  totalTeachersAnalyzed: number;
  faculties: string[];
  buildingHeatmaps: BuildingHeatmap[];
  facultySummaries: FacultySummary[];
  groupRankings: GroupRankItem[];
  teacherCentrality: TeacherCentralityItem[];
  topGraphNodes: TeacherCentralityItem[];
  topGraphEdges: GraphEdge[];
}
