// # Типы метрик расписания
// # Назначение: Описывает интерфейсы весов целевой функции, ограничений, переходов между корпусами, диагностики и сводных метрик расписания и экзаменов.
// # Методы и экспорты: ObjectiveWeights, BuildingTransition, ExternalSlotConstraint, OptimizationConstraints, DiagnosticIssue, DayBreakdown, ScheduleMetrics, ExamReadinessAnalysis

import type { LessonParity } from '@/lib/tstu/types';

export interface ObjectiveWeights {
  gaps: number;
  transits: number;
  imbalance: number;
  overload: number;
  circadian: number;
  stability: number;
  teacherComfort: number;
}

export interface BuildingTransition {
  day: string;
  fromTime: string;
  toTime: string;
  fromBuilding: string;
  toBuilding: string;
  minutes: number;
  breakMinutes: number;
  lateProbability: number; // 0..1
  tight: boolean;
}

export interface ExternalSlotConstraint {
  day: string;
  time: string;
  building: string;
  parity: LessonParity;
}

export interface OptimizationConstraints {
  blockedDays: string[];
  lockedKeys: string[]; // `${day}|${time}|${parity}`
  teacherExternalSlots?: Record<string, ExternalSlotConstraint[]>;
  teacherBlockedDays?: Record<string, string[]>;
  teacherActiveDays?: Record<string, string[]>;
  strictTeacherWorkdays?: boolean;
}

export interface DiagnosticIssue {
  severity: 'high' | 'medium';
  category: 'transit' | 'gap' | 'overload' | 'teacher' | 'dag';
  day: string;
  summary: string;
  detail: string;
}

export interface DayBreakdown {
  day: string;
  count: number;
  gaps: number;
  transitMinutes: number;
  cognitiveLoad: number;
  buildings: string[];
  blocked: boolean;
}

export interface ScheduleMetrics {
  efficiencyScore: number; // 0..100
  studentScore: number; // 0..100 (for Pareto X-axis)
  teacherScore: number; // 0..100 (for Pareto Y-axis)
  totalLoss: number; // J(S) >= 0
  studentLoss: number;
  teacherLoss: number;
  totalLessons: number;
  gapCount: number;
  transitMinutes: number;
  tightTransitions: number;
  maxLateProbability: number; // 0..1
  dagInversions: number;
  predictedRetention: number; // 0..100% predicted cognitive attention retention
  teacherTransitIssues: number;
  overloadedDays: number;
  shannonEntropy: number; // normalized 0..1
  klDivergence: number; // D_KL(P || U) >= 0
  giniIndex: number; // G in [0, 1]
  dailyVariance: number; // sigma^2
  overloadPenalty: number;
  circadianPenalty: number;
  dayBreakdown: DayBreakdown[];
  transitions: BuildingTransition[];
  issues: DiagnosticIssue[];
  components: {
    gaps: number;
    transits: number;
    imbalance: number;
    overload: number;
    circadian: number;
    teacherComfort: number;
  };
}

export interface ExamReadinessAnalysis {
  examCount: number;
  minGapDays: number | null;
  avgGapDays: number | null;
  readinessIndex: number; // 0..100% Ebbinghaus readiness
  intervals: Array<{
    fromDate: string;
    toDate: string;
    toSubject: string;
    gapDays: number;
    risk: 'high' | 'medium' | 'low';
  }>;
}
