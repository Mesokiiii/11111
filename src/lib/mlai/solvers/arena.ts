// # Арена алгоритмов и фронт Парето
// # Назначение: Сравнительный бенчмарк SA, Tabu Search и генетического алгоритма на одной задаче с замером времени и построение 2D-фронта Парето «комфорт студентов — эргономика преподавателей» через скаляризацию mu.
// # Методы и экспорты: runAlgorithmArena, computeParetoFrontier.

import {
  EMPTY_CONSTRAINTS,
  type ObjectiveWeights,
  type OptimizationConstraints,
} from '@/lib/mlai/metrics';
import type { ScheduleLesson } from '@/lib/tstu/types';
import { runGeneticAlgorithm } from './geneticAlgorithm';
import { runSimulatedAnnealing } from './simulatedAnnealing';
import { runTabuSearch } from './tabuSearch';
import type { AlgorithmBenchmarkEntry, ParetoPoint } from './types';

/** Runs SA, Tabu Search, and Genetic Algorithm on the exact same problem for live benchmarking. */
export function runAlgorithmArena(
  allLessons: ScheduleLesson[],
  weights: ObjectiveWeights,
  constraints: OptimizationConstraints = EMPTY_CONSTRAINTS
): AlgorithmBenchmarkEntry[] {
  const t0 = performance.now();
  const sa = runSimulatedAnnealing(allLessons, weights, constraints, 1400);
  const saMs = Math.max(1, Math.round(performance.now() - t0));

  const t1 = performance.now();
  const tabu = runTabuSearch(allLessons, weights, constraints, 90);
  const tabuMs = Math.max(1, Math.round(performance.now() - t1));

  const t2 = performance.now();
  const ga = runGeneticAlgorithm(allLessons, weights, constraints, 38, 20);
  const gaMs = Math.max(1, Math.round(performance.now() - t2));

  return [
    { id: 'sa', name: 'Simulated Annealing + 2-opt', runtimeMs: saMs, result: sa },
    { id: 'tabu', name: 'Tabu Search (tenure=12)', runtimeMs: tabuMs, result: tabu },
    { id: 'ga', name: 'Genetic Algorithm (Elitism)', runtimeMs: gaMs, result: ga },
  ];
}

/**
 * Generates a 2D Pareto Frontier balancing Student Comfort E_stud(S)
 * against Teacher Ergonomics E_teach(S) by sweeping scalarization trade-off mu.
 */
export function computeParetoFrontier(
  allLessons: ScheduleLesson[],
  baseWeights: ObjectiveWeights,
  constraints: OptimizationConstraints = EMPTY_CONSTRAINTS
): ParetoPoint[] {
  const mus = [0.15, 0.35, 0.5, 0.7, 0.9];
  const rawPoints: ParetoPoint[] = [];

  for (const mu of mus) {
    const studScale = mu * 2;
    const teachScale = (1 - mu) * 2.4;
    const scaled: ObjectiveWeights = {
      gaps: baseWeights.gaps * studScale,
      transits: baseWeights.transits * studScale,
      imbalance: baseWeights.imbalance * studScale,
      overload: baseWeights.overload * studScale,
      circadian: baseWeights.circadian * studScale,
      stability: baseWeights.stability * 0.7,
      teacherComfort: Math.max(0.2, baseWeights.teacherComfort * teachScale),
    };

    const result = runSimulatedAnnealing(allLessons, scaled, constraints, 900);
    const studentScore =
      Math.round(
        ((result.afterBlue.studentScore + result.afterRed.studentScore) / 2) *
          10
      ) / 10;
    const teacherScore =
      Math.round(
        ((result.afterBlue.teacherScore + result.afterRed.teacherScore) / 2) *
          10
      ) / 10;

    rawPoints.push({
      mu,
      studentScore,
      teacherScore,
      jointEfficiency: result.afterJointEfficiency,
      movesCount: result.changes.length,
      result,
    });
  }

  // Deduplicate identical (studentScore, teacherScore) points and keep non-dominated front
  const unique = rawPoints.filter(
    (p, idx, arr) =>
      arr.findIndex(
        (x) =>
          Math.abs(x.studentScore - p.studentScore) < 0.2 &&
          Math.abs(x.teacherScore - p.teacherScore) < 0.2
      ) === idx
  );

  const pareto = unique.filter(
    (p) =>
      !unique.some(
        (q) =>
          q !== p &&
          q.studentScore >= p.studentScore &&
          q.teacherScore >= p.teacherScore &&
          (q.studentScore > p.studentScore || q.teacherScore > p.teacherScore)
      )
  );

  pareto.sort((a, b) => a.studentScore - b.studentScore);
  return pareto;
}
