// # Хранилище и индекс расписаний преподавателей ТвГТУ
// # Назначение: Пакетно загружает расписания всех групп ТвГТУ, агрегирует пары и экзамены по преподавателям в in-memory кеш с TTL и обеспечивает поиск расписания преподавателя.
// # Методы и экспорты: CachedTeachersStore, getTeachersStore, fetchTeachersIndex, fetchTeacherSchedule

import { parseGroupScheduleHtml, parseScheduleGroupsHtml } from '../parser';
import type {
  TeacherExam,
  TeacherLesson,
  TeacherSchedulePayload,
  TeachersIndexPayload,
  TeacherSummary,
  WeekParity,
} from '../types';
import {
  formatTeacherShortName,
  normalizeTeacherQuery,
  sortTeacherExams,
  sortTeacherLessons,
} from './helpers';

const TSTU_SCHEDULE_ENDPOINT =
  'https://new.tstu.tver.ru/api/tver_polytech_bot/schedule_groups';

const BATCH_SIZE = 32;
const FETCH_TIMEOUT_MS = 12_000;
const INDEX_TTL_MS = 30 * 60 * 1000; // 30 minutes in-memory cache

interface TeacherRecord {
  name: string;
  shortName: string;
  faculties: Set<string>;
  groups: Set<string>;
  lessonsMap: Map<string, TeacherLesson>;
  examsMap: Map<string, TeacherExam>;
}

export interface CachedTeachersStore {
  weekLabel: string;
  weekParity: WeekParity;
  fetchedAt: string;
  expiresAt: number;
  byName: Map<string, TeacherSchedulePayload>;
  summaries: TeacherSummary[];
}

let cachedStore: CachedTeachersStore | null = null;
let inflightBuild: Promise<CachedTeachersStore> | null = null;

async function fetchHtml(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent': 'TSTU-Schedule-Parser/1.0 (Next.js 16.4)',
    },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.text();
}

async function buildTeachersStore(): Promise<CachedTeachersStore> {
  const indexHtml = await fetchHtml(TSTU_SCHEDULE_ENDPOINT);
  const groupsPayload = parseScheduleGroupsHtml(indexHtml);
  const records = new Map<string, TeacherRecord>();

  function getOrCreateRecord(teacherName: string): TeacherRecord {
    const existing = records.get(teacherName);
    if (existing) return existing;

    const created: TeacherRecord = {
      name: teacherName,
      shortName: formatTeacherShortName(teacherName),
      faculties: new Set<string>(),
      groups: new Set<string>(),
      lessonsMap: new Map<string, TeacherLesson>(),
      examsMap: new Map<string, TeacherExam>(),
    };
    records.set(teacherName, created);
    return created;
  }

  const groups = groupsPayload.groups;

  for (let i = 0; i < groups.length; i += BATCH_SIZE) {
    const batch = groups.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (group) => {
        try {
          const groupHtml = await fetchHtml(group.url);
          const parsed = parseGroupScheduleHtml(groupHtml, group.id);

          for (const lesson of parsed.lessons) {
            if (!lesson.teacher || lesson.teacher === '—') continue;
            const rec = getOrCreateRecord(lesson.teacher);
            rec.faculties.add(group.faculty);
            rec.groups.add(group.name);

            const key = `${lesson.day}|${lesson.time}|${lesson.subject}|${lesson.lessonType}|${lesson.room}|${lesson.parity}`;
            const existing = rec.lessonsMap.get(key);
            if (existing) {
              if (!existing.groups.includes(group.name)) {
                existing.groups.push(group.name);
              }
            } else {
              rec.lessonsMap.set(key, {
                day: lesson.day,
                time: lesson.time,
                subject: lesson.subject,
                lessonType: lesson.lessonType,
                subgroup: lesson.subgroup,
                room: lesson.room,
                groups: [group.name],
                parity: lesson.parity,
              });
            }
          }

          for (const exam of parsed.exams) {
            if (!exam.teacher || exam.teacher === '—') continue;
            const rec = getOrCreateRecord(exam.teacher);
            rec.faculties.add(group.faculty);
            rec.groups.add(group.name);

            const key = `${exam.date}|${exam.time}|${exam.subject}|${exam.examType}|${exam.room}`;
            const existing = rec.examsMap.get(key);
            if (existing) {
              if (!existing.groups.includes(group.name)) {
                existing.groups.push(group.name);
              }
            } else {
              rec.examsMap.set(key, {
                date: exam.date,
                time: exam.time,
                subject: exam.subject,
                examType: exam.examType,
                room: exam.room,
                groups: [group.name],
              });
            }
          }
        } catch {
          // Skip transient single-group failures so the full index stays resilient.
        }
      })
    );
  }

  const fetchedAt = new Date().toISOString();
  const byName = new Map<string, TeacherSchedulePayload>();
  const summaries: TeacherSummary[] = [];

  for (const rec of records.values()) {
    const faculties = Array.from(rec.faculties).sort((a, b) =>
      a.localeCompare(b, 'ru')
    );
    const lessons = sortTeacherLessons(Array.from(rec.lessonsMap.values()));
    const exams = sortTeacherExams(Array.from(rec.examsMap.values()));

    byName.set(rec.name, {
      name: rec.name,
      shortName: rec.shortName,
      faculties,
      weekLabel: groupsPayload.weekLabel,
      weekParity: groupsPayload.weekParity,
      fetchedAt,
      exams,
      lessons,
    });

    summaries.push({
      name: rec.name,
      shortName: rec.shortName,
      faculties,
      groupsCount: rec.groups.size,
      lessonsCount: lessons.length,
      examsCount: exams.length,
    });
  }

  summaries.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  return {
    weekLabel: groupsPayload.weekLabel,
    weekParity: groupsPayload.weekParity,
    fetchedAt,
    expiresAt: Date.now() + INDEX_TTL_MS,
    byName,
    summaries,
  };
}

export async function getTeachersStore(
  forceRefresh = false
): Promise<CachedTeachersStore> {
  if (!forceRefresh && cachedStore && Date.now() < cachedStore.expiresAt) {
    return cachedStore;
  }

  if (!inflightBuild) {
    inflightBuild = buildTeachersStore()
      .then((store) => {
        cachedStore = store;
        return store;
      })
      .finally(() => {
        inflightBuild = null;
      });
  }

  return inflightBuild;
}

/** Returns the indexed list of all TSTU teachers aggregated from group schedules. */
export async function fetchTeachersIndex(
  forceRefresh = false
): Promise<TeachersIndexPayload> {
  const store = await getTeachersStore(forceRefresh);
  return {
    weekLabel: store.weekLabel,
    weekParity: store.weekParity,
    fetchedAt: store.fetchedAt,
    totalTeachers: store.summaries.length,
    teachers: store.summaries,
  };
}

/** Returns a single teacher's timetable, matching full name or initials (e.g. "Пиджакова Л.М."). */
export async function fetchTeacherSchedule(
  queryName: string
): Promise<TeacherSchedulePayload | null> {
  const store = await getTeachersStore();
  const direct = store.byName.get(queryName.trim());
  if (direct) return direct;

  const target = normalizeTeacherQuery(queryName);
  for (const payload of store.byName.values()) {
    if (
      normalizeTeacherQuery(payload.name) === target ||
      normalizeTeacherQuery(payload.shortName) === target ||
      normalizeTeacherQuery(payload.name).includes(target)
    ) {
      return payload;
    }
  }

  return null;
}
