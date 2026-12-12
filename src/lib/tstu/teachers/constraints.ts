// # Ограничения и занятость преподавателей для группы
// # Назначение: Вычисляет внешнюю занятость преподавателей группы в других группах ТвГТУ, общие потоковые занятия и профили их рабочих дней по полному индексу расписаний.
// # Методы и экспорты: ExternalTeacherSlot, TeacherBehaviorProfile, GroupTeacherConstraints, getGroupTeacherConstraints

import { extractBuildingCode } from '@/lib/mlai/metrics';
import type { LessonParity, ScheduleLesson } from '../types';
import { getTeachersStore } from './store';

export interface ExternalTeacherSlot {
  day: string;
  time: string;
  building: string;
  parity: LessonParity;
  groups: string[];
}

export interface TeacherBehaviorProfile {
  name: string;
  shortName: string;
  activeDays: string[];
  worksSaturday: boolean;
  totalWeeklySlots: number;
}

export interface GroupTeacherConstraints {
  groupId: string;
  groupName: string;
  teachersChecked: number;
  externalBusySlotsCount: number;
  sharedStreamKeys: string[]; // `${day}|${time}|${parity}`
  teacherExternalSlots: Record<string, ExternalTeacherSlot[]>;
  teacherProfiles: TeacherBehaviorProfile[];
}

/**
 * Computes real teacher busy slots (across BOTH blue & red weeks from all 438 TSTU groups),
 * inferred working-day profiles (e.g. whether they work on Saturdays or have methodological days off),
 * and shared multi-group stream lectures for a given group.
 */
export async function getGroupTeacherConstraints(
  groupId: string,
  groupName: string,
  allGroupLessons: ScheduleLesson[]
): Promise<GroupTeacherConstraints> {
  const store = await getTeachersStore();

  const teacherNames = new Set<string>();
  for (const lesson of allGroupLessons) {
    if (lesson.teacher && lesson.teacher !== '—') {
      teacherNames.add(lesson.teacher);
    }
  }

  const teacherExternalSlots: Record<string, ExternalTeacherSlot[]> = {};
  const teacherProfiles: TeacherBehaviorProfile[] = [];
  const sharedStreamSet = new Set<string>();
  let externalBusySlotsCount = 0;

  for (const teacherName of teacherNames) {
    const teacherSchedule = store.byName.get(teacherName);
    if (!teacherSchedule) continue;

    const external: ExternalTeacherSlot[] = [];
    const activeDaysSet = new Set<string>();

    for (const lesson of teacherSchedule.lessons) {
      activeDaysSet.add(lesson.day);

      const includesOurGroup = lesson.groups.includes(groupName);
      const otherGroups = lesson.groups.filter((g) => g !== groupName);

      if (includesOurGroup && otherGroups.length > 0) {
        sharedStreamSet.add(`${lesson.day}|${lesson.time}|${lesson.parity}`);
      } else if (!includesOurGroup && otherGroups.length > 0) {
        external.push({
          day: lesson.day,
          time: lesson.time,
          building: extractBuildingCode(lesson.room),
          parity: lesson.parity,
          groups: otherGroups,
        });
        externalBusySlotsCount += 1;
      }
    }

    const activeDays = Array.from(activeDaysSet);
    teacherExternalSlots[teacherName] = external;
    teacherProfiles.push({
      name: teacherName,
      shortName: teacherSchedule.shortName,
      activeDays,
      worksSaturday: activeDaysSet.has('Суббота'),
      totalWeeklySlots: teacherSchedule.lessons.length,
    });
  }

  teacherProfiles.sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  return {
    groupId,
    groupName,
    teachersChecked: teacherNames.size,
    externalBusySlotsCount,
    sharedStreamKeys: Array.from(sharedStreamSet),
    teacherExternalSlots,
    teacherProfiles,
  };
}
