import { NextRequest, NextResponse } from 'next/server';
import { fetchTeacherSchedule, fetchTeachersIndex } from '@/lib/tstu/teachers';

export async function GET(request: NextRequest) {
  const name = request.nextUrl.searchParams.get('name');
  const forceRefresh = request.nextUrl.searchParams.get('refresh') === '1';

  try {
    if (name !== null && name.trim().length > 0) {
      const schedule = await fetchTeacherSchedule(name);
      if (!schedule) {
        return NextResponse.json(
          { error: `Преподаватель «${name}» не найден.` },
          { status: 404 }
        );
      }
      return NextResponse.json(schedule, { status: 200 });
    }

    const index = await fetchTeachersIndex(forceRefresh);
    return NextResponse.json(index, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : 'Ошибка загрузки расписания преподавателей';

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
