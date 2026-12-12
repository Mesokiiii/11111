// # Генетический алгоритм (Genetic Algorithm)
// # Назначение: Популяционная оптимизация расписания с элитизмом (сохранение топ-3 особей), турнирным отбором, допустимым кроссовером и мутацией в рамках всех ограничений.
// # Методы и экспорты: runGeneticAlgorithm.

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

/** Genetic Algorithm with tournament selection, feasible crossover, mutation & elitism. */
export function runGeneticAlgorithm(
  allLessons: ScheduleLesson[],
  weights: ObjectiveWeights,
  constraints: OptimizationConstraints = EMPTY_CONSTRAINTS,
  generations = 45,
  popSize = 22
): OptimizationResult {
  const lockedSet = new Set(constraints.lockedKeys);
  const blockedSet = new Set(constraints.blockedDays);
  const allowedDays = WEEKDAYS.filter((d) => !blockedSet.has(d));
  const candidateSlots = BELL_SLOTS.slice(0, 5);
  const units = buildSlotUnits(allLessons, lockedSet);
  const movable = units
    .map((u, i) => (u.locked ? -1 : i))
    .filter((i) => i !== -1);

  const initPos: SlotPosition[] = units.map((u) => ({
    day: u.originalDay,
    time: u.originalTime,
  }));
  const initEval = evaluatePenalizedPositions(units, initPos, weights, constraints);

  if (movable.length === 0 || allowedDays.length === 0) {
    return finalizeOptimizationResult(
      allLessons,
      units,
      initPos,
      weights,
      constraints,
      0,
      0,
      0,
      [
        {
          step: 0,
          currentLoss: initEval.pureLoss,
          bestLoss: initEval.pureLoss,
          temperature: 0,
        },
      ]
    );
  }

  const rng = createRng(7777 + units.length * 53);
  let rejected = 0;
  let accepted = 0;

  function mutate(pos: SlotPosition[], attempts = 2): SlotPosition[] {
    const out = pos.map((p) => ({ ...p }));
    for (let a = 0; a < attempts; a += 1) {
      const idx = movable[Math.floor(rng() * movable.length)];
      const nextDay = allowedDays[Math.floor(rng() * allowedDays.length)];
      const nextTime =
        candidateSlots[Math.floor(rng() * candidateSlots.length)];
      if (
        !hasInternalCollision(units, out, idx, nextDay, nextTime) &&
        isTeacherAvailableAt(units[idx], nextDay, nextTime, constraints)
      ) {
        out[idx] = { day: nextDay, time: nextTime };
        accepted += 1;
      } else {
        rejected += 1;
      }
    }
    return out;
  }

  function crossover(p1: SlotPosition[], p2: SlotPosition[]): SlotPosition[] {
    const child = p1.map((p) => ({ ...p }));
    for (const idx of movable) {
      if (rng() < 0.4) {
        const gene = p2[idx];
        if (
          !hasInternalCollision(units, child, idx, gene.day, gene.time) &&
          isTeacherAvailableAt(units[idx], gene.day, gene.time, constraints)
        ) {
          child[idx] = { ...gene };
        }
      }
    }
    return child;
  }

  let population = Array.from({ length: popSize }, (_, i) => {
    const pos =
      i === 0 ? initPos.map((p) => ({ ...p })) : mutate(initPos, 1 + (i % 4));
    return {
      pos,
      score: evaluatePenalizedPositions(units, pos, weights, constraints),
    };
  });

  population.sort((a, b) => a.score.penalizedLoss - b.score.penalizedLoss);
  const history: ConvergencePoint[] = [
    {
      step: 0,
      currentLoss: population[0].score.pureLoss,
      bestLoss: population[0].score.pureLoss,
      temperature: 0,
    },
  ];

  for (let gen = 1; gen <= generations; gen += 1) {
    const nextPop = population.slice(0, 3); // Elitism: keep top 3

    while (nextPop.length < popSize) {
      const t1 = population[Math.floor(rng() * Math.min(8, population.length))];
      const t2 = population[Math.floor(rng() * population.length)];
      let childPos = crossover(t1.pos, t2.pos);
      if (rng() < 0.75) {
        childPos = mutate(childPos, 1);
      }
      nextPop.push({
        pos: childPos,
        score: evaluatePenalizedPositions(units, childPos, weights, constraints),
      });
    }

    nextPop.sort((a, b) => a.score.penalizedLoss - b.score.penalizedLoss);
    population = nextPop;

    history.push({
      step: gen,
      currentLoss: population[Math.min(2, population.length - 1)].score.pureLoss,
      bestLoss: population[0].score.pureLoss,
      temperature: 0,
    });
  }

  return finalizeOptimizationResult(
    allLessons,
    units,
    population[0].pos,
    weights,
    constraints,
    generations * popSize,
    accepted,
    rejected,
    history
  );
}
