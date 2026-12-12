// # Генератор PDF-документа расписания
// # Назначение: собирает структуру альбомного A4 PDF-документа (шапка, таблица экзаменов, недельное расписание, колонтитулы) через pdfmake.
// # Методы и экспорты: buildHeaderBlock, buildExamsSection, buildWeeklySection, generateSchedulePdfBuffer

import pdfmake from 'pdfmake';
import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ExportScheduleBundle } from '@/lib/tstu/ics';
import { ensurePdfFontsConfigured } from './pdfFonts';

function parityMeta(parity: 'every' | 'blue' | 'red'): {
  label: string;
  color: string;
  bold: boolean;
} {
  if (parity === 'blue') {
    return { label: 'Синяя', color: '#1d4ed8', bold: true };
  }
  if (parity === 'red') {
    return { label: 'Красная', color: '#be123c', bold: true };
  }
  return { label: 'Обе недели', color: '#52525b', bold: false };
}

export function buildHeaderBlock(
  bundle: ExportScheduleBundle,
  generatedDate: string
): Content[] {
  const weekBadgeText =
    bundle.weekParity === 'blue'
      ? 'Текущая неделя: Синяя'
      : bundle.weekParity === 'red'
        ? 'Текущая неделя: Красная'
        : 'Актуальное расписание';

  const weekBadgeColor =
    bundle.weekParity === 'blue'
      ? '#1d4ed8'
      : bundle.weekParity === 'red'
        ? '#be123c'
        : '#52525b';

  return [
    // Top crimson accent bar
    {
      canvas: [
        {
          type: 'rect',
          x: 0,
          y: 0,
          w: 770,
          h: 3,
          color: '#ea2845',
        },
      ],
      margin: [0, 0, 0, 14],
    },
    // Editorial Header
    {
      columns: [
        {
          width: '*',
          stack: [
            {
              text: 'ТВЕРСКОЙ ГОСУДАРСТВЕННЫЙ ТЕХНИЧЕСКИЙ УНИВЕРСИТЕТ',
              fontSize: 8,
              color: '#71717a',
              characterSpacing: 0.6,
            },
            {
              text: bundle.title,
              fontSize: 22,
              bold: true,
              color: '#09090b',
              margin: [0, 3, 0, 2],
            },
            ...(bundle.subtitle
              ? [
                  {
                    text: bundle.subtitle,
                    fontSize: 10,
                    color: '#52525b',
                  },
                ]
              : []),
          ],
        },
        {
          width: 210,
          alignment: 'right' as const,
          stack: [
            {
              text: weekBadgeText,
              fontSize: 10,
              bold: true,
              color: weekBadgeColor,
            },
            {
              text: `Занятий: ${bundle.lessons.length}${
                bundle.exams.length > 0 ? `  ·  Экзаменов: ${bundle.exams.length}` : ''
              }`,
              fontSize: 9,
              color: '#3f3f46',
              margin: [0, 4, 0, 2],
            },
            {
              text: `Сформировано ${generatedDate}`,
              fontSize: 8.5,
              color: '#71717a',
            },
          ],
        },
      ],
      margin: [0, 0, 0, 14],
    },
  ];
}

export function buildExamsSection(bundle: ExportScheduleBundle): Content[] {
  if (bundle.exams.length === 0) return [];

  const examBody: TableCell[][] = [
    [
      { text: 'Дата', style: 'examHeader' },
      { text: 'Время', style: 'examHeader' },
      { text: 'Дисциплина', style: 'examHeader' },
      { text: 'Аудитория', style: 'examHeader' },
      { text: bundle.counterpartHeader, style: 'examHeader' },
    ],
    ...bundle.exams.map((exam): TableCell[] => [
      { text: exam.date, bold: true, color: '#09090b', fontSize: 9.5 },
      { text: exam.time, color: '#3f3f46', fontSize: 9.5 },
      {
        stack: [
          { text: exam.subject, bold: true, color: '#09090b', fontSize: 9.5 },
          {
            text: exam.examType,
            color: '#be123c',
            fontSize: 8.5,
            margin: [0, 1.5, 0, 0],
          },
        ],
      },
      { text: exam.room, bold: true, color: '#18181b', fontSize: 9.5 },
      { text: exam.counterpart, color: '#3f3f46', fontSize: 9 },
    ]),
  ];

  return [
    {
      text: `СЕССИЯ И ЭКЗАМЕНЫ (${bundle.exams.length})`,
      fontSize: 8.5,
      bold: true,
      color: '#be123c',
      characterSpacing: 0.5,
      margin: [0, 2, 0, 6],
    },
    {
      table: {
        headerRows: 1,
        widths: [68, 46, '*', 86, 175],
        body: examBody,
      },
      layout: {
        fillColor: (rowIndex: number) =>
          rowIndex === 0 ? '#fff1f2' : rowIndex % 2 === 0 ? '#fcfcfd' : '#ffffff',
        hLineWidth: (i: number, node) =>
          i === 0 || i === 1 || i === node.table.body.length ? 0.8 : 0.4,
        vLineWidth: () => 0.4,
        hLineColor: (i: number) => (i <= 1 ? '#fda4af' : '#e4e4e7'),
        vLineColor: () => '#ececef',
        paddingLeft: () => 7,
        paddingRight: () => 7,
        paddingTop: () => 5.5,
        paddingBottom: () => 5.5,
      },
      margin: [0, 0, 0, 16],
    },
  ];
}

export function buildWeeklySection(bundle: ExportScheduleBundle): Content[] {
  const dayStartRows = new Set<number>();
  const dayParityTint: boolean[] = [false]; // row 0 = header
  let prevDay = '';
  let dayGroupIndex = -1;

  const lessonRows: TableCell[][] = bundle.lessons.map((lesson, idx) => {
    const isNewDay = lesson.day !== prevDay;
    if (isNewDay) {
      prevDay = lesson.day;
      dayGroupIndex += 1;
      dayStartRows.add(idx + 1);
    }
    dayParityTint.push(dayGroupIndex % 2 === 1);

    const pMeta = parityMeta(lesson.parity);
    const metaLine = lesson.subgroup
      ? `${lesson.lessonType} · ${lesson.subgroup}`
      : lesson.lessonType;

    return [
      {
        text: isNewDay ? lesson.day : '',
        bold: true,
        color: '#09090b',
        fontSize: 9.5,
      },
      {
        text: lesson.time,
        bold: true,
        color: '#27272a',
        fontSize: 9.5,
      },
      {
        stack: [
          {
            text: lesson.subject,
            bold: true,
            color: '#09090b',
            fontSize: 9.5,
          },
          {
            text: metaLine,
            color: '#52525b',
            fontSize: 8.5,
            margin: [0, 1.5, 0, 0],
          },
        ],
      },
      {
        text: lesson.room,
        bold: true,
        color: '#18181b',
        fontSize: 9.5,
      },
      {
        text: lesson.counterpart,
        color: '#3f3f46',
        fontSize: 9,
      },
      {
        text: pMeta.label,
        bold: pMeta.bold,
        color: pMeta.color,
        fontSize: 9,
      },
    ];
  });

  const weeklyBody: TableCell[][] = [
    [
      { text: 'День', style: 'tableHeader' },
      { text: 'Время', style: 'tableHeader' },
      { text: 'Дисциплина', style: 'tableHeader' },
      { text: 'Аудитория', style: 'tableHeader' },
      { text: bundle.counterpartHeader, style: 'tableHeader' },
      { text: 'Неделя', style: 'tableHeader' },
    ],
    ...(lessonRows.length > 0
      ? lessonRows
      : [
          [
            {
              text: 'На текущем портале ТГТУ регулярных пар не найдено.',
              colSpan: 6,
              alignment: 'center' as const,
              color: '#71717a',
              margin: [0, 10, 0, 10] as [number, number, number, number],
            },
            {},
            {},
            {},
            {},
            {},
          ],
        ]),
  ];

  return [
    {
      text: `НЕДЕЛЬНОЕ РАСПИСАНИЕ (${bundle.lessons.length})`,
      fontSize: 8.5,
      bold: true,
      color: '#52525b',
      characterSpacing: 0.5,
      margin: [0, 0, 0, 6],
    },
    {
      table: {
        headerRows: 1,
        dontBreakRows: true,
        widths: [86, 46, '*', 78, 170, 72],
        body: weeklyBody,
      },
      layout: {
        fillColor: (rowIndex: number) => {
          if (rowIndex === 0) return '#18181b';
          return dayParityTint[rowIndex] ? '#f8f8f9' : '#ffffff';
        },
        hLineWidth: (i: number, node) => {
          if (i === 0 || i === node.table.body.length) return 0.8;
          if (dayStartRows.has(i) && i > 1) return 1.0;
          return 0.4;
        },
        vLineWidth: () => 0.4,
        hLineColor: (i: number) => {
          if (i === 0 || i === 1) return '#18181b';
          if (dayStartRows.has(i)) return '#a1a1aa';
          return '#e4e4e7';
        },
        vLineColor: () => '#ececef',
        paddingLeft: () => 7,
        paddingRight: () => 7,
        paddingTop: () => 5.5,
        paddingBottom: () => 5.5,
      },
    },
  ];
}

/**
 * Generates a real vector A4 landscape PDF document with native Cyrillic (Roboto TTF)
 * and clean Swiss editorial typography.
 */
export async function generateSchedulePdfBuffer(
  bundle: ExportScheduleBundle
): Promise<Buffer> {
  ensurePdfFontsConfigured();

  const generatedDate = new Date().toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const content: Content[] = [
    ...buildHeaderBlock(bundle, generatedDate),
    ...buildExamsSection(bundle),
    ...buildWeeklySection(bundle),
  ];

  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageOrientation: 'landscape',
    pageMargins: [36, 30, 36, 36],
    defaultStyle: {
      font: 'Roboto',
      fontSize: 9.5,
      lineHeight: 1.25,
    },
    styles: {
      tableHeader: {
        bold: true,
        fontSize: 8.5,
        color: '#ffffff',
      },
      examHeader: {
        bold: true,
        fontSize: 8.5,
        color: '#9f1239',
      },
    },
    info: {
      title: `Расписание ТГТУ — ${bundle.title}`,
      author: 'TSTU Schedule Parser',
      subject: `Расписание ${bundle.title}`,
    },
    footer: (currentPage: number, pageCount: number) => ({
      columns: [
        {
          text: `ТГТУ · new.tstu.tver.ru · ${bundle.title}`,
          fontSize: 8,
          color: '#71717a',
        },
        {
          text: `Страница ${currentPage} из ${pageCount}`,
          alignment: 'right' as const,
          fontSize: 8,
          color: '#71717a',
        },
      ],
      margin: [36, 8, 36, 0],
    }),
    content,
  };

  const pdfDoc = pdfmake.createPdf(docDefinition);
  return pdfDoc.getBuffer();
}
