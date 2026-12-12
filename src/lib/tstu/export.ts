// # Клиентская выгрузка календаря (.ics)
// # Назначение: формирует iCalendar-файл в браузере и инициирует скачивание .ics с очисткой имени файла.
// # Методы и экспорты: exportToIcsFile

import { buildIcsCalendar, type ExportScheduleBundle } from './ics';

function sanitizeFileName(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '_').trim();
}

/** Downloads an RFC 5545 .ics calendar file compatible with Radicale, Apple, and Google Calendar. */
export function exportToIcsFile(bundle: ExportScheduleBundle): void {
  const icsContent = buildIcsCalendar(bundle);
  const blob = new Blob([icsContent], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TSTU_${sanitizeFileName(bundle.title)}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
