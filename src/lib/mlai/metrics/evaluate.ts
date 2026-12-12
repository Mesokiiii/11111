// # Оценка качества расписания недели
// # Назначение: Вычисляет комплексные метрики расписания на неделю: окна, переходы между корпусами, когнитивную усталость, циркадный штраф, DAG-порядок, равномерность нагрузки и комфорт преподавателей.
// # Методы и экспорты: evaluateWeekLessons

import type { ScheduleLesson } from '@/lib/tstu/types';
import {
  computeTardinessProbability,
  extractBuildingCode,
  getBuildingDistance,
  getSlotIndex,
  paritiesOverlap,
} from './campus';
import {
  estimateCognitiveComplexity,
  getPedagogicalRank,
} from './cognitive';
import {
  BREAK_DURATION_AFTER_SLOT,
  CIRCADIAN_ALERTNESS,
  DEFAULT_WEIGHTS,
  EMPTY_CONSTRAINTS,
  WEEKDAYS,
} from './constants';
import type {
  BuildingTransition,
  DayBreakdown,
  DiagnosticIssue,
  ObjectiveWeights,
  OptimizationConstraints,
  ScheduleMetrics,
} from './types';

interface SubjectOccurrence {
  dayIdx: number;
  slotIdx: number;
  rank: number;
  day: string;
  type: string;
}

interface TeacherErgonomicsResult {
  transitIssues: number;
  comfortPenalty: number;
  issues: DiagnosticIssue[];
}

interface DayEvaluationResult {
  breakdown: DayBreakdown;
  transitions: BuildingTransition[];
  issues: DiagnosticIssue[];
  tightTransitions: number;
  maxLateProbability: number;
  transitRiskSum: number;
  teacherTransitIssues: number;
  teacherComfortRaw: number;
  overloaded: boolean;
  overloadPenalty: number;
  circadianPenalty: number;
  retentionSum: number;
  retentionCount: number;
}

interface BalanceMetrics {
  totalUnique: number;
  dailyVariance: number;
  entropy: number;
  klDivergence: number;
  giniIndex: number;
}

/** Counts Pedagogical DAG inversions where Lab/Practice precedes the earliest Lecture. */
function countDagInversions(
  subjectOccurrences: Map<string, SubjectOccurrence[]>
): { dagInversions: number; issues: DiagnosticIssue[] } {
  let dagInversions = 0;
  const issues: DiagnosticIssue[] = [];

  for (const [subj, occs] of subjectOccurrences.entries()) {
    const lectures = occs.filter((o) => o.rank === 0);
    if (lectures.length === 0) continue;

    const earliestLecturePos = Math.min(
      ...lectures.map((l) => l.dayIdx * 10 + l.slotIdx)
    );
    const earliestLectureDay = lectures.find(
      (l) => l.dayIdx * 10 + l.slotIdx === earliestLecturePos
    )?.day;

    for (const o of occs) {
      if (o.rank > 0 && o.dayIdx * 10 + o.slotIdx < earliestLecturePos) {
        dagInversions += 1;
        issues.push({
          severity: 'medium',
          category: 'dag',
          day: o.day,
          summary: `Нарушен порядок DAG: ${o.type} раньше лекции`,
          detail: `${subj.charAt(0).toUpperCase() + subj.slice(1)} (лекция только в ${earliestLectureDay})`,
        });
      }
    }
  }

  return { dagInversions, issues };
}

/** Evaluates teacher idle windows across each active teaching day. */
function evaluateTeacherIdleGaps(
  teacherDaySlots: Map<string, Set<number>>
): { comfortPenalty: number; issues: DiagnosticIssue[] } {
  let comfortPenalty = 0;
  const issues: DiagnosticIssue[] = [];

  for (const [tdKey, slotsSet] of teacherDaySlots.entries()) {
    if (slotsSet.size < 2) continue;

    const sorted = Array.from(slotsSet).sort((a, b) => a - b);
    let tGaps = 0;
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i] - sorted[i - 1] > 1) {
        tGaps += sorted[i] - sorted[i - 1] - 1;
      }
    }

    if (tGaps > 0) {
      comfortPenalty += tGaps * 0.45;
      if (tGaps >= 2) {
        const [teacherName, day] = tdKey.split('|');
        issues.push({
          severity: 'medium',
          category: 'teacher',
          day,
          summary: `Окно у преподавателя: ${teacherName.split(' ')[0]} (${tGaps} пары)`,
          detail: 'Длительный простой между занятиями в течение дня',
        });
      }
    }
  }

  return { comfortPenalty, issues };
}

/** Computes information-theoretic daily load balance: variance, Shannon entropy, KL divergence, and Gini index. */
function computeBalanceMetrics(activeCounts: number[]): BalanceMetrics {
  const activeDayCount = Math.max(1, activeCounts.length);
  const totalUnique = activeCounts.reduce((acc, c) => acc + c, 0);
  const mean = totalUnique / activeDayCount;
  const dailyVariance =
    activeCounts.reduce((acc, c) => acc + (c - mean) * (c - mean), 0) /
    activeDayCount;

  let entropy = 0;
  let klDivergence = 0;
  let giniIndex = 0;

  if (totalUnique > 0 && activeDayCount > 1) {
    const uniformP = 1 / activeDayCount;
    for (const c of activeCounts) {
      if (c > 0) {
        const p = c / totalUnique;
        entropy -= p * Math.log(p);
        klDivergence += p * Math.log(p / uniformP);
      }
    }
    entropy /= Math.log(activeDayCount);

    let absDiffSum = 0;
    for (let i = 0; i < activeCounts.length; i += 1) {
      for (let j = 0; j < activeCounts.length; j += 1) {
        absDiffSum += Math.abs(activeCounts[i] - activeCounts[j]);
      }
    }
    giniIndex = absDiffSum / (2 * activeDayCount * totalUnique);
  }

  return { totalUnique, dailyVariance, entropy, klDivergence, giniIndex };
}

/** Evaluates teacher workday alignment and cross-building external slot transitions. */
function evaluateTeacherSlotErgonomics(
  curr: ScheduleLesson,
  day: string,
  currSlot: number,
  currBld: string,
  constraints: OptimizationConstraints,
  evaluatedParity: 'blue' | 'red',
  teacherDaySlots: Map<string, Set<number>>
): TeacherErgonomicsResult {
  const issues: DiagnosticIssue[] = [];
  let transitIssues = 0;
  let comfortPenalty = 0;

  if (!curr.teacher || curr.teacher === '—') {
    return { transitIssues, comfortPenalty, issues };
  }

  const tdKey = `${curr.teacher}|${day}`;
  let slotsSet = teacherDaySlots.get(tdKey);
  if (!slotsSet) {
    slotsSet = new Set<number>();
    teacherDaySlots.set(tdKey, slotsSet);
  }
  slotsSet.add(currSlot);

  const knownActiveDays = constraints.teacherActiveDays?.[curr.teacher];
  if (knownActiveDays && !knownActiveDays.includes(day)) {
    const weight = day === 'Суббота' ? 1.8 : 1.1;
    comfortPenalty += weight;
    issues.push({
      severity: day === 'Суббота' ? 'high' : 'medium',
      category: 'teacher',
      day,
      summary: `Нерабочий день преподавателя: ${curr.teacher.split(' ')[0]}`,
      detail:
        day === 'Суббота'
          ? 'Преподаватель не ведёт пары по субботам в других группах'
          : 'Выход на кафедру в свободный / методический день',
    });
  }

  if (constraints.teacherExternalSlots) {
    const extSlots = constraints.teacherExternalSlots[curr.teacher] ?? [];
    for (const ext of extSlots) {
      if (ext.day !== day) continue;
      if (!paritiesOverlap(ext.parity, evaluatedParity)) continue;
      const extSlot = getSlotIndex(ext.time);
      slotsSet.add(extSlot);

      if (Math.abs(extSlot - currSlot) === 1) {
        const dist = getBuildingDistance(ext.building, currBld);
        const minSlot = Math.min(extSlot, currSlot);
        const extBreak = BREAK_DURATION_AFTER_SLOT[minSlot] ?? 10;
        const tLate = computeTardinessProbability(dist, extBreak);
        if (dist >= 12 || tLate >= 0.5) {
          transitIssues += 1;
          comfortPenalty += dist / 14 + tLate;
          issues.push({
            severity: 'high',
            category: 'teacher',
            day,
            summary: `Перебежка преподавателя: ${curr.teacher.split(' ')[0]} (${ext.building} → ${currBld})`,
            detail: `${ext.time} ↔ ${curr.time} · риск опоздания ${Math.round(tLate * 100)}%`,
          });
        }
      }
    }
  }

  return { transitIssues, comfortPenalty, issues };
}

/** Deduplicates a day's lessons by bell slot and computes logistics, fatigue, and ergonomics. */
function evaluateDayLessons(
  day: string,
  dIdx: number,
  dayLessons: ScheduleLesson[],
  isBlocked: boolean,
  constraints: OptimizationConstraints,
  evaluatedParity: 'blue' | 'red',
  subjectOccurrences: Map<string, SubjectOccurrence[]>,
  teacherDaySlots: Map<string, Set<number>>
): DayEvaluationResult {
  const items = [...dayLessons].sort(
    (a, b) => getSlotIndex(a.time) - getSlotIndex(b.time)
  );

  const uniqueSlots: ScheduleLesson[] = [];
  const seenSlots = new Set<number>();
  for (const item of items) {
    const idx = getSlotIndex(item.time);
    if (!seenSlots.has(idx)) {
      seenSlots.add(idx);
      uniqueSlots.push(item);
    }
  }

  const count = uniqueSlots.length;
  let dayGaps = 0;
  let dayTransit = 0;
  let tightTransitions = 0;
  let maxLateProbability = 0;
  let transitRiskSum = 0;
  let teacherTransitIssues = 0;
  let teacherComfortRaw = 0;
  let cumulativeFatigue = 0;
  let dayCognitiveSum = 0;
  let overloadPenalty = 0;
  let circadianPenalty = 0;
  let retentionSum = 0;
  let retentionCount = 0;

  const buildingsSet = new Set<string>();
  const transitions: BuildingTransition[] = [];
  const issues: DiagnosticIssue[] = [];

  for (let i = 0; i < uniqueSlots.length; i += 1) {
    const curr = uniqueSlots[i];
    const currSlot = getSlotIndex(curr.time);
    const currBld = extractBuildingCode(curr.room);
    if (currBld !== 'Проч') buildingsSet.add(currBld);

    const gamma = estimateCognitiveComplexity(curr.subject, curr.lessonType);
    const alertness = CIRCADIAN_ALERTNESS[currSlot] ?? 0.65;

    const subjKey = curr.subject.trim().toLowerCase();
    const occ = subjectOccurrences.get(subjKey) ?? [];
    occ.push({
      dayIdx: dIdx,
      slotIdx: currSlot,
      rank: getPedagogicalRank(curr.lessonType),
      day,
      type: curr.lessonType,
    });
    subjectOccurrences.set(subjKey, occ);

    if (i > 0) {
      const prev = uniqueSlots[i - 1];
      const prevSlot = getSlotIndex(prev.time);
      const prevBld = extractBuildingCode(prev.room);
      const slotDiff = currSlot - prevSlot;

      const breakMin =
        slotDiff === 1
          ? (BREAK_DURATION_AFTER_SLOT[prevSlot] ?? 10)
          : 105 * (slotDiff - 1) + 10;
      const recovery = slotDiff > 1 ? 0.52 : breakMin >= 20 ? 0.7 : 0.82;
      cumulativeFatigue = cumulativeFatigue * recovery + gamma;

      if (slotDiff > 1) {
        const g = slotDiff - 1;
        dayGaps += g;
        issues.push({
          severity: g >= 2 ? 'high' : 'medium',
          category: 'gap',
          day,
          summary: `Окно (${g} ${g === 1 ? 'пара' : 'пары'}) между ${prev.time} и ${curr.time}`,
          detail: `${prev.subject} → ${curr.subject}`,
        });
      }

      const dist = getBuildingDistance(prevBld, currBld);
      if (dist > 0) {
        const tight = slotDiff === 1;
        const lateProb = computeTardinessProbability(dist, breakMin);
        dayTransit += dist;
        transitRiskSum += dist / 18 + lateProb * 1.6;
        if (lateProb > maxLateProbability) maxLateProbability = lateProb;
        if (tight) tightTransitions += 1;

        transitions.push({
          day,
          fromTime: prev.time,
          toTime: curr.time,
          fromBuilding: prevBld,
          toBuilding: currBld,
          minutes: dist,
          breakMinutes: breakMin,
          lateProbability: Math.round(lateProb * 100) / 100,
          tight,
        });

        issues.push({
          severity: lateProb >= 0.5 ? 'high' : 'medium',
          category: 'transit',
          day,
          summary: `Переход ${prevBld} → ${currBld} (~${dist} мин · риск опоздания ${Math.round(lateProb * 100)}%)`,
          detail: `${prev.time} → ${curr.time} (перемена ${breakMin} мин)`,
        });
      }
    } else {
      cumulativeFatigue = gamma;
    }

    dayCognitiveSum += gamma;
    circadianPenalty += gamma * (1 - alertness);
    if (cumulativeFatigue > 2.6) {
      overloadPenalty +=
        (cumulativeFatigue - 2.6) * (cumulativeFatigue - 2.6) * 0.45;
    }

    const fatigueDrag = Math.max(0, cumulativeFatigue - 1.5) * 0.085;
    const slotRetention = Math.max(0.35, Math.min(1, alertness - fatigueDrag));
    retentionSum += slotRetention;
    retentionCount += 1;

    const teacherEval = evaluateTeacherSlotErgonomics(
      curr,
      day,
      currSlot,
      currBld,
      constraints,
      evaluatedParity,
      teacherDaySlots
    );
    teacherTransitIssues += teacherEval.transitIssues;
    teacherComfortRaw += teacherEval.comfortPenalty;
    issues.push(...teacherEval.issues);
  }

  const overloaded = count > 3;
  if (overloaded) {
    overloadPenalty += (count - 3) * (count - 3) * 0.8;
    issues.push({
      severity: count >= 5 ? 'high' : 'medium',
      category: 'overload',
      day,
      summary: `Когнитивная перегрузка: ${count} пары (индекс ${dayCognitiveSum.toFixed(1)})`,
      detail: 'Высокое накопление усталости к концу дня',
    });
  }

  return {
    breakdown: {
      day,
      count,
      gaps: dayGaps,
      transitMinutes: dayTransit,
      cognitiveLoad: Math.round(dayCognitiveSum * 10) / 10,
      buildings: Array.from(buildingsSet),
      blocked: isBlocked,
    },
    transitions,
    issues,
    tightTransitions,
    maxLateProbability,
    transitRiskSum,
    teacherTransitIssues,
    teacherComfortRaw,
    overloaded,
    overloadPenalty,
    circadianPenalty,
    retentionSum,
    retentionCount,
  };
}

/**
 * Evaluates a concrete week's schedule using:
 * - Logistic campus tardiness model P_late(D, break)
 * - Cumulative exponential cognitive fatigue F_{d,i} & circadian alertness A(k)
 * - Pedagogical DAG order verification (Lecture < Practice < Lab)
 * - KL-Divergence D_KL(P || U) & Gini inequality index G(S)
 * - Teacher ergonomics & working-day psychology
 */
export function evaluateWeekLessons(
  weekLessons: ScheduleLesson[],
  weights: ObjectiveWeights = DEFAULT_WEIGHTS,
  constraints: OptimizationConstraints = EMPTY_CONSTRAINTS,
  evaluatedParity: 'blue' | 'red' = 'blue'
): ScheduleMetrics {
  const blockedSet = new Set(constraints.blockedDays);
  const byDay = new Map<string, ScheduleLesson[]>();
  for (const day of WEEKDAYS) {
    byDay.set(day, []);
  }
  for (const lesson of weekLessons) {
    const bucket = byDay.get(lesson.day);
    if (bucket) {
      bucket.push(lesson);
    }
  }

  let gapCount = 0;
  let transitMinutes = 0;
  let tightTransitions = 0;
  let maxLateProbability = 0;
  let transitRiskSum = 0;
  let teacherTransitIssues = 0;
  let teacherComfortRaw = 0;
  let overloadedDays = 0;
  let overloadPenalty = 0;
  let circadianPenalty = 0;
  let retentionSum = 0;
  let retentionCount = 0;

  const transitions: BuildingTransition[] = [];
  const issues: DiagnosticIssue[] = [];
  const dayBreakdown: DayBreakdown[] = [];
  const activeCounts: number[] = [];
  const teacherDaySlots = new Map<string, Set<number>>();
  const subjectOccurrences = new Map<string, SubjectOccurrence[]>();

  for (let dIdx = 0; dIdx < WEEKDAYS.length; dIdx += 1) {
    const day = WEEKDAYS[dIdx];
    const isBlocked = blockedSet.has(day);
    const result = evaluateDayLessons(
      day,
      dIdx,
      byDay.get(day) ?? [],
      isBlocked,
      constraints,
      evaluatedParity,
      subjectOccurrences,
      teacherDaySlots
    );

    if (!isBlocked) {
      activeCounts.push(result.breakdown.count);
    }

    gapCount += result.breakdown.gaps;
    transitMinutes += result.breakdown.transitMinutes;
    tightTransitions += result.tightTransitions;
    if (result.maxLateProbability > maxLateProbability) {
      maxLateProbability = result.maxLateProbability;
    }
    transitRiskSum += result.transitRiskSum;
    teacherTransitIssues += result.teacherTransitIssues;
    teacherComfortRaw += result.teacherComfortRaw;
    if (result.overloaded) overloadedDays += 1;
    overloadPenalty += result.overloadPenalty;
    circadianPenalty += result.circadianPenalty;
    retentionSum += result.retentionSum;
    retentionCount += result.retentionCount;

    dayBreakdown.push(result.breakdown);
    transitions.push(...result.transitions);
    issues.push(...result.issues);
  }

  const dagResult = countDagInversions(subjectOccurrences);
  const dagInversions = dagResult.dagInversions;
  issues.push(...dagResult.issues);

  const idleGapsResult = evaluateTeacherIdleGaps(teacherDaySlots);
  teacherComfortRaw += idleGapsResult.comfortPenalty;
  issues.push(...idleGapsResult.issues);

  const { totalUnique, dailyVariance, entropy, klDivergence, giniIndex } =
    computeBalanceMetrics(activeCounts);

  const compGaps = weights.gaps * gapCount;
  const compTransits = weights.transits * transitRiskSum;
  // Scale-invariant KL divergence + variance hybrid
  const compImbalance =
    weights.imbalance * (klDivergence * 4.2 + dailyVariance * 0.55);
  const compOverload =
    weights.overload * (overloadPenalty + dagInversions * 0.55);
  const compCircadian = weights.circadian * circadianPenalty;
  const compTeacherComfort = weights.teacherComfort * teacherComfortRaw;

  const studentLoss =
    compGaps + compTransits + compImbalance + compOverload + compCircadian;
  const teacherLoss = compTeacherComfort;
  const totalLoss = studentLoss + teacherLoss;

  const mapScore = (loss: number) =>
    totalUnique === 0
      ? 100
      : Math.round(100 * Math.exp(-0.085 * loss) * 10) / 10;

  const predictedRetention =
    retentionCount === 0
      ? 100
      : Math.round((retentionSum / retentionCount) * 1000) / 10;

  return {
    efficiencyScore: mapScore(totalLoss),
    studentScore: mapScore(studentLoss),
    teacherScore:
      teacherLoss === 0
        ? 100
        : Math.round(100 * Math.exp(-0.14 * teacherLoss) * 10) / 10,
    totalLoss: Math.round(totalLoss * 100) / 100,
    studentLoss: Math.round(studentLoss * 100) / 100,
    teacherLoss: Math.round(teacherLoss * 100) / 100,
    totalLessons:
      weekLessons.length > 0
        ? dayBreakdown.reduce((a, d) => a + d.count, 0)
        : 0,
    gapCount,
    transitMinutes,
    tightTransitions,
    maxLateProbability: Math.round(maxLateProbability * 100) / 100,
    dagInversions,
    predictedRetention,
    teacherTransitIssues,
    overloadedDays,
    shannonEntropy: Math.round(entropy * 1000) / 1000,
    klDivergence: Math.round(klDivergence * 1000) / 1000,
    giniIndex: Math.round(giniIndex * 1000) / 1000,
    dailyVariance: Math.round(dailyVariance * 100) / 100,
    overloadPenalty: Math.round(overloadPenalty * 100) / 100,
    circadianPenalty: Math.round(circadianPenalty * 100) / 100,
    dayBreakdown,
    transitions,
    issues,
    components: {
      gaps: Math.round(compGaps * 100) / 100,
      transits: Math.round(compTransits * 100) / 100,
      imbalance: Math.round(compImbalance * 100) / 100,
      overload: Math.round(compOverload * 100) / 100,
      circadian: Math.round(compCircadian * 100) / 100,
      teacherComfort: Math.round(compTeacherComfort * 100) / 100,
    },
  };
}
