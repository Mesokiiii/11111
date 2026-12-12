// # Вспомогательные утилиты для преподавателей ТвГТУ
// # Назначение: Форматирование сокращенного ФИО, нормализация поискового запроса и хронологическая сортировка занятий и экзаменов преподавателя.
// # Методы и экспорты: formatTeacherShortName, normalizeTeacherQuery, sortTeacherLessons, sortTeacherExams

import type { TeacherExam, TeacherLesson } from '../types';

const DAY_ORDER: Record<string, number> = {
  понедельник: 1,
  вторник: 2,
  среда: 3,
  четверг: 4,
  пятница: 5,
  суббота: 6,
  воскресенье: 7,
};

/** Converts "Пиджакова Любовь Михайловна" to "Пиджакова Л.М.". */
export function formatTeacherShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 3) {
    return `${parts[0]} ${parts[1][0]}.${parts[2][0]}.`;
  }
  if (parts.length === 2) {
    return `${parts[0]} ${parts[1][0]}.`;
  }
  return fullName.trim();
}

export function normalizeTeacherQuery(value: string): string {
  return value.toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
}

export function sortTeacherLessons(lessons: TeacherLesson[]): TeacherLesson[] {
  return [...lessons].sort((a, b) => {
    const dayDiff =
      (DAY_ORDER[a.day.toLowerCase()] ?? 99) -
      (DAY_ORDER[b.day.toLowerCase()] ?? 99);
    if (dayDiff !== 0) return dayDiff;
    return a.time.localeCompare(b.time);
  });
}

function parseRuDateKey(date: string): string {
  const match = date.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : date;
}

export function sortTeacherExams(exams: TeacherExam[]): TeacherExam[] {
  return [...exams].sort((a, b) => {
    const dateDiff = parseRuDateKey(a.date).localeCompare(parseRuDateKey(b.date));
    if (dateDiff !== 0) return dateDiff;
    return a.time.localeCompare(b.time);
  });
}
