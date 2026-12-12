import { NextRequest, NextResponse } from 'next/server';
import { fetchGroupSchedule, fetchScheduleGroups } from '@/lib/tstu/client';

export async function GET(request: NextRequest) {
  const groupId = request.nextUrl.searchParams.get('groupId');

  try {
    if (groupId !== null) {
      if (!/^\d+$/.test(groupId.trim())) {
        return NextResponse.json(
          { error: 'Параметр groupId должен содержать только цифры.' },
          { status: 400 }
        );
      }

      const schedule = await fetchGroupSchedule(groupId);
      return NextResponse.json(schedule, { status: 200 });
    }

    const groups = await fetchScheduleGroups();
    return NextResponse.json(groups, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Ошибка загрузки расписания ТГТУ';

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
