// # Типы данных расписания ТвГТУ
// # Назначение: описывает общие TypeScript-типы и интерфейсы для групп, занятий, экзаменов и расписаний преподавателей ТвГТУ.
// # Методы и экспорты: WeekParity, LessonParity, ScheduleGroup, ScheduleGroupsPayload, ScheduleLesson, ScheduleExam, GroupSchedulePayload, TeacherSummary, TeacherLesson, TeacherExam, TeachersIndexPayload, TeacherSchedulePayload

export type WeekParity = 'blue' | 'red' | 'unknown';

export type LessonParity = 'every' | 'blue' | 'red';

export interface ScheduleGroup {
  id: string;
  name: string;
  faculty: string;
  degreeCode: string;
  programCode: string;
  year: string;
  groupNumber: string;
  url: string;
}

export interface ScheduleGroupsPayload {
  weekLabel: string;
  weekParity: WeekParity;
  fetchedAt: string;
  totalGroups: number;
  faculties: string[];
  groups: ScheduleGroup[];
}

export interface ScheduleLesson {
  day: string;
  time: string;
  subject: string;
  lessonType: string;
  subgroup?: string;
  room: string;
  teacher: string;
  parity: LessonParity;
}

export interface ScheduleExam {
  date: string;
  time: string;
  subject: string;
  examType: string;
  room: string;
  teacher: string;
}

export interface GroupSchedulePayload {
  groupId: string;
  weekLabel: string;
  weekParity: WeekParity;
  fetchedAt: string;
  exams: ScheduleExam[];
  lessons: ScheduleLesson[];
}

export interface TeacherSummary {
  name: string;
  shortName: string;
  faculties: string[];
  groupsCount: number;
  lessonsCount: number;
  examsCount: number;
}

export interface TeacherLesson {
  day: string;
  time: string;
  subject: string;
  lessonType: string;
  subgroup?: string;
  room: string;
  groups: string[];
  parity: LessonParity;
}

export interface TeacherExam {
  date: string;
  time: string;
  subject: string;
  examType: string;
  room: string;
  groups: string[];
}

export interface TeachersIndexPayload {
  weekLabel: string;
  weekParity: WeekParity;
  fetchedAt: string;
  totalTeachers: number;
  teachers: TeacherSummary[];
}

export interface TeacherSchedulePayload {
  name: string;
  shortName: string;
  faculties: string[];
  weekLabel: string;
  weekParity: WeekParity;
  fetchedAt: string;
  exams: TeacherExam[];
  lessons: TeacherLesson[];
}
