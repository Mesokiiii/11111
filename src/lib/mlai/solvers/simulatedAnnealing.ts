// # Имитация отжига (Simulated Annealing) с 2-opt и доводкой
// # Назначение: Совместная двухнедельная оптимизация расписания методом имитации отжига (перенос и обмен пар с критерием Метрополиса) с последующим детерминированным наискорейшим спуском и соблюдением всех жёстких ограничений.
// # Методы и экспорты: runSimulatedAnnealing.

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

/**
 * Coupled Two-Week Constrained Simulated Annealing (Relocate + 2-opt Swap)
 * followed by Steepest-Descent Polish.
 *
 * Jointly optimizes BOTH Blue (Синяя) and Red (Красная) weeks simultaneously so that:
 * - Every-week ('every') classes move synchronously across both weeks with zero cross-week collisions
 * - Blue-only ('blue') and Red-only ('red') classes can legally share the same (day, time) slot
 * - Blocked days (ВУЦ) are strictly forbidden
 * - Locked slots (shared multi-group lectures + manual locks) stay fixed
 * - External teacher busy slots across all 438 TSTU groups are checked with exact parity overlap
 */
export function runSimulatedAnnealing(
  allGroupLessons: ScheduleLesson[],
  weights: ObjectiveWeights,
  constraints: OptimizationConstraints = EMPTY_CONSTRAINTS,
  iterations = 1800
): OptimizationResult {
  const lockedKeySet = new Set(constraints.lockedKeys);
  const blockedDaySet = new Set(constraints.blockedDays);
  const allowedDays = WEEKDAYS.filter((d) => !blockedDaySet.has(d));

  const units = buildSlotUnits(allGroupLessons, lockedKeySet);
  const movableIndices = units
    .map((u, idx) => (u.locked ? -1 : idx))
    .filter((idx) => idx !== -1);

  let currentPos: SlotPosition[] = units.map((u) => ({
    day: u.originalDay,
    time: u.originalTime,
  }));
  let currentObj = evaluatePenalizedPositions(
    units,
    currentPos,
    weights,
    constraints
  );

  if (movableIndices.length === 0 || allowedDays.length === 0) {
    return finalizeOptimizationResult(
      allGroupLessons,
      units,
      currentPos,
      weights,
      constraints,
      0,
      0,
      0,
      [
        {
          step: 0,
          currentLoss: currentObj.pureLoss,
          bestLoss: currentObj.pureLoss,
          temperature: 1,
        },
      ]
    );
  }

  const rng = createRng(1337 + units.length * 97 + allowedDays.length * 13);
  const candidateSlots = BELL_SLOTS.slice(0, 5); // 08:30 .. 15:45

  let bestPos: SlotPosition[] = currentPos.map((p) => ({ ...p }));
  let bestObj = { ...currentObj };

  const initialTemp = Math.max(1.2, currentObj.pureLoss * 0.35);
  const finalTemp = 0.015;
  const coolingRate = Math.pow(finalTemp / initialTemp, 1 / iterations);
  let temperature = initialTemp;
  let acceptedMoves = 0;
  let rejectedByConstraints = 0;

  const history: ConvergencePoint[] = [
    {
      step: 0,
      currentLoss: currentObj.pureLoss,
      bestLoss: bestObj.pureLoss,
      temperature: Math.round(temperature * 100) / 100,
    },
  ];

  const sampleEvery = Math.max(1, Math.floor(iterations / 60));

  for (let step = 1; step <= iterations; step += 1) {
    const candidatePos: SlotPosition[] = currentPos.map((p) => ({ ...p }));
    const doSwap = rng() < 0.45 && movableIndices.length >= 2;
    let validMove = false;

    if (doSwap) {
      const pickA = Math.floor(rng() * movableIndices.length);
      let pickB = Math.floor(rng() * (movableIndices.length - 1));
      if (pickB >= pickA) pickB += 1;

      const a = movableIndices[pickA];
      const b = movableIndices[pickB];
      const posA = candidatePos[a];
      const posB = candidatePos[b];

      const validA =
        !blockedDaySet.has(posB.day) &&
        !hasInternalCollision(units, candidatePos, a, posB.day, posB.time, b) &&
        isTeacherAvailableAt(units[a], posB.day, posB.time, constraints);
      const validB =
        !blockedDaySet.has(posA.day) &&
        !hasInternalCollision(units, candidatePos, b, posA.day, posA.time, a) &&
        isTeacherAvailableAt(units[b], posA.day, posA.time, constraints);

      if (validA && validB) {
        candidatePos[a] = posB;
        candidatePos[b] = posA;
        validMove = true;
      } else {
        rejectedByConstraints += 1;
      }
    } else {
      const idx = movableIndices[Math.floor(rng() * movableIndices.length)];
      const nextDay = allowedDays[Math.floor(rng() * allowedDays.length)];
      const nextTime =
        candidateSlots[Math.floor(rng() * candidateSlots.length)];

      if (
        nextDay !== candidatePos[idx].day ||
        nextTime !== candidatePos[idx].time
      ) {
        if (
          hasInternalCollision(units, candidatePos, idx, nextDay, nextTime) ||
          !isTeacherAvailableAt(units[idx], nextDay, nextTime, constraints)
        ) {
          rejectedByConstraints += 1;
        } else {
          candidatePos[idx] = { day: nextDay, time: nextTime };
          validMove = true;
        }
      }
    }

    if (validMove) {
      const candidateObj = evaluatePenalizedPositions(
        units,
        candidatePos,
        weights,
        constraints
      );
      const delta = candidateObj.penalizedLoss - currentObj.penalizedLoss;

      if (
        delta <= 0 ||
        rng() < Math.exp(-delta / Math.max(temperature, 1e-4))
      ) {
        currentPos = candidatePos;
        currentObj = candidateObj;
        acceptedMoves += 1;

        if (currentObj.penalizedLoss < bestObj.penalizedLoss - 1e-6) {
          bestPos = currentPos.map((p) => ({ ...p }));
          bestObj = { ...currentObj };
        }
      }
    }

    temperature *= coolingRate;

    if (step % sampleEvery === 0 || step === iterations) {
      history.push({
        step,
        currentLoss: Math.round(currentObj.pureLoss * 100) / 100,
        bestLoss: Math.round(bestObj.pureLoss * 100) / 100,
        temperature: Math.round(temperature * 1000) / 1000,
      });
    }
  }

  // Deterministic Steepest-Descent Polish respecting BOTH weeks and all hard constraints
  let improved = true;
  let polishPass = 0;
  while (improved && polishPass < 5) {
    improved = false;
    polishPass += 1;

    for (const i of movableIndices) {
      for (const day of allowedDays) {
        for (const time of candidateSlots) {
          if (bestPos[i].day === day && bestPos[i].time === time) continue;
          if (hasInternalCollision(units, bestPos, i, day, time)) continue;
          if (!isTeacherAvailableAt(units[i], day, time, constraints)) {
            continue;
          }

          const trial = bestPos.map((p, j) => (j === i ? { day, time } : p));
          const trialObj = evaluatePenalizedPositions(
            units,
            trial,
            weights,
            constraints
          );
          if (trialObj.penalizedLoss < bestObj.penalizedLoss - 1e-4) {
            bestPos = trial;
            bestObj = trialObj;
            improved = true;
          }
        }
      }
    }
  }

  history[history.length - 1] = {
    step: iterations,
    currentLoss: bestObj.pureLoss,
    bestLoss: bestObj.pureLoss,
    temperature: 0,
  };

  return finalizeOptimizationResult(
    allGroupLessons,
    units,
    bestPos,
    weights,
    constraints,
    iterations,
    acceptedMoves,
    rejectedByConstraints,
    history
  );
}
