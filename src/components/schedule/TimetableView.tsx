'use client';

import { useEffect, useMemo, useState } from 'react';
import type { LessonParity, WeekParity } from '@/lib/tstu/types';

export interface TimetableLessonItem {
  day: string;
  time: string;
  subject: string;
  lessonType: string;
  subgroup?: string;
  room: string;
  secondaryItems: string[];
  secondaryClickable?: boolean;
  parity: LessonParity;
}

export interface TimetableExamItem {
  date: string;
  time: string;
  subject: string;
  examType: string;
  room: string;
  secondaryItems: string[];
  secondaryClickable?: boolean;
}

interface TimetableViewProps {
  exams: TimetableExamItem[];
  lessons: TimetableLessonItem[];
  currentWeekParity: WeekParity;
  emptyMessage: string;
  onSecondaryClick?: (value: string) => void;
}

type ParityFilter = 'all' | 'blue' | 'red';

interface TimeSlotGroup {
  time: string;
  items: TimetableLessonItem[];
}

interface DayGroup {
  day: string;
  slots: TimeSlotGroup[];
  totalLessons: number;
}

const JS_DAY_TO_RU: Record<number, string> = {
  0: 'Воскресенье',
  1: 'Понедельник',
  2: 'Вторник',
  3: 'Среда',
  4: 'Четверг',
  5: 'Пятница',
  6: 'Суббота',
};

const LESSON_DURATION_MIN = 95;

function parseTimeToMinutes(time: string): number | null {
  const match = time.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return Number.parseInt(match[1], 10) * 60 + Number.parseInt(match[2], 10);
}

function groupLessonsByDayAndTime(lessons: TimetableLessonItem[]): DayGroup[] {
  const dayMap = new Map<string, Map<string, TimetableLessonItem[]>>();

  for (const lesson of lessons) {
    let timeMap = dayMap.get(lesson.day);
    if (!timeMap) {
      timeMap = new Map<string, TimetableLessonItem[]>();
      dayMap.set(lesson.day, timeMap);
    }

    const bucket = timeMap.get(lesson.time);
    if (bucket) {
      bucket.push(lesson);
    } else {
      timeMap.set(lesson.time, [lesson]);
    }
  }

  const result: DayGroup[] = [];
  for (const [day, timeMap] of dayMap.entries()) {
    const slots: TimeSlotGroup[] = [];
    let totalLessons = 0;

    for (const [time, items] of timeMap.entries()) {
      slots.push({ time, items });
      totalLessons += items.length;
    }

    result.push({ day, slots, totalLessons });
  }

  return result;
}

export function TimetableView({
  exams,
  lessons,
  currentWeekParity,
  emptyMessage,
  onSecondaryClick,
}: TimetableViewProps) {
  const defaultFilter: ParityFilter =
    currentWeekParity === 'blue' || currentWeekParity === 'red'
      ? currentWeekParity
      : 'all';

  const [parityFilter, setParityFilter] = useState<ParityFilter>(defaultFilter);
  const [selectedSubgroup, setSelectedSubgroup] = useState<string>('ALL');
  const [nowInfo, setNowInfo] = useState<{
    dayName: string;
    minutes: number;
    isSunday: boolean;
  } | null>(null);

  useEffect(() => {
    const updateNow = () => {
      const now = new Date();
      setNowInfo({
        dayName: JS_DAY_TO_RU[now.getDay()] ?? '',
        minutes: now.getHours() * 60 + now.getMinutes(),
        isSunday: now.getDay() === 0,
      });
    };
    updateNow();
    const timer = window.setInterval(updateNow, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const subgroups = useMemo(() => {
    const set = new Set<string>();
    for (const lesson of lessons) {
      if (lesson.subgroup) set.add(lesson.subgroup);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [lessons]);

  const filteredLessons = useMemo(() => {
    return lessons.filter((lesson) => {
      if (
        parityFilter !== 'all' &&
        lesson.parity !== 'every' &&
        lesson.parity !== parityFilter
      ) {
        return false;
      }
      if (
        selectedSubgroup !== 'ALL' &&
        lesson.subgroup &&
        lesson.subgroup !== selectedSubgroup
      ) {
        return false;
      }
      return true;
    });
  }, [lessons, parityFilter, selectedSubgroup]);

  const dayGroups = useMemo(
    () => groupLessonsByDayAndTime(filteredLessons),
    [filteredLessons]
  );

  // Compute live status ("Сейчас идёт" / "Следующая пара") for today on current week
  const liveStatus = useMemo(() => {
    if (!nowInfo || lessons.length === 0) return null;

    if (nowInfo.isSunday) {
      const nextWeekParity: WeekParity =
        currentWeekParity === 'blue'
          ? 'red'
          : currentWeekParity === 'red'
            ? 'blue'
            : 'unknown';
      const mondayLessons = lessons.filter(
        (l) =>
          l.day.toLowerCase() === 'понедельник' &&
          (nextWeekParity === 'unknown' ||
            l.parity === 'every' ||
            l.parity === nextWeekParity)
      );
      if (mondayLessons.length > 0) {
        const first = mondayLessons[0];
        return {
          kind: 'next-day' as const,
          label: `Завтра (Понедельник${
            nextWeekParity === 'blue'
              ? ', Синяя'
              : nextWeekParity === 'red'
                ? ', Красная'
                : ''
          })`,
          lesson: first,
        };
      }
      return null;
    }

    const todayLessons = lessons.filter((l) => {
      if (l.day.toLowerCase() !== nowInfo.dayName.toLowerCase()) return false;
      if (
        currentWeekParity !== 'unknown' &&
        l.parity !== 'every' &&
        l.parity !== currentWeekParity
      ) {
        return false;
      }
      if (
        selectedSubgroup !== 'ALL' &&
        l.subgroup &&
        l.subgroup !== selectedSubgroup
      ) {
        return false;
      }
      return true;
    });

    for (const lesson of todayLessons) {
      const startMin = parseTimeToMinutes(lesson.time);
      if (startMin === null) continue;
      if (
        nowInfo.minutes >= startMin &&
        nowInfo.minutes <= startMin + LESSON_DURATION_MIN
      ) {
        return { kind: 'ongoing' as const, label: 'Сейчас идёт', lesson };
      }
      if (nowInfo.minutes < startMin) {
        return { kind: 'upcoming' as const, label: 'Следующая пара', lesson };
      }
    }

    return null;
  }, [nowInfo, lessons, currentWeekParity, selectedSubgroup]);

  if (exams.length === 0 && lessons.length === 0) {
    return (
      <p className="px-6 py-12 text-center text-[13px] text-[#9b9a9a]">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div>
      {/* Live Today / Next Class Strip */}
      {liveStatus && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-white/[0.02] px-6 py-3 text-[13px]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="inline-flex items-center gap-2 font-medium text-white">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  liveStatus.kind === 'ongoing' ? 'bg-[#ea2845]' : 'bg-white/60'
                }`}
              />
              {liveStatus.label}
            </span>
            <span className="text-white/20">/</span>
            <span className="tabular-nums text-[#9b9a9a]">
              {liveStatus.lesson.time}
            </span>
            <span className="text-white">{liveStatus.lesson.subject}</span>
          </div>
          {liveStatus.lesson.room !== '—' && (
            <span className="tabular-nums text-[12px] font-medium text-white/85">
              {liveStatus.lesson.room}
            </span>
          )}
        </div>
      )}

      {/* Session / Exams Strip */}
      {exams.length > 0 && (
        <div className="border-b border-white/15">
          <div className="flex items-center justify-between border-b border-white/10 bg-[#110a0b] px-6 py-3">
            <span className="text-[12px] font-medium text-[#ea2845]">
              Сессия и экзамены · {exams.length}
            </span>
          </div>

          <div className="grid grid-cols-1 divide-y divide-white/10 md:grid-cols-2 md:divide-y-0">
            {exams.map((exam, idx) => (
              <div
                key={`${exam.date}-${exam.time}-${idx}`}
                className={`flex items-start gap-4 px-6 py-4 transition-colors hover:bg-white/[0.02] ${
                  idx % 2 === 1 ? 'md:border-l md:border-white/10' : ''
                } ${idx >= 2 ? 'md:border-t md:border-white/10' : ''}`}
              >
                <div className="w-[78px] shrink-0 tabular-nums">
                  <div className="text-[13px] font-medium text-white">
                    {exam.date.slice(0, 5)}
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#9b9a9a]">
                    {exam.time}
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-medium leading-snug text-white">
                    {exam.subject}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#9b9a9a]">
                    <span className="text-[#ea2845]">{exam.examType}</span>
                    {exam.room !== '—' && (
                      <>
                        <span className="text-white/20">/</span>
                        <span className="text-white/80">{exam.room}</span>
                      </>
                    )}
                    {exam.secondaryItems.length > 0 && (
                      <>
                        <span className="text-white/20">/</span>
                        <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                          {exam.secondaryItems.map((item, sIdx) => (
                            <span
                              key={`${item}-${sIdx}`}
                              className="inline-flex items-center gap-1.5"
                            >
                              {sIdx > 0 && (
                                <span className="text-white/25">,</span>
                              )}
                              {exam.secondaryClickable && onSecondaryClick ? (
                                <button
                                  type="button"
                                  onClick={() => onSecondaryClick(item)}
                                  className="cursor-pointer text-[#9b9a9a] transition-colors hover:text-white"
                                >
                                  {item}
                                </button>
                              ) : (
                                <span>{item}</span>
                              )}
                            </span>
                          ))}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Weekly Schedule */}
      {lessons.length > 0 && (
        <div>
          {/* Toolbar: Week Parity + Subgroup Filter */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
              <button
                type="button"
                onClick={() => setParityFilter('blue')}
                className={`inline-flex cursor-pointer items-center gap-2 border-b-2 py-1 transition-colors ${
                  parityFilter === 'blue'
                    ? 'border-[#60a5fa] font-medium text-white'
                    : 'border-transparent text-[#9b9a9a] hover:text-white'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#60a5fa]" />
                <span>
                  Синяя{currentWeekParity === 'blue' ? ' · сейчас' : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setParityFilter('red')}
                className={`inline-flex cursor-pointer items-center gap-2 border-b-2 py-1 transition-colors ${
                  parityFilter === 'red'
                    ? 'border-[#ea2845] font-medium text-white'
                    : 'border-transparent text-[#9b9a9a] hover:text-white'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#ea2845]" />
                <span>
                  Красная{currentWeekParity === 'red' ? ' · сейчас' : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setParityFilter('all')}
                className={`cursor-pointer border-b-2 py-1 transition-colors ${
                  parityFilter === 'all'
                    ? 'border-white font-medium text-white'
                    : 'border-transparent text-[#9b9a9a] hover:text-white'
                }`}
              >
                Обе недели
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {subgroups.length > 0 && (
                <div className="inline-flex rounded-[var(--radius-control)] border border-[#373535] bg-[#050303] p-0.5 text-[12px]">
                  <button
                    type="button"
                    onClick={() => setSelectedSubgroup('ALL')}
                    className={`cursor-pointer rounded-[var(--radius-item)] px-2.5 py-1 transition-colors ${
                      selectedSubgroup === 'ALL'
                        ? 'bg-[#1e1c1c] text-white'
                        : 'text-[#9b9a9a] hover:text-white'
                    }`}
                  >
                    Все подгр.
                  </button>
                  {subgroups.map((sg) => (
                    <button
                      key={sg}
                      type="button"
                      onClick={() => setSelectedSubgroup(sg)}
                      className={`cursor-pointer rounded-[var(--radius-item)] px-2.5 py-1 transition-colors ${
                        selectedSubgroup === sg
                          ? 'bg-[#1e1c1c] text-white'
                          : 'text-[#9b9a9a] hover:text-white'
                      }`}
                    >
                      {sg}
                    </button>
                  ))}
                </div>
              )}

              <span className="text-[12px] tabular-nums text-[#9b9a9a]">
                {filteredLessons.length} зан.
              </span>
            </div>
          </div>

          {dayGroups.length === 0 ? (
            <div className="px-6 py-12 text-center text-[13px] text-[#9b9a9a]">
              На выбранной неделе занятий нет.{' '}
              {parityFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setParityFilter('all')}
                  className="cursor-pointer text-white underline underline-offset-4"
                >
                  Показать обе недели
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2">
              {dayGroups.map((dayGroup, dayIdx) => {
                const isToday =
                  nowInfo !== null &&
                  dayGroup.day.toLowerCase() === nowInfo.dayName.toLowerCase();

                return (
                  <div
                    key={dayGroup.day}
                    className={`flex flex-col border-b border-white/10 ${
                      dayIdx % 2 === 1 ? 'lg:border-l lg:border-white/10' : ''
                    }`}
                  >
                    {/* Day Header */}
                    <div className="flex items-baseline justify-between border-b border-white/[0.07] bg-white/[0.02] px-6 py-3">
                      <div className="flex items-center gap-2.5">
                        <h3 className="font-display text-[14px] font-medium text-white">
                          {dayGroup.day}
                        </h3>
                        {isToday && (
                          <span className="text-[11px] font-medium text-[#ea2845]">
                            Сегодня
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] tabular-nums text-[#9b9a9a]">
                        {dayGroup.totalLessons}
                      </span>
                    </div>

                    {/* Time Slots */}
                    <div className="divide-y divide-white/[0.06]">
                      {dayGroup.slots.map((slot) => (
                        <div
                          key={`${dayGroup.day}-${slot.time}`}
                          className="flex gap-4 px-6 py-3.5"
                        >
                          <div className="w-[46px] shrink-0 pt-0.5 text-[13px] tabular-nums text-[#9b9a9a]">
                            {slot.time}
                          </div>

                          <div className="min-w-0 flex-1 space-y-3">
                            {slot.items.map((lesson, idx) => (
                              <div
                                key={`${lesson.subject}-${lesson.parity}-${idx}`}
                                className={
                                  idx > 0
                                    ? 'border-t border-white/[0.06] pt-3'
                                    : ''
                                }
                              >
                                <div className="flex items-baseline justify-between gap-3">
                                  <span className="text-[14px] font-medium leading-snug text-white">
                                    {lesson.subject}
                                  </span>
                                  {lesson.room !== '—' && (
                                    <span className="shrink-0 text-[12px] tabular-nums text-white/80">
                                      {lesson.room}
                                    </span>
                                  )}
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#9b9a9a]">
                                  {parityFilter === 'all' &&
                                    lesson.parity === 'blue' && (
                                      <>
                                        <span className="font-medium text-[#60a5fa]">
                                          Синяя
                                        </span>
                                        <span className="text-white/20">/</span>
                                      </>
                                    )}
                                  {parityFilter === 'all' &&
                                    lesson.parity === 'red' && (
                                      <>
                                        <span className="font-medium text-[#ea2845]">
                                          Красная
                                        </span>
                                        <span className="text-white/20">/</span>
                                      </>
                                    )}
                                  <span>
                                    {lesson.lessonType}
                                    {lesson.subgroup
                                      ? `, ${lesson.subgroup}`
                                      : ''}
                                  </span>
                                  {lesson.secondaryItems.length > 0 && (
                                    <>
                                      <span className="text-white/20">/</span>
                                      <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                        {lesson.secondaryItems.map(
                                          (item, sIdx) => (
                                            <span
                                              key={`${item}-${sIdx}`}
                                              className="inline-flex items-center gap-1.5"
                                            >
                                              {sIdx > 0 && (
                                                <span className="text-white/25">
                                                  ,
                                                </span>
                                              )}
                                              {lesson.secondaryClickable &&
                                              onSecondaryClick ? (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    onSecondaryClick(item)
                                                  }
                                                  className="cursor-pointer text-[#9b9a9a] transition-colors hover:text-white"
                                                >
                                                  {item}
                                                </button>
                                              ) : (
                                                <span>{item}</span>
                                              )}
                                            </span>
                                          )
                                        )}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
