// # Когнитивная сложность и анализ сессии
// # Назначение: Оценивает когнитивную сложность предметов, педагогический ранг занятий (лекция/практика/лабораторная) и готовность к экзаменационной сессии по кривой Эббингауза.
// # Методы и экспорты: estimateCognitiveComplexity, getPedagogicalRank, evaluateExamSession

import type { ScheduleExam } from '@/lib/tstu/types';
import type { ExamReadinessAnalysis } from './types';

/**
 * Estimates cognitive complexity gamma(s) in [0.55, 1.35] based on subject semantics
 * and pedagogical format (Math/AI/Physics > General Engineering > Humanities > PE).
 */
export function estimateCognitiveComplexity(
  subject: string,
  lessonType: string
): number {
  const s = subject.toLowerCase();
  const t = lessonType.toLowerCase();

  let base = 1.0;
  if (/(физическ|физкульт|спорт|элективн.*физ)/i.test(s)) {
    base = 0.55;
  } else if (
    /(иностранн|истор|философ|право|психолог|русск|культурол|бжд|безопасност)/i.test(
      s
    )
  ) {
    base = 0.82;
  } else if (
    /(математ|уравнен|физик|алгоритм|программир|интеллект|нейрон|машинн|моделирован|архитектур|теория|анализ|схемотех|криптограф|статистик|оптимиз|базы данных)/i.test(
      s
    )
  ) {
    base = 1.28;
  }

  if (t.includes('лаборатор')) base += 0.08;
  if (t.includes('практич')) base += 0.03;

  return Math.min(1.38, Math.round(base * 100) / 100);
}

/** Pedagogical precedence rank: Lecture (0) < Practice (1) < Lab (2). */
export function getPedagogicalRank(lessonType: string): number {
  const t = lessonType.toLowerCase();
  if (t.includes('лекц')) return 0;
  if (t.includes('практич') || t.includes('семинар')) return 1;
  if (t.includes('лаборатор')) return 2;
  return 1;
}

function parseRuDateMs(dateStr: string): number | null {
  const m = dateStr.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (!m) return null;
  const d = new Date(
    Number.parseInt(m[3], 10),
    Number.parseInt(m[2], 10) - 1,
    Number.parseInt(m[1], 10)
  );
  return d.getTime();
}

/** Computes Ebbinghaus preparation intervals & exam stress index for a group's session. */
export function evaluateExamSession(exams: ScheduleExam[]): ExamReadinessAnalysis {
  const dated = exams
    .map((e) => ({ exam: e, ms: parseRuDateMs(e.date) }))
    .filter((x): x is { exam: ScheduleExam; ms: number } => x.ms !== null)
    .sort((a, b) => a.ms - b.ms);

  if (dated.length === 0) {
    return {
      examCount: 0,
      minGapDays: null,
      avgGapDays: null,
      readinessIndex: 100,
      intervals: [],
    };
  }

  const intervals: ExamReadinessAnalysis['intervals'] = [];
  let minGap = Infinity;
  let sumGap = 0;
  let readinessSum = 1 - Math.exp(-5 / 2.5); // Assume 5 days prep before 1st exam

  for (let i = 1; i < dated.length; i += 1) {
    const gapDays = Math.max(
      0,
      Math.round((dated[i].ms - dated[i - 1].ms) / 86_400_000)
    );
    minGap = Math.min(minGap, gapDays);
    sumGap += gapDays;
    readinessSum += 1 - Math.exp(-gapDays / 2.5);

    intervals.push({
      fromDate: dated[i - 1].exam.date,
      toDate: dated[i].exam.date,
      toSubject: dated[i].exam.subject,
      gapDays,
      risk: gapDays <= 2 ? 'high' : gapDays === 3 ? 'medium' : 'low',
    });
  }

  return {
    examCount: dated.length,
    minGapDays: intervals.length > 0 ? minGap : null,
    avgGapDays:
      intervals.length > 0
        ? Math.round((sumGap / intervals.length) * 10) / 10
        : null,
    readinessIndex: Math.round((readinessSum / dated.length) * 1000) / 10,
    intervals,
  };
}
