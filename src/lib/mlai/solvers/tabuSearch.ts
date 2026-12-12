// # Поиск с запретами (Tabu Search)
// # Назначение: Метаэвристическая оптимизация расписания с краткосрочным списком запретов (tenure = 12), выборкой допустимых соседей и критерием аспирации при улучшении глобального оптимума.
// # Методы и экспорты: runTabuSearch.

import {
  BELL_SLOTS,
  EMPTY_CONSTRAINTS,
  WEEKDAYS,
  type ObjectiveWeights,
  type OptimizationConstraints,
} from '@/lib/mlai/metrics';
import type { ScheduleLesson } from '@/lib/tstu/types';
import {
  buildSlotUnits,
  evaluatePenalizedPositions,
  finalizeOptimizationResult,
  hasInternalCollision,
  isTeacherAvailableAt,
} from './constraints';
import { createRng } from './rng';
import type {
  ConvergencePoint,
  OptimizationResult,
  SlotPosition,
} from './types';

/** Tabu Search metaheuristic with aspiration criterion & short-term memory tenure. */
export function runTabuSearch(
  allLessons: ScheduleLesson[],
  weights: ObjectiveWeights,
  constraints: OptimizationConstraints = EMPTY_CONSTRAINTS,
  iterations = 120
): OptimizationResult {
  const lockedSet = new Set(constraints.lockedKeys);
  const blockedSet = new Set(constraints.blockedDays);
  const allowedDays = WEEKDAYS.filter((d) => !blockedSet.has(d));
  const candidateSlots = BELL_SLOTS.slice(0, 5);
  const units = buildSlotUnits(allLessons, lockedSet);
  const movable = units
    .map((u, i) => (u.locked ? -1 : i))
    .filter((i) => i !== -1);

  let currPos: SlotPosition[] = units.map((u) => ({
    day: u.originalDay,
    time: u.originalTime,
  }));
  let bestPos: SlotPosition[] = currPos.map((p) => ({ ...p }));
  let currEval = evaluatePenalizedPositions(units, currPos, weights, constraints);
  let bestEval = currEval;

  const tabuUntil = new Map<string, number>();
  const tenure = 12;
  const rng = createRng(9001 + units.length * 37);
  let accepted = 0;
  let rejected = 0;
  const history: ConvergencePoint[] = [
    {
      step: 0,
      currentLoss: currEval.pureLoss,
      bestLoss: bestEval.pureLoss,
      temperature: 0,
    },
  ];

  if (movable.length === 0 || allowedDays.length === 0) {
    return finalizeOptimizationResult(
      allLessons,
      units,
      bestPos,
      weights,
      constraints,
      0,
      0,
      0,
      history
    );
  }

  for (let step = 1; step <= iterations; step += 1) {
    let bestNeighborPos: SlotPosition[] | null = null;
    let bestNeighborEval: ReturnType<typeof evaluatePenalizedPositions> | null =
      null;
    let bestMoveKey = '';

    // Sample 24 feasible candidate moves per iteration
    for (let sample = 0; sample < 24; sample += 1) {
      const idx = movable[Math.floor(rng() * movable.length)];
      const nextDay = allowedDays[Math.floor(rng() * allowedDays.length)];
      const nextTime =
        candidateSlots[Math.floor(rng() * candidateSlots.length)];

      if (currPos[idx].day === nextDay && currPos[idx].time === nextTime) {
        continue;
      }
      if (
        hasInternalCollision(units, currPos, idx, nextDay, nextTime) ||
        !isTeacherAvailableAt(units[idx], nextDay, nextTime, constraints)
      ) {
        rejected += 1;
        continue;
      }

      const moveKey = `${idx}|${nextDay}|${nextTime}`;
      const isTabu = (tabuUntil.get(moveKey) ?? 0) > step;
      const trialPos = currPos.map((p, j) =>
        j === idx ? { day: nextDay, time: nextTime } : p
      );
      const trialEval = evaluatePenalizedPositions(
        units,
        trialPos,
        weights,
        constraints
      );

      // Aspiration criterion: allow tabu move if it beats global best
      if (isTabu && trialEval.penalizedLoss >= bestEval.penalizedLoss - 1e-5) {
        continue;
      }

      if (
        !bestNeighborEval ||
        trialEval.penalizedLoss < bestNeighborEval.penalizedLoss
      ) {
        bestNeighborPos = trialPos;
        bestNeighborEval = trialEval;
        bestMoveKey = moveKey;
      }
    }

    if (bestNeighborPos && bestNeighborEval) {
      currPos = bestNeighborPos;
      currEval = bestNeighborEval;
      tabuUntil.set(bestMoveKey, step + tenure);
      accepted += 1;

      if (currEval.penalizedLoss < bestEval.penalizedLoss - 1e-5) {
        bestPos = currPos.map((p) => ({ ...p }));
        bestEval = currEval;
      }
    }

    if (step % 2 === 0 || step === iterations) {
      history.push({
        step,
        currentLoss: currEval.pureLoss,
        bestLoss: bestEval.pureLoss,
        temperature: 0,
      });
    }
  }

  return finalizeOptimizationResult(
    allLessons,
    units,
    bestPos,
    weights,
    constraints,
    iterations,
    accepted,
    rejected,
    history
  );
}
