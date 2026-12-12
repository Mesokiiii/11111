// # Стили и палитра Excel-книги
// # Назначение: задаёт переиспользуемые границы, заливки, шрифты ExcelJS и перевод чётности недели на русский язык.
// # Методы и экспорты: parityRu, buildCellBorders, THIN_BORDER, DAY_DIVIDER_BORDER, SCHEDULE_HEADER_BORDER, EXAM_HEADER_BORDER, DARK_HEADER_FILL, CRIMSON_FILL, SOFT_ALT_FILL, WHITE_FILL, BLUE_BADGE_FILL, RED_BADGE_FILL, SCHEDULE_TITLE_FONT, EXAM_TITLE_FONT, SUBTITLE_FONT, DARK_HEADER_FONT, EXAM_HEADER_FONT, BODY_DEFAULT_FONT, BODY_BOLD_DARK_FONT, BODY_TIME_FONT, BODY_MUTED_FONT, BODY_COUNTERPART_FONT, BLUE_BADGE_FONT, RED_BADGE_FONT, EXAM_BODY_FONT, EXAM_TYPE_FONT, EXAM_COUNTERPART_FONT

import type ExcelJS from 'exceljs';

export function parityRu(parity: 'every' | 'blue' | 'red'): string {
  if (parity === 'blue') return 'Синяя';
  if (parity === 'red') return 'Красная';
  return 'Обе недели';
}

// Borders
export const THIN_BORDER: Partial<ExcelJS.Border> = {
  style: 'thin',
  color: { argb: 'FFE4E4E7' },
};

export const DAY_DIVIDER_BORDER: Partial<ExcelJS.Border> = {
  style: 'medium',
  color: { argb: 'FFA1A1AA' },
};

export const SCHEDULE_HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FF18181B' } },
  bottom: { style: 'medium', color: { argb: 'FFEA2845' } },
  left: { style: 'thin', color: { argb: 'FF27272A' } },
  right: { style: 'thin', color: { argb: 'FF27272A' } },
};

export const EXAM_HEADER_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin', color: { argb: 'FFFDA4AF' } },
  bottom: { style: 'medium', color: { argb: 'FFEA2845' } },
  left: THIN_BORDER,
  right: THIN_BORDER,
};

export function buildCellBorders(
  topBorder: Partial<ExcelJS.Border> = THIN_BORDER
): Partial<ExcelJS.Borders> {
  return {
    top: topBorder,
    bottom: THIN_BORDER,
    left: THIN_BORDER,
    right: THIN_BORDER,
  };
}

// Fills
export const DARK_HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF18181B' },
};

export const CRIMSON_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEA2845' },
};

export const SOFT_ALT_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8F8FA' },
};

export const WHITE_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFFFFF' },
};

export const BLUE_BADGE_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFEFF6FF' },
};

export const RED_BADGE_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFF1F2' },
};

// Fonts
export const SCHEDULE_TITLE_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 16,
  bold: true,
  color: { argb: 'FF09090B' },
};

export const EXAM_TITLE_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 15,
  bold: true,
  color: { argb: 'FF09090B' },
};

export const SUBTITLE_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  color: { argb: 'FF52525B' },
};

export const DARK_HEADER_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: true,
  color: { argb: 'FFFFFFFF' },
};

export const EXAM_HEADER_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: true,
  color: { argb: 'FF9F1239' },
};

export const BODY_DEFAULT_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  color: { argb: 'FF18181B' },
};

export const BODY_BOLD_DARK_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: true,
  color: { argb: 'FF09090B' },
};

export const BODY_TIME_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: true,
  color: { argb: 'FF27272A' },
};

export const BODY_MUTED_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 9.5,
  color: { argb: 'FF52525B' },
};

export const BODY_COUNTERPART_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 9.5,
  color: { argb: 'FF3F3F46' },
};

export const BLUE_BADGE_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: true,
  color: { argb: 'FF1D4ED8' },
};

export const RED_BADGE_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: true,
  color: { argb: 'FFBE123C' },
};

export const EXAM_BODY_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: false,
  color: { argb: 'FF09090B' },
};

export const EXAM_TYPE_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: false,
  color: { argb: 'FFBE123C' },
};

export const EXAM_COUNTERPART_FONT: Partial<ExcelJS.Font> = {
  name: 'Calibri',
  size: 10,
  bold: false,
  color: { argb: 'FF3F3F46' },
};
