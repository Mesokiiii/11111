// # Сборщик iCalendar-календаря (.ics)
// # Назначение: формирует полный документ VCALENDAR с таймзоной Europe/Moscow, повторяющимися событиями пар (с учётом синей/красной недели) и экзаменами с напоминаниями.
// # Методы и экспорты: ExportLessonRow, ExportExamRow, ExportScheduleBundle, buildIcsCalendar

import type { LessonParity, WeekParity } from '../types';
import {
  RU_DAY_OFFSET_FROM_MONDAY,
  addMinutes,
  escapeIcsText,
  foldIcsLine,
  formatLocalDateTime,
  formatUtcStamp,
  getMondayOfDate,
  makeUid,
  parseHm,
  parseRuDate,
} from './icsFormat';

export interface ExportLessonRow {
  day: string;
  time: string;
  subject: string;
  lessonType: string;
  subgroup?: string;
  room: string;
  counterpart: string; // teacher name or comma-separated groups
  parity: LessonParity;
}

export interface ExportExamRow {
  date: string;
  time: string;
  subject: string;
  examType: string;
  room: string;
  counterpart: string;
}

export interface ExportScheduleBundle {
  title: string;
  subtitle: string;
  weekParity: WeekParity;
  counterpartHeader: 'Преподаватель' | 'Группы';
  lessons: ExportLessonRow[];
  exams: ExportExamRow[];
}

const LESSON_DURATION_MIN = 95;
const EXAM_DURATION_MIN = 180;

/**
 * Generates an RFC 5545 iCalendar (.ics) string fully compatible with Radicale (CalDAV),
 * Apple Calendar, Google Calendar, and Thunderbird.
 */
export function buildIcsCalendar(
  bundle: ExportScheduleBundle,
  referenceDate: Date = new Date()
): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TSTU Schedule Parser//Next.js 16.4//RU',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(`ТГТУ · ${bundle.title}`)}`,
    'X-WR-TIMEZONE:Europe/Moscow',
    'BEGIN:VTIMEZONE',
    'TZID:Europe/Moscow',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0300',
    'TZOFFSETTO:+0300',
    'TZNAME:MSK',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  const dtstamp = formatUtcStamp(referenceDate);
  const baseMonday = getMondayOfDate(referenceDate);
  // If today is Sunday, baseMonday is tomorrow (which flips week parity!)
  const anchorParity: 'blue' | 'red' =
    referenceDate.getDay() === 0
      ? bundle.weekParity === 'blue'
        ? 'red'
        : 'blue'
      : bundle.weekParity === 'red'
        ? 'red'
        : 'blue';

  bundle.lessons.forEach((lesson, idx) => {
    const dayOffset = RU_DAY_OFFSET_FROM_MONDAY[lesson.day.toLowerCase()];
    if (dayOffset === undefined) return;

    const weekOffsetDays =
      lesson.parity === 'every' || lesson.parity === anchorParity ? 0 : 7;

    const eventDate = new Date(baseMonday);
    eventDate.setDate(baseMonday.getDate() + dayOffset + weekOffsetDays);

    const start = parseHm(lesson.time);
    const end = addMinutes(start.h, start.m, LESSON_DURATION_MIN);

    const parityLabel =
      lesson.parity === 'blue'
        ? 'Синяя неделя'
        : lesson.parity === 'red'
          ? 'Красная неделя'
          : 'Еженедельно';

    const descParts = [
      `Тип: ${lesson.lessonType}`,
      lesson.subgroup ? `Подгруппа: ${lesson.subgroup}` : null,
      `${bundle.counterpartHeader}: ${lesson.counterpart}`,
      `Неделя: ${parityLabel}`,
    ].filter(Boolean);

    const summary = `${lesson.subject} (${lesson.lessonType})`;
    const rrule =
      lesson.parity === 'every'
        ? 'RRULE:FREQ=WEEKLY;INTERVAL=1;COUNT=16'
        : 'RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=8';

    lines.push(
      'BEGIN:VEVENT',
      `UID:${makeUid(`${bundle.title}|L|${idx}|${lesson.day}|${lesson.time}|${lesson.subject}|${lesson.parity}`)}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=Europe/Moscow:${formatLocalDateTime(eventDate, start.h, start.m)}`,
      `DTEND;TZID=Europe/Moscow:${formatLocalDateTime(eventDate, end.h, end.m)}`,
      rrule,
      `SUMMARY:${escapeIcsText(summary)}`,
      ...(lesson.room && lesson.room !== '—'
        ? [`LOCATION:${escapeIcsText(`ТГТУ, ауд. ${lesson.room}`)}`]
        : []),
      `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
      'END:VEVENT'
    );
  });

  bundle.exams.forEach((exam, idx) => {
    const examDate = parseRuDate(exam.date);
    if (!examDate) return;

    const start = parseHm(exam.time);
    const end = addMinutes(start.h, start.m, EXAM_DURATION_MIN);

    const descParts = [
      `Сессия: ${exam.examType}`,
      `${bundle.counterpartHeader}: ${exam.counterpart}`,
    ];

    lines.push(
      'BEGIN:VEVENT',
      `UID:${makeUid(`${bundle.title}|E|${idx}|${exam.date}|${exam.time}|${exam.subject}`)}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=Europe/Moscow:${formatLocalDateTime(examDate, start.h, start.m)}`,
      `DTEND;TZID=Europe/Moscow:${formatLocalDateTime(examDate, end.h, end.m)}`,
      `SUMMARY:${escapeIcsText(`${exam.examType}: ${exam.subject}`)}`,
      ...(exam.room && exam.room !== '—'
        ? [`LOCATION:${escapeIcsText(`ТГТУ, ауд. ${exam.room}`)}`]
        : []),
      `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`Через 3 дня экзамен: ${exam.subject}`)}`,
      'TRIGGER:-P3D',
      'END:VALARM',
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}
