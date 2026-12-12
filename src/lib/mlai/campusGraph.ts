// # Публичный фасад аналитики кампуса и графа преподавателей
// # Назначение: Реэкспортирует основные типы данных и функцию загрузки кампусной аналитики из подмодулей `campus/*`.
// # Методы и экспорты: BuildingHeatmap, GroupRankItem, FacultySummary, TeacherCentralityItem, GraphEdge, CampusAnalyticsPayload, fetchCampusAnalytics

export type {
  BuildingHeatmap,
  GroupRankItem,
  FacultySummary,
  TeacherCentralityItem,
  GraphEdge,
  CampusAnalyticsPayload,
} from './campus/types';

export { fetchCampusAnalytics } from './campus/service';
