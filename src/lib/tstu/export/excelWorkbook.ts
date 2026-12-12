// # Генератор стилизованной книги Excel (.xlsx)
// # Назначение: создаёт листы «Расписание» и «Сессия» через ExcelJS с шапкой, автофильтром, группировкой по дням и цветовой маркировкой недель.
// # Методы и экспорты: buildScheduleWorksheet, buildExamsWorksheet, generateStyledExcelBuffer

import ExcelJS from 'exceljs';
import type { ExportScheduleBundle } from '@/lib/tstu/ics';
import {
  BLUE_BADGE_FILL,
  BLUE_BADGE_FONT,
  BODY_BOLD_DARK_FONT,
  BODY_COUNTERPART_FONT,
  BODY_DEFAULT_FONT,
  BODY_MUTED_FONT,
  BODY_TIME_FONT,
  buildCellBorders,
  CRIMSON_FILL,
  DARK_HEADER_FILL,
  DARK_HEADER_FONT,
  DAY_DIVIDER_BORDER,
  EXAM_BODY_FONT,
  EXAM_COUNTERPART_FONT,
  EXAM_HEADER_BORDER,
  EXAM_HEADER_FONT,
  EXAM_TITLE_FONT,
  EXAM_TYPE_FONT,
  parityRu,
  RED_BADGE_FILL,
  RED_BADGE_FONT,
  SCHEDULE_HEADER_BORDER,
  SCHEDULE_TITLE_FONT,
  SOFT_ALT_FILL,
  SUBTITLE_FONT,
  THIN_BORDER,
  WHITE_FILL,
} from './excelStyles';

export function buildScheduleWorksheet(
  wb: ExcelJS.Workbook,
  bundle: ExportScheduleBundle,
  weekLabel: string,
  generatedDate: string
): ExcelJS.Worksheet {
  const ws = wb.addWorksheet('Расписание', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  ws.columns = [
    { key: 'day', width: 16 },
    { key: 'time', width: 10 },
    { key: 'subject', width: 46 },
    { key: 'type', width: 22 },
    { key: 'subgroup', width: 15 },
    { key: 'room', width: 14 },
    { key: 'counterpart', width: 32 },
    { key: 'parity', width: 15 },
  ];

  // Row 1: Crimson accent stripe
  ws.mergeCells('A1:H1');
  const accentRow = ws.getRow(1);
  accentRow.height = 5;
  ws.getCell('A1').fill = CRIMSON_FILL;

  // Row 2: Title
  ws.mergeCells('A2:H2');
  const titleRow = ws.getRow(2);
  titleRow.height = 30;
  const titleCell = ws.getCell('A2');
  titleCell.value = `ТГТУ  ·  ${bundle.title}`;
  titleCell.font = SCHEDULE_TITLE_FONT;
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  // Row 3: Subtitle
  ws.mergeCells('A3:H3');
  const subRow = ws.getRow(3);
  subRow.height = 20;
  const subCell = ws.getCell('A3');
  subCell.value = [
    bundle.subtitle || 'Тверской государственный технический университет',
    weekLabel,
    `Сформировано ${generatedDate}`,
  ]
    .filter(Boolean)
    .join('   ·   ');
  subCell.font = SUBTITLE_FONT;
  subCell.alignment = { vertical: 'middle', horizontal: 'left' };

  // Row 4: Spacer
  ws.getRow(4).height = 8;

  // Row 5: Dark Header Row
  const headerValues = [
    'День',
    'Время',
    'Дисциплина',
    'Тип занятия',
    'Подгруппа',
    'Аудитория',
    bundle.counterpartHeader,
    'Неделя',
  ];
  const headerRow = ws.getRow(5);
  headerRow.height = 26;
  headerValues.forEach((label, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = label;
    cell.fill = DARK_HEADER_FILL;
    cell.font = DARK_HEADER_FONT;
    cell.alignment = {
      vertical: 'middle',
      horizontal: idx === 1 || idx === 5 || idx === 7 ? 'center' : 'left',
    };
    cell.border = SCHEDULE_HEADER_BORDER;
  });

  ws.autoFilter = 'A5:H5';

  // Data rows grouped visually by day
  let prevDay = '';
  let dayGroupIdx = -1;

  bundle.lessons.forEach((lesson, idx) => {
    const isNewDay = lesson.day !== prevDay;
    if (isNewDay) {
      prevDay = lesson.day;
      dayGroupIdx += 1;
    }

    const row = ws.addRow({
      day: isNewDay ? lesson.day : '',
      time: lesson.time,
      subject: lesson.subject,
      type: lesson.lessonType,
      subgroup: lesson.subgroup ?? '',
      room: lesson.room,
      counterpart: lesson.counterpart,
      parity: parityRu(lesson.parity),
    });

    const linesNeeded = Math.max(
      1,
      Math.ceil(lesson.subject.length / 42),
      Math.ceil(lesson.counterpart.length / 30)
    );
    row.height = Math.max(24, linesNeeded * 16 + 8);

    const baseFill = dayGroupIdx % 2 === 1 ? SOFT_ALT_FILL : WHITE_FILL;
    const topBorder =
      isNewDay && idx > 0 ? DAY_DIVIDER_BORDER : THIN_BORDER;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.fill = baseFill;
      cell.border = buildCellBorders(topBorder);
      cell.font = BODY_DEFAULT_FONT;
      cell.alignment = {
        vertical: 'middle',
        horizontal: 'left',
        wrapText: true,
      };

      if (colNumber === 1) {
        cell.font = BODY_BOLD_DARK_FONT;
      } else if (colNumber === 2) {
        cell.font = BODY_TIME_FONT;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 3) {
        cell.font = BODY_BOLD_DARK_FONT;
      } else if (colNumber === 4 || colNumber === 5) {
        cell.font = BODY_MUTED_FONT;
      } else if (colNumber === 6) {
        cell.font = BODY_BOLD_DARK_FONT;
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 7) {
        cell.font = BODY_COUNTERPART_FONT;
      } else if (colNumber === 8) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (lesson.parity === 'blue') {
          cell.fill = BLUE_BADGE_FILL;
          cell.font = BLUE_BADGE_FONT;
        } else if (lesson.parity === 'red') {
          cell.fill = RED_BADGE_FILL;
          cell.font = RED_BADGE_FONT;
        } else {
          cell.font = BODY_MUTED_FONT;
        }
      }
    });
  });

  return ws;
}

export function buildExamsWorksheet(
  wb: ExcelJS.Workbook,
  bundle: ExportScheduleBundle
): ExcelJS.Worksheet | null {
  if (bundle.exams.length === 0) return null;

  const wsExams = wb.addWorksheet('Сессия', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  wsExams.columns = [
    { key: 'date', width: 14 },
    { key: 'time', width: 10 },
    { key: 'subject', width: 48 },
    { key: 'type', width: 16 },
    { key: 'room', width: 16 },
    { key: 'counterpart', width: 34 },
  ];

  wsExams.mergeCells('A1:F1');
  wsExams.getRow(1).height = 5;
  wsExams.getCell('A1').fill = CRIMSON_FILL;

  wsExams.mergeCells('A2:F2');
  wsExams.getRow(2).height = 28;
  const eTitle = wsExams.getCell('A2');
  eTitle.value = `Сессия и экзамены  ·  ${bundle.title}`;
  eTitle.font = EXAM_TITLE_FONT;
  eTitle.alignment = { vertical: 'middle', horizontal: 'left' };

  wsExams.mergeCells('A3:F3');
  wsExams.getRow(3).height = 18;
  const eSub = wsExams.getCell('A3');
  eSub.value = `${bundle.subtitle || 'ТГТУ'}   ·   Всего экзаменов: ${bundle.exams.length}`;
  eSub.font = SUBTITLE_FONT;

  wsExams.getRow(4).height = 8;

  const eHeaderRow = wsExams.getRow(5);
  eHeaderRow.height = 26;
  [
    'Дата',
    'Время',
    'Дисциплина',
    'Форма',
    'Аудитория',
    bundle.counterpartHeader,
  ].forEach((label, idx) => {
    const cell = eHeaderRow.getCell(idx + 1);
    cell.value = label;
    cell.fill = RED_BADGE_FILL;
    cell.font = EXAM_HEADER_FONT;
    cell.alignment = {
      vertical: 'middle',
      horizontal: idx === 0 || idx === 1 || idx === 4 ? 'center' : 'left',
    };
    cell.border = EXAM_HEADER_BORDER;
  });

  bundle.exams.forEach((exam, idx) => {
    const row = wsExams.addRow({
      date: exam.date,
      time: exam.time,
      subject: exam.subject,
      type: exam.examType,
      room: exam.room,
      counterpart: exam.counterpart,
    });

    const linesNeeded = Math.max(1, Math.ceil(exam.subject.length / 44));
    row.height = Math.max(25, linesNeeded * 16 + 8);
    const fill = idx % 2 === 1 ? SOFT_ALT_FILL : WHITE_FILL;

    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.fill = fill;
      cell.border = buildCellBorders(THIN_BORDER);
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          colNumber === 1 || colNumber === 2 || colNumber === 5
            ? 'center'
            : 'left',
        wrapText: true,
      };
      if (colNumber === 1 || colNumber === 3 || colNumber === 5) {
        cell.font = BODY_BOLD_DARK_FONT;
      } else if (colNumber === 4) {
        cell.font = EXAM_TYPE_FONT;
      } else if (colNumber === 6) {
        cell.font = EXAM_COUNTERPART_FONT;
      } else {
        cell.font = EXAM_BODY_FONT;
      }
    });
  });

  return wsExams;
}

/**
 * Generates a fully styled, color-coded Excel (.xlsx) workbook with:
 * - Crimson accent bar & editorial title header
 * - Frozen dark charcoal column headers + auto-filter
 * - Day-block visual separation (medium top borders + subtle alternating day tint)
 * - Color-coded Blue/Red week cells and dedicated styled Session/Exams sheet
 */
export async function generateStyledExcelBuffer(
  bundle: ExportScheduleBundle
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'TSTU Schedule Parser';
  wb.created = new Date();

  const weekLabel =
    bundle.weekParity === 'blue'
      ? 'Текущая неделя: Синяя'
      : bundle.weekParity === 'red'
        ? 'Текущая неделя: Красная'
        : 'Актуальное расписание';

  const generatedDate = new Date().toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  buildScheduleWorksheet(wb, bundle, weekLabel, generatedDate);
  buildExamsWorksheet(wb, bundle);

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
