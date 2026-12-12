// # Фасад основного оптимизатора расписания
// # Назначение: Реэкспорт основного решателя имитации отжига и связанных типов результата оптимизации для потребительских модулей.
// # Методы и экспорты: runSimulatedAnnealing; типы ConvergencePoint, OptimizationResult, ProposedMove.

export type {
  ConvergencePoint,
  OptimizationResult,
  ProposedMove,
} from './solvers/types';
export { runSimulatedAnnealing } from './solvers/simulatedAnnealing';
