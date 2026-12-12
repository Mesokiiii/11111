// # Модуль преподавателей ТвГТУ (точка входа)
// # Назначение: Реэкспортирует утилиты, кеш-индекс расписаний и расчет занятости преподавателей из подмодулей `./teachers/*`.
// # Методы и экспорты: formatTeacherShortName, normalizeTeacherQuery, sortTeacherLessons, sortTeacherExams, CachedTeachersStore, getTeachersStore, fetchTeachersIndex, fetchTeacherSchedule, ExternalTeacherSlot, TeacherBehaviorProfile, GroupTeacherConstraints, getGroupTeacherConstraints

export {
  formatTeacherShortName,
  normalizeTeacherQuery,
  sortTeacherLessons,
  sortTeacherExams,
} from './teachers/helpers';

export {
  type CachedTeachersStore,
  getTeachersStore,
  fetchTeachersIndex,
  fetchTeacherSchedule,
} from './teachers/store';

export {
  type ExternalTeacherSlot,
  type TeacherBehaviorProfile,
  type GroupTeacherConstraints,
  getGroupTeacherConstraints,
} from './teachers/constraints';
