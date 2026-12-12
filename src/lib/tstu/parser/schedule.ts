// # Парсер таблицы расписания группы ТвГТУ
// # Назначение: разбирает HTML-таблицу расписания конкретной группы с учётом rowspan дней и времени, разделяя регулярные занятия (с чётностью и подгруппами) и сессионные экзамены/зачёты.
// # Методы и экспорты: parseGroupScheduleHtml

import type {
  GroupSchedulePayload,
  LessonParity,
  ScheduleExam,
  ScheduleLesson,
} from '../types';
import { extractRowspan, parseWeekInfo, stripHtmlTags } from './html';

function parseLessonParity(tdAttributes: string): LessonParity {
  const classMatch = tdAttributes.match(/class=["']([^"']*)["']/i);
  const classes = classMatch ? classMatch[1].toLowerCase() : '';
  if (classes.includes('table-primary')) return 'blue';
  if (classes.includes('table-danger')) return 'red';
  return 'every';
}

function parseLessonCell(
  cellHtml: string
): Pick<
  ScheduleLesson,
  'subject' | 'lessonType' | 'subgroup' | 'room' | 'teacher'
> {
  const smallMatch = cellHtml.match(/<small[^>]*>([\s\S]*?)<\/small>/i);
  const headerHtml = smallMatch
    ? cellHtml.slice(0, smallMatch.index)
    : cellHtml;

  let headerText = stripHtmlTags(headerHtml);
  let subgroup: string | undefined;

  const subgroupMatch = headerText.match(/\s*\((подгруппа[^()]*)\)\s*$/i);
  if (subgroupMatch) {
    subgroup = subgroupMatch[1].trim();
    headerText = headerText.slice(0, subgroupMatch.index).trim();
  }

  const typeMatch = headerText.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  const subject = typeMatch ? typeMatch[1].trim() : headerText;
  const lessonType = typeMatch ? typeMatch[2].trim() : 'Занятие';

  let room = '—';
  let teacher = '—';

  if (smallMatch) {
    const lines = smallMatch[1]
      .split(/<br\s*\/?>/i)
      .map((line) => stripHtmlTags(line))
      .filter(Boolean);

    if (lines[0]) room = lines[0];
    if (lines[1]) teacher = lines[1];
  }

  return { subject, lessonType, subgroup, room, teacher };
}

function isSessionRow(dayOrDate: string, lessonType: string): boolean {
  return (
    /^\d{2}\.\d{2}\.\d{4}$/.test(dayOrDate) ||
    /^(экзамен|зач[её]т|консультация|пересдача)/i.test(lessonType)
  );
}

/** Parses the timetable HTML table for a specific group, preserving rowspan day/time cells. */
export function parseGroupScheduleHtml(
  html: string,
  groupId: string
): GroupSchedulePayload {
  const { weekLabel, weekParity } = parseWeekInfo(html);
  const tableMatch = html.match(
    /<table[^>]*class=["'][^"']*table[^"']*["'][^>]*>([\s\S]*?)<\/table>/i
  );

  if (!tableMatch) {
    return {
      groupId,
      weekLabel,
      weekParity,
      fetchedAt: new Date().toISOString(),
      exams: [],
      lessons: [],
    };
  }

  const exams: ScheduleExam[] = [];
  const lessons: ScheduleLesson[] = [];
  const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const cellRegex = /<td([^>]*)>([\s\S]*?)<\/td>/gi;

  let activeDay = '';
  let dayRemaining = 0;
  let activeTime = '';
  let timeRemaining = 0;

  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(tableMatch[1])) !== null) {
    const rowHtml = rowMatch[1];
    const cells: Array<{ attrs: string; body: string }> = [];

    cellRegex.lastIndex = 0;
    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowHtml)) !== null) {
      cells.push({ attrs: cellMatch[1], body: cellMatch[2] });
    }

    if (cells.length === 0) continue;

    let cursor = 0;

    if (dayRemaining === 0 && cursor < cells.length) {
      activeDay = stripHtmlTags(cells[cursor].body);
      dayRemaining = extractRowspan(cells[cursor].attrs);
      cursor += 1;
    }

    if (timeRemaining === 0 && cursor < cells.length) {
      activeTime = stripHtmlTags(cells[cursor].body);
      timeRemaining = extractRowspan(cells[cursor].attrs);
      cursor += 1;
    }

    if (cursor < cells.length) {
      const lessonCell = cells[cursor];
      const parsedLesson = parseLessonCell(lessonCell.body);

      if (isSessionRow(activeDay, parsedLesson.lessonType)) {
        exams.push({
          date: activeDay,
          time: activeTime,
          subject: parsedLesson.subject,
          examType: parsedLesson.lessonType,
          room: parsedLesson.room,
          teacher: parsedLesson.teacher,
        });
      } else {
        lessons.push({
          day: activeDay,
          time: activeTime,
          ...parsedLesson,
          parity: parseLessonParity(lessonCell.attrs),
        });
      }
    }

    dayRemaining = Math.max(0, dayRemaining - 1);
    timeRemaining = Math.max(0, timeRemaining - 1);
  }

  return {
    groupId,
    weekLabel,
    weekParity,
    fetchedAt: new Date().toISOString(),
    exams,
    lessons,
  };
}
