// # Точка входа парсеров HTML ТвГТУ
// # Назначение: реэкспортирует утилиты разбора HTML, парсер списка групп и парсер таблицы расписания из подмодулей `./parser/*`.
// # Методы и экспорты: реэкспорт всех экспортов из ./parser/html, ./parser/groups, ./parser/schedule

export * from './parser/html';
export * from './parser/groups';
export * from './parser/schedule';
