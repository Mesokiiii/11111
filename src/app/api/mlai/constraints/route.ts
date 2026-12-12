import { NextRequest, NextResponse } from 'next/server';
import { fetchGroupSchedule, fetchScheduleGroups } from '@/lib/tstu/client';
import { getGroupTeacherConstraints } from '@/lib/tstu/teachers';

export async function GET(request: NextRequest) {
  const groupId = request.nextUrl.searchParams.get('groupId')?.trim() ?? '';

  if (!/^\d+$/.test(groupId)) {
    return NextResponse.json(
      { error: 'Некорректный groupId.' },
      { status: 400 }
    );
  }

  try {
    const [groupsPayload, groupSchedule] = await Promise.all([
      fetchScheduleGroups(),
      fetchGroupSchedule(groupId),
    ]);

    const group = groupsPayload.groups.find((g) => g.id === groupId);
    if (!group) {
      return NextResponse.json(
        { error: `Группа ${groupId} не найдена.` },
        { status: 404 }
      );
    }

    const constraints = await getGroupTeacherConstraints(
      groupId,
      group.name,
      groupSchedule.lessons
    );

    return NextResponse.json(constraints, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Ошибка расчёта ограничений преподавателей';

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
