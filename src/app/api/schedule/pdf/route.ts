import { NextRequest, NextResponse } from 'next/server';
import { fetchGroupSchedule, fetchScheduleGroups } from '@/lib/tstu/client';
import { generateSchedulePdfBuffer } from '@/lib/tstu/pdf';
import { fetchTeacherSchedule } from '@/lib/tstu/teachers';

function buildPdfHeaders(title: string): HeadersInit {
  const safeAscii = title.replace(/[^\w.-]+/g, '_') || 'schedule';
  const encodedUtf8 = encodeURIComponent(`ТГТУ_${title}.pdf`);
  return {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="TSTU_${safeAscii}.pdf"; filename*=UTF-8''${encodedUtf8}`,
    'Cache-Control': 'public, max-age=300',
  };
}

export async function GET(request: NextRequest) {
  const groupId = request.nextUrl.searchParams.get('groupId')?.trim() ?? '';
  const teacherName = request.nextUrl.searchParams.get('teacher')?.trim() ?? '';

  try {
    if (groupId) {
      if (!/^\d+$/.test(groupId)) {
        return NextResponse.json(
          { error: 'Некорректный groupId.' },
          { status: 400 }
        );
      }

      const [groupsPayload, schedule] = await Promise.all([
        fetchScheduleGroups(),
        fetchGroupSchedule(groupId),
      ]);

      const group = groupsPayload.groups.find((g) => g.id === groupId);
      const title = group?.name ?? `Группа_${groupId}`;

      const pdfBuffer = await generateSchedulePdfBuffer({
        title,
        subtitle: group?.faculty ?? '',
        weekParity: schedule.weekParity,
        counterpartHeader: 'Преподаватель',
        lessons: schedule.lessons.map((l) => ({
          day: l.day,
          time: l.time,
          subject: l.subject,
          lessonType: l.lessonType,
          subgroup: l.subgroup,
          room: l.room,
          counterpart: l.teacher,
          parity: l.parity,
        })),
        exams: schedule.exams.map((e) => ({
          date: e.date,
          time: e.time,
          subject: e.subject,
          examType: e.examType,
          room: e.room,
          counterpart: e.teacher,
        })),
      });

      return new NextResponse(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: buildPdfHeaders(title),
      });
    }

    if (teacherName) {
      const schedule = await fetchTeacherSchedule(teacherName);
      if (!schedule) {
        return NextResponse.json(
          { error: `Преподаватель «${teacherName}» не найден.` },
          { status: 404 }
        );
      }

      const pdfBuffer = await generateSchedulePdfBuffer({
        title: schedule.name,
        subtitle: schedule.faculties.join(' · '),
        weekParity: schedule.weekParity,
        counterpartHeader: 'Группы',
        lessons: schedule.lessons.map((l) => ({
          day: l.day,
          time: l.time,
          subject: l.subject,
          lessonType: l.lessonType,
          subgroup: l.subgroup,
          room: l.room,
          counterpart: l.groups.join(', '),
          parity: l.parity,
        })),
        exams: schedule.exams.map((e) => ({
          date: e.date,
          time: e.time,
          subject: e.subject,
          examType: e.examType,
          room: e.room,
          counterpart: e.groups.join(', '),
        })),
      });

      return new NextResponse(new Uint8Array(pdfBuffer), {
        status: 200,
        headers: buildPdfHeaders(schedule.shortName),
      });
    }

    return NextResponse.json(
      { error: 'Укажите параметр groupId или teacher.' },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Ошибка генерации PDF';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
