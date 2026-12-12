// # Константы метрик и расписания ТГТУ
// # Назначение: Содержит сетку звонков, длительности перемен, циркадную кривую бодрости, дни недели, пресеты весов оптимизации и матрицу переходов между корпусами.
// # Методы и экспорты: BELL_SLOTS, BREAK_DURATION_AFTER_SLOT, CIRCADIAN_ALERTNESS, WEEKDAYS, WEEKDAYS_SHORT, WEIGHT_PRESETS, DEFAULT_WEIGHTS, EMPTY_CONSTRAINTS, BUILDING_DISTANCE_MIN

import type { ObjectiveWeights, OptimizationConstraints } from './types';

export const BELL_SLOTS = [
  '08:30',
  '10:15',
  '12:15',
  '14:00',
  '15:45',
  '17:30',
  '19:15',
] as const;

/** Exact TSTU break duration (minutes) between slot k and slot k+1. */
export const BREAK_DURATION_AFTER_SLOT: readonly number[] = [
  10, // 08:30-10:05 -> 10:15 (10 min)
  25, // 10:15-11:50 -> 12:15 (25 min lunch break)
  10, // 12:15-13:50 -> 14:00 (10 min)
  10, // 14:00-15:35 -> 15:45 (10 min)
  10, // 15:45-17:20 -> 17:30 (10 min)
  10, // 17:30-19:05 -> 19:15 (10 min)
];

/** Biological circadian cognitive alertness curve A(k) across bell slots k=0..6. */
export const CIRCADIAN_ALERTNESS: readonly number[] = [
  0.84, // 08:30
  1.0, // 10:15 (peak morning cognition)
  0.98, // 12:15
  0.88, // 14:00 (post-prandial dip)
  0.74, // 15:45
  0.6, // 17:30
  0.48, // 19:15
];

export const WEEKDAYS = [
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
] as const;

export const WEEKDAYS_SHORT: Record<string, string> = {
  Понедельник: 'Пн',
  Вторник: 'Вт',
  Среда: 'Ср',
  Четверг: 'Чт',
  Пятница: 'Пт',
  Суббота: 'Сб',
};

export const WEIGHT_PRESETS: Record<
  string,
  { label: string; description: string; weights: ObjectiveWeights }
> = {
  balanced: {
    label: 'Сбалансированный',
    description:
      'Баланс логистики, когнитивной нагрузки, DAG-порядка и комфорта преподавателей',
    weights: {
      gaps: 1.8,
      transits: 2.2,
      imbalance: 1.4,
      overload: 1.6,
      circadian: 0.7,
      stability: 0.25,
      teacherComfort: 1.4,
    },
  },
  noTransits: {
    label: 'Без переездов',
    description: 'Группирует занятия одного корпуса (Вц, Уч, ХТ) в один день',
    weights: {
      gaps: 1.6,
      transits: 3.0,
      imbalance: 0.8,
      overload: 1.2,
      circadian: 0.4,
      stability: 0.15,
      teacherComfort: 1.2,
    },
  },
  minimalEdits: {
    label: 'Минимум правок',
    description: 'Ищет 1–5 точечных перестановок с максимальным приростом E(S)',
    weights: {
      gaps: 1.8,
      transits: 2.4,
      imbalance: 1.0,
      overload: 1.4,
      circadian: 0.4,
      stability: 0.75,
      teacherComfort: 1.2,
    },
  },
  teacherFirst: {
    label: 'Комфорт преподавателей',
    description:
      'Минимизирует окна, перебежки и выходы преподавателей в нерабочие дни',
    weights: {
      gaps: 1.4,
      transits: 2.0,
      imbalance: 1.0,
      overload: 1.4,
      circadian: 0.5,
      stability: 0.25,
      teacherComfort: 2.8,
    },
  },
};

export const DEFAULT_WEIGHTS: ObjectiveWeights = WEIGHT_PRESETS.balanced.weights;

export const EMPTY_CONSTRAINTS: OptimizationConstraints = {
  blockedDays: [],
  lockedKeys: [],
};

/** Approximate walking/transit minutes between TSTU campus buildings. */
export const BUILDING_DISTANCE_MIN: Record<string, Record<string, number>> = {
  ХТ: { ХТ: 0, Уч: 2, Вц: 11, Ц: 24, М: 18, Л: 3 },
  Уч: { ХТ: 2, Уч: 0, Вц: 11, Ц: 24, М: 18, Л: 3 },
  Вц: { ХТ: 11, Уч: 11, Вц: 0, Ц: 28, М: 22, Л: 12 },
  Ц: { ХТ: 24, Уч: 24, Вц: 28, Ц: 0, М: 26, Л: 24 },
  М: { ХТ: 18, Уч: 18, Вц: 22, Ц: 26, М: 0, Л: 18 },
  Л: { ХТ: 3, Уч: 3, Вц: 12, Ц: 24, М: 18, Л: 0 },
};
