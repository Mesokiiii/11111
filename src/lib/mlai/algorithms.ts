// # Фасад сравнительных алгоритмов и анализа Парето
// # Назначение: Реэкспорт альтернативных метаэвристик (Tabu Search, GA), арены бенчмаркинга и расчёта фронта Парето вместе с их типами.
// # Методы и экспорты: runTabuSearch, runGeneticAlgorithm, runAlgorithmArena, computeParetoFrontier; типы AlgorithmBenchmarkEntry, ParetoPoint.

export type { AlgorithmBenchmarkEntry, ParetoPoint } from './solvers/types';
export { runTabuSearch } from './solvers/tabuSearch';
export { runGeneticAlgorithm } from './solvers/geneticAlgorithm';
export { computeParetoFrontier, runAlgorithmArena } from './solvers/arena';
