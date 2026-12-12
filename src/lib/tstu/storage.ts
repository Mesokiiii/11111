// # Локальное хранилище избранных и недавних расписаний
// # Назначение: сохраняет, валидирует и синхронизирует в localStorage закреплённое расписание и историю последних просмотров групп и преподавателей.
// # Методы и экспорты: SavedScheduleRef, refsEqual, getPinnedRef, setPinnedRef, getRecentRefs, pushRecentRef, removeRecentRef, clearRecentRefs

export type SavedScheduleRef =
  | {
      type: 'group';
      id: string;
      label: string;
      subtitle?: string;
    }
  | {
      type: 'teacher';
      name: string;
      label: string;
      subtitle?: string;
    };

const PINNED_KEY = 'tstu_schedule_pinned_v1';
const RECENT_KEY = 'tstu_schedule_recent_v1';
const MAX_RECENT = 5;

function isValidRef(value: unknown): value is SavedScheduleRef {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.type === 'group') {
    return typeof candidate.id === 'string' && typeof candidate.label === 'string';
  }
  if (candidate.type === 'teacher') {
    return (
      typeof candidate.name === 'string' && typeof candidate.label === 'string'
    );
  }
  return false;
}

export function refsEqual(
  a: SavedScheduleRef | null,
  b: SavedScheduleRef | null
): boolean {
  if (!a || !b || a.type !== b.type) return false;
  if (a.type === 'group' && b.type === 'group') return a.id === b.id;
  if (a.type === 'teacher' && b.type === 'teacher') return a.name === b.name;
  return false;
}

export function getPinnedRef(): SavedScheduleRef | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PINNED_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isValidRef(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function setPinnedRef(ref: SavedScheduleRef | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!ref) {
      window.localStorage.removeItem(PINNED_KEY);
    } else {
      window.localStorage.setItem(PINNED_KEY, JSON.stringify(ref));
    }
  } catch {
    // Ignore storage quota or private mode errors.
  }
}

export function getRecentRefs(): SavedScheduleRef[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRef).slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function pushRecentRef(ref: SavedScheduleRef): SavedScheduleRef[] {
  const current = getRecentRefs();
  const next = [ref, ...current.filter((item) => !refsEqual(item, ref))].slice(
    0,
    MAX_RECENT
  );

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
  }

  return next;
}

export function removeRecentRef(ref: SavedScheduleRef): SavedScheduleRef[] {
  const next = getRecentRefs().filter((item) => !refsEqual(item, ref));
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
  }
  return next;
}

export function clearRecentRefs(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECENT_KEY);
  } catch {
    // Ignore storage errors.
  }
}
