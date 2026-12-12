// # Типы метаэвристических решателей расписания
// # Назначение: Общие интерфейсы позиций, атомарных слотов, траектории сходимости, переносов, итогов оптимизации, бенчмарка алгоритмов и точек Парето.
// # Методы и экспорты: интерфейсы SlotPosition, SlotUnit, ConvergencePoint, ProposedMove, OptimizationResult, AlgorithmBenchmarkEntry, ParetoPoint.

import type { ScheduleMetrics } from '@/lib/mlai/metrics';
import type { LessonParity, ScheduleLesson } from '@/lib/tstu/types';

export interface SlotPosition {
  day: string;
  time: string;
}

export interface SlotUnit {
  originalDay: string;
  originalTime: string;
  parity: LessonParity;
  locked: boolean;
  teachers: string[];
  lessons: ScheduleLesson[];
}

export interface ConvergencePoint {
  step: number;
  currentLoss: number;
  bestLoss: number;
  temperature: number;
}

export interface ProposedMove {
  lessonIndex: number;
  subject: string;
  lessonType: string;
  room: string;
  building: string;
  parity: LessonParity;
  fromDay: string;
  fromTime: string;
  toDay: string;
  toTime: string;
}

export interface OptimizationResult {
  beforeBlue: ScheduleMetrics;
  beforeRed: ScheduleMetrics;
  afterBlue: ScheduleMetrics;
  afterRed: ScheduleMetrics;
  beforeJointEfficiency: number;
  afterJointEfficiency: number;
  beforeJointLoss: number;
  afterJointLoss: number;
  deltaEfficiency: number;
  deltaLoss: number;
  originalLessons: ScheduleLesson[];
  optimizedLessons: ScheduleLesson[];
  movedKeys: Set<string>; // `${day}|${time}|${parity}`
  iterations: number;
  acceptedMoves: number;
  rejectedByConstraints: number;
  history: ConvergencePoint[];
  changes: ProposedMove[];
}

export interface AlgorithmBenchmarkEntry {
  id: 'sa' | 'tabu' | 'ga';
  name: string;
  runtimeMs: number;
  result: OptimizationResult;
}

export interface ParetoPoint {
  mu: number; // Student weight ratio in [0.15, 0.9]
  studentScore: number;
  teacherScore: number;
  jointEfficiency: number;
  movesCount: number;
  result: OptimizationResult;
}
