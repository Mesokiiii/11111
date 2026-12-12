// # Ограничения, проверка коллизий и оценка расписания
// # Назначение: Группировка подгрупп в атомарные слоты, проверка жёстких ограничений преподавателей и внутренних пересечений чётности, совместная оценка Синей и Красной недель и сборка итогового результата оптимизации.
// # Методы и экспорты: buildSlotUnits, isTeacherAvailableAt, hasInternalCollision, materializeLessons, countMovedUnits, evaluateJointSchedule, evaluatePenalizedPositions, finalizeOptimizationResult.

import {
  WEEKDAYS,
  evaluateWeekLessons,
  extractBuildingCode,
  filterLessonsForWeek,
  getSlotIndex,
  paritiesOverlap,
  type ObjectiveWeights,
  type OptimizationConstraints,
  type ScheduleMetrics,
} from '@/lib/mlai/metrics';
import type { ScheduleLesson } from '@/lib/tstu/types';
import type {
  ConvergencePoint,
  OptimizationResult,
  ProposedMove,
  SlotPosition,
  SlotUnit,
} from './types';

/**
 * Groups simultaneous lessons (e.g. subgroups) sharing the exact same
 * (day, time, parity) into atomic movable units.
 */
export function buildSlotUnits(
  allLessons: ScheduleLesson[],
  lockedKeySet: Set<string>
): SlotUnit[] {
  const map = new Map<string, SlotUnit>();
  for (const lesson of allLessons) {
    const key = `${lesson.day}|${lesson.time}|${lesson.parity}`;
    const existing = map.get(key);
    if (existing) {
      existing.lessons.push(lesson);
      if (
        lesson.teacher &&
        lesson.teacher !== '—' &&
        !existing.teachers.includes(lesson.teacher)
      ) {
        existing.teachers.push(lesson.teacher);
      }
    } else {
      map.set(key, {
        originalDay: lesson.day,
        originalTime: lesson.time,
        parity: lesson.parity,
        locked: lockedKeySet.has(key),
        teachers:
          lesson.teacher && lesson.teacher !== '—' ? [lesson.teacher] : [],
        lessons: [lesson],
      });
    }
  }
  return Array.from(map.values());
}

/**
 * Verifies hard teacher constraints at (day, time):
 * 1. Explicit per-teacher blocked days
 * 2. Strict inferred working-day mode
 * 3. Parity-aware external slot collisions across all TSTU groups
 */
export function isTeacherAvailableAt(
  unit: SlotUnit,
  day: string,
  time: string,
  constraints: OptimizationConstraints
): boolean {
  for (const teacher of unit.teachers) {
    const manualBlocked = constraints.teacherBlockedDays?.[teacher];
    if (manualBlocked && manualBlocked.includes(day)) {
      return false;
    }

    if (constraints.strictTeacherWorkdays && constraints.teacherActiveDays) {
      const activeDays = constraints.teacherActiveDays[teacher];
      if (activeDays && activeDays.length > 0 && !activeDays.includes(day)) {
        return false;
      }
    }

    const extList = constraints.teacherExternalSlots?.[teacher];
    if (extList) {
      for (const ext of extList) {
        if (
          ext.day === day &&
          ext.time === time &&
          paritiesOverlap(unit.parity, ext.parity)
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

/**
 * Checks whether placing `units[unitIdx]` at `(targetDay, targetTime)`
 * overlaps with any other scheduled unit's parity within the same group.
 */
export function hasInternalCollision(
  units: SlotUnit[],
  positions: SlotPosition[],
  unitIdx: number,
  targetDay: string,
  targetTime: string,
  ignoreIdx = -1
): boolean {
  const targetParity = units[unitIdx].parity;
  for (let j = 0; j < units.length; j += 1) {
    if (j === unitIdx || j === ignoreIdx) continue;
    if (positions[j].day === targetDay && positions[j].time === targetTime) {
      if (paritiesOverlap(targetParity, units[j].parity)) {
        return true;
      }
    }
  }
  return false;
}

/** Expands atomic slot units and their current positions back into flat lessons. */
export function materializeLessons(
  units: SlotUnit[],
  positions: SlotPosition[]
): ScheduleLesson[] {
  const result: ScheduleLesson[] = [];
  for (let i = 0; i < units.length; i += 1) {
    const pos = positions[i];
    for (const lesson of units[i].lessons) {
      result.push({ ...lesson, day: pos.day, time: pos.time });
    }
  }
  return result;
}

/** Counts how many slot units moved away from their original (day, time). */
export function countMovedUnits(
  units: SlotUnit[],
  positions: SlotPosition[]
): number {
  let moved = 0;
  for (let i = 0; i < units.length; i += 1) {
    if (
      positions[i].day !== units[i].originalDay ||
      positions[i].time !== units[i].originalTime
    ) {
      moved += 1;
    }
  }
  return moved;
}

/** Jointly evaluates both Blue and Red weeks for a lesson list. */
export function evaluateJointSchedule(
  lessons: ScheduleLesson[],
  weights: ObjectiveWeights,
  constraints: OptimizationConstraints
): {
  blue: ScheduleMetrics;
  red: ScheduleMetrics;
  jointLoss: number;
  jointEfficiency: number;
} {
  const blue = evaluateWeekLessons(
    filterLessonsForWeek(lessons, 'blue'),
    weights,
    constraints,
    'blue'
  );
  const red = evaluateWeekLessons(
    filterLessonsForWeek(lessons, 'red'),
    weights,
    constraints,
    'red'
  );
  const jointLoss =
    Math.round(((blue.totalLoss + red.totalLoss) / 2) * 100) / 100;
  const jointEfficiency =
    Math.round(((blue.efficiencyScore + red.efficiencyScore) / 2) * 10) / 10;

  return { blue, red, jointLoss, jointEfficiency };
}

/** Evaluates candidate unit positions with the stability move penalty applied. */
export function evaluatePenalizedPositions(
  units: SlotUnit[],
  positions: SlotPosition[],
  weights: ObjectiveWeights,
  constraints: OptimizationConstraints
): {
  blue: ScheduleMetrics;
  red: ScheduleMetrics;
  lessons: ScheduleLesson[];
  pureLoss: number;
  penalizedLoss: number;
  jointEfficiency: number;
} {
  const lessons = materializeLessons(units, positions);
  const { blue, red, jointLoss, jointEfficiency } = evaluateJointSchedule(
    lessons,
    weights,
    constraints
  );
  const moved = countMovedUnits(units, positions);
  return {
    blue,
    red,
    lessons,
    pureLoss: jointLoss,
    penalizedLoss: jointLoss + weights.stability * moved,
    jointEfficiency,
  };
}

/** Assembles a sorted, diff-annotated OptimizationResult from final best positions. */
export function finalizeOptimizationResult(
  allLessons: ScheduleLesson[],
  units: SlotUnit[],
  bestPos: SlotPosition[],
  weights: ObjectiveWeights,
  constraints: OptimizationConstraints,
  iterations: number,
  acceptedMoves: number,
  rejectedByConstraints: number,
  history: ConvergencePoint[]
): OptimizationResult {
  const before = evaluateJointSchedule(allLessons, weights, constraints);
  const after = evaluatePenalizedPositions(
    units,
    bestPos,
    weights,
    constraints
  );

  const changes: ProposedMove[] = [];
  const movedKeys = new Set<string>();

  for (let i = 0; i < units.length; i += 1) {
    const unit = units[i];
    const pos = bestPos[i];
    if (pos.day !== unit.originalDay || pos.time !== unit.originalTime) {
      const lead = unit.lessons[0];
      movedKeys.add(`${pos.day}|${pos.time}|${unit.parity}`);
      changes.push({
        lessonIndex: i,
        subject: lead.subject,
        lessonType: lead.lessonType,
        room: lead.room,
        building: extractBuildingCode(lead.room),
        parity: unit.parity,
        fromDay: unit.originalDay,
        fromTime: unit.originalTime,
        toDay: pos.day,
        toTime: pos.time,
      });
    }
  }

  const dayRank = new Map<string, number>(WEEKDAYS.map((d, i) => [d, i]));
  after.lessons.sort((a, b) => {
    const dDiff = (dayRank.get(a.day) ?? 99) - (dayRank.get(b.day) ?? 99);
    if (dDiff !== 0) return dDiff;
    return getSlotIndex(a.time) - getSlotIndex(b.time);
  });

  return {
    beforeBlue: before.blue,
    beforeRed: before.red,
    afterBlue: after.blue,
    afterRed: after.red,
    beforeJointEfficiency: before.jointEfficiency,
    afterJointEfficiency: after.jointEfficiency,
    beforeJointLoss: before.jointLoss,
    afterJointLoss: after.pureLoss,
    deltaEfficiency:
      Math.round((after.jointEfficiency - before.jointEfficiency) * 10) / 10,
    deltaLoss: Math.round((before.jointLoss - after.pureLoss) * 100) / 100,
    originalLessons: allLessons,
    optimizedLessons: after.lessons,
    movedKeys,
    iterations,
    acceptedMoves,
    rejectedByConstraints,
    history,
    changes,
  };
}
