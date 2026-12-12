'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Bookmark,
  BookmarkMinus,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { exportToIcsFile } from '@/lib/tstu/export';
import type { ExportScheduleBundle } from '@/lib/tstu/ics';
import {
  clearRecentRefs,
  getPinnedRef,
  getRecentRefs,
  pushRecentRef,
  refsEqual,
  removeRecentRef,
  setPinnedRef,
  type SavedScheduleRef,
} from '@/lib/tstu/storage';
import { TimetableView } from './TimetableView';
import type {
  GroupSchedulePayload,
  ScheduleGroup,
  ScheduleGroupsPayload,
  TeacherSchedulePayload,
  TeachersIndexPayload,
  TeacherSummary,
  WeekParity,
} from '@/lib/tstu/types';

interface ScheduleTableProps {
  initialData: ScheduleGroupsPayload | null;
  initialError?: string | null;
}

type DirectoryTab = 'groups' | 'teachers';

const DEGREE_OPTIONS = [
  { code: 'ALL', short: 'Все', label: 'Все уровни' },
  { code: 'Б', short: 'Б', label: 'Бакалавриат' },
  { code: 'М', short: 'М', label: 'Магистратура' },
  { code: 'С', short: 'С', label: 'Специалитет' },
  { code: 'А', short: 'А', label: 'Аспирантура' },
  { code: 'СПО', short: 'СПО', label: 'Среднее проф. образование' },
] as const;

const DEGREE_NAME: Record<string, string> = {
  Б: 'Бакалавриат',
  М: 'Магистратура',
  С: 'Специалитет',
  А: 'Аспирантура',
  СПО: 'СПО',
};

const WEEK_STATUS_META: Record<
  WeekParity,
  { label: string; dotClass: string; textClass: string }
> = {
  blue: {
    label: 'Синяя неделя',
    dotClass: 'bg-[#60a5fa]',
    textClass: 'text-white',
  },
  red: {
    label: 'Красная неделя',
    dotClass: 'bg-[#ea2845]',
    textClass: 'text-white',
  },
  unknown: {
    label: 'Неделя не указана',
    dotClass: 'bg-[#9b9a9a]',
    textClass: 'text-[#9b9a9a]',
  },
};

const PAGE_SIZE_OPTIONS = [20, 50, 0] as const;

function buildPageNumbers(
  current: number,
  total: number
): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }
  if (end < total - 1) pages.push('ellipsis');
  pages.push(total);
  return pages;
}

function normalizeQuery(value: string): string {
  return value.toLowerCase().replace(/[.]/g, '').replace(/\s+/g, ' ').trim();
}

function syncUrl(
  params: { group?: string; teacher?: string } | null,
  replace = false
) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.delete('group');
  url.searchParams.delete('teacher');

  if (params?.group) {
    url.searchParams.set('group', params.group);
  } else if (params?.teacher) {
    url.searchParams.set('teacher', params.teacher);
  }

  const nextUrl = `${url.pathname}${url.search}`;
  if (replace) {
    window.history.replaceState(null, '', nextUrl);
  } else {
    window.history.pushState(null, '', nextUrl);
  }
}

interface ExportMenuProps {
  bundle: ExportScheduleBundle | null;
  icsFeedPath: string;
  pdfDownloadPath: string;
  xlsxDownloadPath: string;
  disabled?: boolean;
}

function ExportMenu({
  bundle,
  icsFeedPath,
  pdfDownloadPath,
  xlsxDownloadPath,
  disabled = false,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [copiedFeed, setCopiedFeed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function handleCopyIcsFeed() {
    if (typeof window === 'undefined') return;
    const absoluteUrl = `${window.location.origin}${icsFeedPath}`;
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      setCopiedFeed(true);
      window.setTimeout(() => {
        setCopiedFeed(false);
        setOpen(false);
      }, 1200);
    } catch {
      setOpen(false);
    }
  }

  return (
    <div ref={ref} className="relative inline-flex">
      <ActionTooltip text="Экспорт в Excel (.xlsx), PDF (A4) или Radicale / CalDAV (.ics)">
        <button
          type="button"
          disabled={disabled || !bundle}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-white/20 bg-black/50 px-3.5 text-[12px] text-white/90 transition-colors hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Экспорт</span>
          <ChevronDown
            className={`h-3.5 w-3.5 text-white/60 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      </ActionTooltip>

      {open && bundle && (
        <div
          role="menu"
          className="dropdown-popover absolute top-[calc(100%+8px)] right-0 z-50 w-[248px] overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] p-1 text-[13px] shadow-[0_16px_40px_rgba(0,0,0,0.65)]"
        >
          <a
            href={xlsxDownloadPath}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-white/90 transition-colors hover:bg-[#1e1c1c] hover:text-white"
          >
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#10b981]" />
            <div>
              <div className="font-medium leading-tight">Excel (.xlsx)</div>
              <div className="text-[11px] text-[#9b9a9a]">
                Оформленные цвета, границы и лист сессии
              </div>
            </div>
          </a>

          <a
            href={pdfDownloadPath}
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-white/90 transition-colors hover:bg-[#1e1c1c] hover:text-white"
          >
            <FileText className="h-4 w-4 shrink-0 text-[#ea2845]" />
            <div>
              <div className="font-medium leading-tight">Скачать PDF (.pdf)</div>
              <div className="text-[11px] text-[#9b9a9a]">
                Векторный A4-документ с кириллицей
              </div>
            </div>
          </a>

          <div className="my-1 border-t border-white/10" />

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              exportToIcsFile(bundle);
              setOpen(false);
            }}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-white/90 transition-colors hover:bg-[#1e1c1c] hover:text-white"
          >
            <CalendarPlus className="h-4 w-4 shrink-0 text-[#ea2845]" />
            <div>
              <div className="font-medium leading-tight">
                Radicale / iCal (.ics)
              </div>
              <div className="text-[11px] text-[#9b9a9a]">
                Синяя/Красная (INTERVAL=2) + экзамены
              </div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={handleCopyIcsFeed}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-white/90 transition-colors hover:bg-[#1e1c1c] hover:text-white"
          >
            {copiedFeed ? (
              <Check className="h-4 w-4 shrink-0 text-[#ea2845]" />
            ) : (
              <Link2 className="h-4 w-4 shrink-0 text-[#9b9a9a]" />
            )}
            <div>
              <div className="font-medium leading-tight">
                {copiedFeed ? 'Ссылка скопирована' : 'URL-подписка для Radicale'}
              </div>
              <div className="text-[11px] text-[#9b9a9a]">
                Живой фид text/calendar (CalDAV)
              </div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
}

interface ActionTooltipProps {
  text: string;
  align?: 'center' | 'right';
  children: React.ReactNode;
}

function ActionTooltip({
  text,
  align = 'center',
  children,
}: ActionTooltipProps) {
  return (
    <div className="group/act relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={`dropdown-popover pointer-events-none absolute top-[calc(100%+8px)] z-40 w-max max-w-[240px] -translate-y-1 rounded-[var(--radius-item)] border border-[#373535] bg-[#181818] px-2.5 py-1.5 text-left text-[11px] leading-snug text-white opacity-0 shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition-all duration-150 group-hover/act:translate-y-0 group-hover/act:opacity-100 ${
          align === 'right' ? 'right-0' : 'left-1/2 -translate-x-1/2'
        }`}
      >
        {text}
      </span>
    </div>
  );
}

interface FacultyDropdownProps {
  faculties: string[];
  value: string;
  onChange: (value: string) => void;
}

function FacultyDropdown({ faculties, value, onChange }: FacultyDropdownProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const activeLabel =
    value === 'ALL' ? `Все факультеты (${faculties.length})` : value;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-control)] border bg-[#050303] px-3.5 text-left text-[13px] transition-colors ${
          open
            ? 'border-white/40 text-white'
            : 'border-[#373535] text-white/90 hover:border-white/25'
        }`}
      >
        <span className="truncate">{activeLabel}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#9b9a9a] transition-transform duration-200 ${
            open ? 'rotate-180 text-white' : ''
          }`}
        />
      </button>

      {open && (
        <div className="dropdown-popover absolute right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] shadow-[0_16px_40px_rgba(0,0,0,0.65)]">
          <div
            role="listbox"
            aria-label="Выбор факультета"
            className="max-h-[320px] overflow-y-auto p-1"
          >
            <button
              type="button"
              role="option"
              aria-selected={value === 'ALL'}
              onClick={() => {
                onChange('ALL');
                setOpen(false);
              }}
              className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-item)] px-3 py-2 text-left text-[13px] transition-colors ${
                value === 'ALL'
                  ? 'bg-[#1e1c1c] text-white'
                  : 'text-[#9b9a9a] hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              <span className="truncate">
                Все факультеты ({faculties.length})
              </span>
              {value === 'ALL' && (
                <Check className="h-3.5 w-3.5 shrink-0 text-[#ea2845]" />
              )}
            </button>

            <div className="my-1 border-t border-white/10" />

            {faculties.map((faculty) => {
              const selected = value === faculty;
              return (
                <button
                  key={faculty}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(faculty);
                    setOpen(false);
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-item)] px-3 py-2 text-left text-[13px] transition-colors ${
                    selected
                      ? 'bg-[#1e1c1c] text-white'
                      : 'text-[#9b9a9a] hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  <span className="truncate">{faculty}</span>
                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#ea2845]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function ScheduleTable({
  initialData,
  initialError = null,
}: ScheduleTableProps) {
  const [directoryTab, setDirectoryTab] = useState<DirectoryTab>('groups');
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    ref: SavedScheduleRef;
    source: 'pinned' | 'recent';
  } | null>(null);

  useEffect(() => {
    if (!contextMenu) return;

    const close = () => setContextMenu(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };

    window.addEventListener('mousedown', close);
    window.addEventListener('scroll', close, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('scroll', close);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [contextMenu]);

  function openChipContextMenu(
    event: React.MouseEvent,
    ref: SavedScheduleRef,
    source: 'pinned' | 'recent'
  ) {
    event.preventDefault();
    const menuWidth = 216;
    const menuHeight = 190;
    const x = Math.min(event.clientX, window.innerWidth - menuWidth - 12);
    const y = Math.min(event.clientY, window.innerHeight - menuHeight - 12);
    setContextMenu({ x: Math.max(12, x), y: Math.max(12, y), ref, source });
  }

  async function copyRefLink(ref: SavedScheduleRef) {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('group');
    url.searchParams.delete('teacher');
    if (ref.type === 'group') {
      url.searchParams.set('group', ref.id);
    } else {
      url.searchParams.set('teacher', ref.name);
    }
    try {
      await navigator.clipboard.writeText(url.toString());
    } catch {
      // Clipboard API unavailable.
    }
  }

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 360);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Persisted pinned & recent refs
  const [pinnedRef, setPinnedRefState] = useState<SavedScheduleRef | null>(null);
  const [recentRefs, setRecentRefs] = useState<SavedScheduleRef[]>([]);

  // Groups directory state
  const [data, setData] = useState<ScheduleGroupsPayload | null>(initialData);
  const [error, setError] = useState<string | null>(initialError);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [query, setQuery] = useState('');
  const [selectedFaculty, setSelectedFaculty] = useState('ALL');
  const [selectedDegree, setSelectedDegree] = useState('ALL');
  const [pageSize, setPageSize] = useState<number>(20);
  const [page, setPage] = useState(1);

  // Active group schedule
  const [activeGroup, setActiveGroup] = useState<ScheduleGroup | null>(null);
  const [groupSchedule, setGroupSchedule] =
    useState<GroupSchedulePayload | null>(null);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  // Teachers directory & active teacher schedule
  const [teachersData, setTeachersData] = useState<TeachersIndexPayload | null>(
    null
  );
  const [teachersLoading, setTeachersLoading] = useState(false);
  const [teachersError, setTeachersError] = useState<string | null>(null);

  const [activeTeacher, setActiveTeacher] = useState<TeacherSummary | null>(
    null
  );
  const [teacherSchedule, setTeacherSchedule] =
    useState<TeacherSchedulePayload | null>(null);
  const [teacherScheduleLoading, setTeacherScheduleLoading] = useState(false);
  const [teacherScheduleError, setTeacherScheduleError] = useState<
    string | null
  >(null);

  const schedulePanelRef = useRef<HTMLDivElement>(null);

  const scrollToTopOfSchedule = useCallback(() => {
    requestAnimationFrame(() => {
      schedulePanelRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  }, []);

  const loadTeachersIndex = useCallback(async (forceRefresh = false) => {
    setTeachersLoading(true);
    setTeachersError(null);
    try {
      const url = forceRefresh
        ? '/api/schedule/teachers?refresh=1'
        : '/api/schedule/teachers';
      const response = await fetch(url, { cache: 'no-store' });
      const payload = (await response.json()) as TeachersIndexPayload & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? `HTTP ${response.status}`);
      }
      setTeachersData(payload);
    } catch (err) {
      setTeachersError(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить список преподавателей'
      );
    } finally {
      setTeachersLoading(false);
    }
  }, []);

  const openGroup = useCallback(
    async (
      group: ScheduleGroup,
      options: { updateUrl?: boolean; replaceUrl?: boolean; scroll?: boolean } = {}
    ) => {
      const { updateUrl = true, replaceUrl = false, scroll = true } = options;

      setNotice(null);
      setActiveTeacher(null);
      setTeacherSchedule(null);
      setTeacherScheduleError(null);

      setActiveGroup(group);
      setGroupSchedule(null);
      setScheduleError(null);
      setScheduleLoading(true);

      const ref: SavedScheduleRef = {
        type: 'group',
        id: group.id,
        label: group.name,
        subtitle: group.faculty,
      };
      setRecentRefs(pushRecentRef(ref));

      if (updateUrl) {
        syncUrl({ group: group.id }, replaceUrl);
      }
      if (scroll) {
        scrollToTopOfSchedule();
      }

      try {
        const response = await fetch(
          `/api/schedule?groupId=${encodeURIComponent(group.id)}`
        );
        const payload = (await response.json()) as GroupSchedulePayload & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? `HTTP ${response.status}`);
        }
        setGroupSchedule(payload);
      } catch (err) {
        setScheduleError(
          err instanceof Error
            ? err.message
            : 'Не удалось загрузить расписание группы'
        );
      } finally {
        setScheduleLoading(false);
      }
    },
    [scrollToTopOfSchedule]
  );

  const openTeacher = useCallback(
    async (
      teacherName: string,
      options: { updateUrl?: boolean; replaceUrl?: boolean; scroll?: boolean } = {}
    ) => {
      const { updateUrl = true, replaceUrl = false, scroll = true } = options;

      setNotice(null);
      setActiveGroup(null);
      setGroupSchedule(null);
      setScheduleError(null);

      setTeacherSchedule(null);
      setTeacherScheduleError(null);
      setTeacherScheduleLoading(true);

      setActiveTeacher({
        name: teacherName,
        shortName: teacherName,
        faculties: [],
        groupsCount: 0,
        lessonsCount: 0,
        examsCount: 0,
      });

      if (updateUrl) {
        syncUrl({ teacher: teacherName }, replaceUrl);
      }
      if (scroll) {
        scrollToTopOfSchedule();
      }

      try {
        const response = await fetch(
          `/api/schedule/teachers?name=${encodeURIComponent(teacherName)}`
        );
        const payload = (await response.json()) as TeacherSchedulePayload & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? `HTTP ${response.status}`);
        }
        setTeacherSchedule(payload);
        setActiveTeacher({
          name: payload.name,
          shortName: payload.shortName,
          faculties: payload.faculties,
          groupsCount: 0,
          lessonsCount: payload.lessons.length,
          examsCount: payload.exams.length,
        });

        const ref: SavedScheduleRef = {
          type: 'teacher',
          name: payload.name,
          label: payload.shortName,
          subtitle: payload.faculties[0],
        };
        setRecentRefs(pushRecentRef(ref));
      } catch (err) {
        setTeacherScheduleError(
          err instanceof Error
            ? err.message
            : 'Не удалось загрузить расписание преподавателя'
        );
      } finally {
        setTeacherScheduleLoading(false);
      }
    },
    [scrollToTopOfSchedule]
  );

  const openCatalog = useCallback(
    (tab?: DirectoryTab, updateUrl = true) => {
      setActiveGroup(null);
      setGroupSchedule(null);
      setScheduleError(null);
      setActiveTeacher(null);
      setTeacherSchedule(null);
      setTeacherScheduleError(null);

      if (tab) {
        setDirectoryTab(tab);
        if (tab === 'teachers' && !teachersData && !teachersLoading) {
          void loadTeachersIndex(false);
        }
      }

      if (updateUrl) {
        syncUrl(null);
      }
    },
    [teachersData, teachersLoading, loadTeachersIndex]
  );

  const openSavedRef = useCallback(
    (ref: SavedScheduleRef) => {
      if (ref.type === 'group') {
        const found = data?.groups.find((g) => g.id === ref.id);
        if (found) {
          void openGroup(found);
        } else {
          setNotice(
            `Группа «${ref.label}» (ID ${ref.id}) больше не найдена в актуальном расписании ТГТУ.`
          );
          if (refsEqual(pinnedRef, ref)) {
            setPinnedRef(null);
            setPinnedRefState(null);
          }
          openCatalog('groups');
        }
      } else {
        void openTeacher(ref.name);
      }
    },
    [data, pinnedRef, openGroup, openTeacher, openCatalog]
  );

  const openGroupByName = useCallback(
    (groupName: string) => {
      const found = data?.groups.find((g) => g.name === groupName.trim());
      if (found) {
        void openGroup(found);
      } else {
        setNotice(`Группа «${groupName}» не найдена в списке.`);
      }
    },
    [data, openGroup]
  );

  // Initial state resolution: URL (?group / ?teacher) > Pinned > Catalog
  useEffect(() => {
    const storedPinned = getPinnedRef();
    const storedRecent = getRecentRefs();
    setPinnedRefState(storedPinned);
    setRecentRefs(storedRecent);

    const resolveFromLocation = (allowPinnedFallback: boolean) => {
      const params = new URLSearchParams(window.location.search);
      const urlGroupId = params.get('group');
      const urlTeacher = params.get('teacher');

      if (urlGroupId) {
        const found = data?.groups.find((g) => g.id === urlGroupId.trim());
        if (found) {
          void openGroup(found, { updateUrl: false, scroll: false });
        } else {
          setNotice(
            `Группа с ID ${urlGroupId} не найдена в актуальном расписании ТГТУ.`
          );
          openCatalog('groups', false);
        }
        return;
      }

      if (urlTeacher) {
        void openTeacher(urlTeacher, { updateUrl: false, scroll: false });
        return;
      }

      if (allowPinnedFallback && storedPinned) {
        if (storedPinned.type === 'group') {
          const found = data?.groups.find((g) => g.id === storedPinned.id);
          if (found) {
            void openGroup(found, {
              updateUrl: true,
              replaceUrl: true,
              scroll: false,
            });
          } else {
            setPinnedRef(null);
            setPinnedRefState(null);
            setNotice(
              `Закреплённая группа «${storedPinned.label}» больше не найдена в актуальном расписании.`
            );
          }
        } else {
          void openTeacher(storedPinned.name, {
            updateUrl: true,
            replaceUrl: true,
            scroll: false,
          });
        }
      } else if (!allowPinnedFallback) {
        openCatalog(undefined, false);
      }
    };

    resolveFromLocation(true);

    const handlePopState = () => resolveFromLocation(false);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
    // Run once on initial mount with initialData
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentRef: SavedScheduleRef | null = useMemo(() => {
    if (activeGroup) {
      return {
        type: 'group',
        id: activeGroup.id,
        label: activeGroup.name,
        subtitle: activeGroup.faculty,
      };
    }
    if (activeTeacher) {
      return {
        type: 'teacher',
        name: activeTeacher.name,
        label: activeTeacher.shortName,
        subtitle: activeTeacher.faculties[0],
      };
    }
    return null;
  }, [activeGroup, activeTeacher]);

  const isCurrentPinned = refsEqual(currentRef, pinnedRef);
  const isViewingSchedule = Boolean(activeGroup || activeTeacher);

  function handleTogglePin() {
    if (!currentRef) return;
    if (isCurrentPinned) {
      setPinnedRef(null);
      setPinnedRefState(null);
    } else {
      setPinnedRef(currentRef);
      setPinnedRefState(currentRef);
    }
  }

  async function handleCopyLink() {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard API unavailable.
    }
  }

  function handleDirectoryTabChange(nextTab: DirectoryTab) {
    setDirectoryTab(nextTab);
    setQuery('');
    setPage(1);
    if (nextTab === 'teachers' && !teachersData && !teachersLoading) {
      void loadTeachersIndex(false);
    }
  }

  const filteredGroups = useMemo(() => {
    if (!data) return [];
    const normalizedQuery = query.trim().toLowerCase();

    return data.groups.filter((group) => {
      if (selectedFaculty !== 'ALL' && group.faculty !== selectedFaculty) {
        return false;
      }
      if (selectedDegree !== 'ALL' && group.degreeCode !== selectedDegree) {
        return false;
      }
      if (!normalizedQuery) return true;

      return (
        group.name.toLowerCase().includes(normalizedQuery) ||
        group.faculty.toLowerCase().includes(normalizedQuery) ||
        group.programCode.toLowerCase().includes(normalizedQuery) ||
        group.id.includes(normalizedQuery)
      );
    });
  }, [data, query, selectedFaculty, selectedDegree]);

  const filteredTeachers = useMemo(() => {
    if (!teachersData) return [];
    const normalized = normalizeQuery(query);

    return teachersData.teachers.filter((teacher) => {
      if (
        selectedFaculty !== 'ALL' &&
        !teacher.faculties.includes(selectedFaculty)
      ) {
        return false;
      }
      if (!normalized) return true;

      return (
        normalizeQuery(teacher.name).includes(normalized) ||
        normalizeQuery(teacher.shortName).includes(normalized) ||
        teacher.faculties.some((f) => normalizeQuery(f).includes(normalized))
      );
    });
  }, [teachersData, query, selectedFaculty]);

  const activeTotalCount =
    directoryTab === 'groups'
      ? filteredGroups.length
      : filteredTeachers.length;

  const totalPages =
    pageSize === 0 ? 1 : Math.max(1, Math.ceil(activeTotalCount / pageSize));
  const safePage = Math.min(page, totalPages);

  const visibleGroups = useMemo(() => {
    if (pageSize === 0) return filteredGroups;
    const start = (safePage - 1) * pageSize;
    return filteredGroups.slice(start, start + pageSize);
  }, [filteredGroups, pageSize, safePage]);

  const visibleTeachers = useMemo(() => {
    if (pageSize === 0) return filteredTeachers;
    const start = (safePage - 1) * pageSize;
    return filteredTeachers.slice(start, start + pageSize);
  }, [filteredTeachers, pageSize, safePage]);

  const pageNumbers = useMemo(
    () => buildPageNumbers(safePage, totalPages),
    [safePage, totalPages]
  );

  const rangeStart =
    activeTotalCount === 0
      ? 0
      : pageSize === 0
        ? 1
        : (safePage - 1) * pageSize + 1;
  const rangeEnd =
    pageSize === 0
      ? activeTotalCount
      : Math.min(safePage * pageSize, activeTotalCount);

  async function handleRefresh() {
    if (activeGroup) {
      await openGroup(activeGroup, { updateUrl: false, scroll: false });
      return;
    }
    if (activeTeacher) {
      await openTeacher(activeTeacher.name, { updateUrl: false, scroll: false });
      return;
    }
    if (directoryTab === 'teachers') {
      await loadTeachersIndex(true);
      return;
    }

    setIsRefreshing(true);
    setError(null);
    try {
      const response = await fetch('/api/schedule', { cache: 'no-store' });
      const payload = (await response.json()) as ScheduleGroupsPayload & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? `HTTP ${response.status}`);
      }
      setData(payload);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обновить данные');
    } finally {
      setIsRefreshing(false);
    }
  }

  const weekParity: WeekParity = data?.weekParity ?? 'unknown';
  const weekMeta = WEEK_STATUS_META[weekParity];

  const nonPinnedRecents = useMemo(
    () => recentRefs.filter((item) => !refsEqual(item, pinnedRef)),
    [recentRefs, pinnedRef]
  );

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-12 sm:px-8">
      {/* Page Header */}
      <div className="mb-8 flex flex-col justify-between gap-6 border-b border-white/15 pb-8 lg:flex-row lg:items-end">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="text-[13px] font-medium text-[#9b9a9a]">
              Тверской ГТУ
            </p>
            {data && (
              <>
                <span className="text-white/20">·</span>
                <span className="inline-flex items-center gap-2 text-[13px]">
                  <span
                    className={`h-2 w-2 rounded-full ${weekMeta.dotClass}`}
                  />
                  <span className={weekMeta.textClass}>{weekMeta.label}</span>
                </span>
              </>
            )}
          </div>

          <h1 className="mt-3 font-display text-3xl font-medium leading-[1.1] tracking-[0px] text-white md:text-[44px]">
            Расписание ТГТУ
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isViewingSchedule && (
            <div className="inline-flex h-10 rounded-[var(--radius-control)] border border-[#373535] bg-[#0b0b0b] p-1">
              <button
                type="button"
                onClick={() => handleDirectoryTabChange('groups')}
                className={`cursor-pointer rounded-[var(--radius-item)] px-3.5 text-[13px] font-medium transition-colors ${
                  directoryTab === 'groups'
                    ? 'bg-[#1e1c1c] text-white'
                    : 'text-[#9b9a9a] hover:text-white'
                }`}
              >
                Группы
              </button>
              <button
                type="button"
                onClick={() => handleDirectoryTabChange('teachers')}
                className={`cursor-pointer rounded-[var(--radius-item)] px-3.5 text-[13px] font-medium transition-colors ${
                  directoryTab === 'teachers'
                    ? 'bg-[#1e1c1c] text-white'
                    : 'text-[#9b9a9a] hover:text-white'
                }`}
              >
                Преподаватели
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleRefresh}
            disabled={
              isRefreshing ||
              teachersLoading ||
              scheduleLoading ||
              teacherScheduleLoading
            }
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] bg-white px-4 font-display text-[13px] font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${
                isRefreshing ||
                teachersLoading ||
                scheduleLoading ||
                teacherScheduleLoading
                  ? 'animate-spin'
                  : ''
              }`}
            />
            <span>Обновить</span>
          </button>
        </div>
      </div>

      {/* Quick Access Bar: Pinned + Recent + Back to Catalog */}
      {(pinnedRef || nonPinnedRecents.length > 0 || isViewingSchedule) && (
        <div className="mb-6 flex flex-wrap items-center gap-2 text-[13px]">
          {isViewingSchedule && (
            <button
              type="button"
              onClick={() => openCatalog(activeTeacher ? 'teachers' : 'groups')}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[#373535] bg-[#0b0b0b] px-3 text-white transition-colors hover:bg-[#1e1c1c]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Все группы</span>
            </button>
          )}

          {pinnedRef && (
            <button
              type="button"
              onClick={() => openSavedRef(pinnedRef)}
              onContextMenu={(e) => openChipContextMenu(e, pinnedRef, 'pinned')}
              className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border px-3 transition-colors ${
                refsEqual(currentRef, pinnedRef)
                  ? 'border-[#ea2845]/50 bg-[#1e1c1c] font-medium text-white'
                  : 'border-[#373535] bg-[#0b0b0b] text-white/90 hover:bg-[#1e1c1c]'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5 fill-[#ea2845] text-[#ea2845]" />
              <span>{pinnedRef.label}</span>
            </button>
          )}

          {nonPinnedRecents.length > 0 && (
            <>
              <span className="ml-1 inline-flex items-center gap-1 text-[12px] text-[#9b9a9a]">
                <Clock className="h-3.5 w-3.5" />
              </span>
              {nonPinnedRecents.map((item) => {
                const isActive = refsEqual(currentRef, item);
                const key =
                  item.type === 'group' ? `g-${item.id}` : `t-${item.name}`;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => openSavedRef(item)}
                    onContextMenu={(e) => openChipContextMenu(e, item, 'recent')}
                    className={`inline-flex h-9 cursor-pointer items-center rounded-[var(--radius-control)] border px-3 text-[13px] transition-colors ${
                      isActive
                        ? 'border-white/30 bg-[#1e1c1c] font-medium text-white'
                        : 'border-[#373535] bg-[#0b0b0b] text-[#9b9a9a] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}

      {/* Dismissible Notice (e.g. stale ID from URL or storage) */}
      {notice && (
        <div className="mb-6 flex items-center justify-between gap-4 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] px-4 py-3 text-[13px] text-white">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Скрыть уведомление"
            className="cursor-pointer p-1 text-[#9b9a9a] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Focused Timetable View (Group or Teacher) */}
      <div ref={schedulePanelRef} className="scroll-mt-6">
        {activeGroup && (
          <div className="mb-10 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
            <div className="relative border-b border-white/15 px-6 py-6">
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-[var(--radius-frame)]">
                <div className="garnet-sweep absolute inset-0 opacity-35" />
              </div>
              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[12px] font-medium text-white/70">
                    Группа · ID {activeGroup.id}
                  </p>
                  <h2 className="mt-1.5 font-display text-[26px] font-medium leading-tight text-white">
                    {activeGroup.name}
                  </h2>
                  <p className="mt-1 text-[13px] text-white/75">
                    {activeGroup.faculty}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ActionTooltip
                    text={
                      isCurrentPinned
                        ? 'Открепить и вернуться к общему каталогу при входе'
                        : 'Открывать эту группу сразу при заходе на сайт'
                    }
                  >
                    <button
                      type="button"
                      onClick={handleTogglePin}
                      className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3.5 text-[12px] font-medium transition-colors ${
                        isCurrentPinned
                          ? 'border-[#ea2845]/50 bg-black/70 text-white'
                          : 'border-white/20 bg-black/50 text-white/90 hover:bg-black/80'
                      }`}
                    >
                      <Bookmark
                        className={`h-3.5 w-3.5 ${
                          isCurrentPinned
                            ? 'fill-[#ea2845] text-[#ea2845]'
                            : 'text-white/80'
                        }`}
                      />
                      <span>
                        {isCurrentPinned ? 'Закреплено' : 'Закрепить'}
                      </span>
                    </button>
                  </ActionTooltip>

                  <ActionTooltip text="Скопировать прямую ссылку на расписание этой группы">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-white/20 bg-black/50 px-3.5 text-[12px] text-white/90 transition-colors hover:bg-black/80"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#ea2845]" />
                          <span>Скопировано</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Ссылка</span>
                        </>
                      )}
                    </button>
                  </ActionTooltip>

                  <ExportMenu
                    disabled={scheduleLoading || !groupSchedule}
                    icsFeedPath={`/api/schedule/ics?groupId=${encodeURIComponent(activeGroup.id)}`}
                    pdfDownloadPath={`/api/schedule/pdf?groupId=${encodeURIComponent(activeGroup.id)}`}
                    xlsxDownloadPath={`/api/schedule/xlsx?groupId=${encodeURIComponent(activeGroup.id)}`}
                    bundle={
                      groupSchedule
                        ? {
                            title: activeGroup.name,
                            subtitle: activeGroup.faculty,
                            weekParity: groupSchedule.weekParity,
                            counterpartHeader: 'Преподаватель',
                            lessons: groupSchedule.lessons.map((l) => ({
                              day: l.day,
                              time: l.time,
                              subject: l.subject,
                              lessonType: l.lessonType,
                              subgroup: l.subgroup,
                              room: l.room,
                              counterpart: l.teacher,
                              parity: l.parity,
                            })),
                            exams: groupSchedule.exams.map((e) => ({
                              date: e.date,
                              time: e.time,
                              subject: e.subject,
                              examType: e.examType,
                              room: e.room,
                              counterpart: e.teacher,
                            })),
                          }
                        : null
                    }
                  />

                  <ActionTooltip
                    text="Открыть оригинальную страницу на портале ТГТУ"
                    align="right"
                  >
                    <a
                      href={activeGroup.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-white/20 bg-black/50 px-3.5 text-[12px] text-white/90 transition-colors hover:bg-black/80"
                    >
                      <span>Источник</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </a>
                  </ActionTooltip>
                </div>
              </div>
            </div>

            <div>
              {scheduleLoading && (
                <div className="flex items-center justify-center gap-3 py-16 text-[13px] text-[#9b9a9a]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#ea2845]" />
                  <span>Загрузка расписания...</span>
                </div>
              )}

              {scheduleError && (
                <div className="p-6 text-[13px] text-white">
                  <span className="mr-2 text-[#ea2845]">[Ошибка]</span>
                  {scheduleError}
                </div>
              )}

              {!scheduleLoading && !scheduleError && groupSchedule && (
                <TimetableView
                  exams={groupSchedule.exams.map((exam) => ({
                    date: exam.date,
                    time: exam.time,
                    subject: exam.subject,
                    examType: exam.examType,
                    room: exam.room,
                    secondaryItems:
                      exam.teacher && exam.teacher !== '—' ? [exam.teacher] : [],
                    secondaryClickable: true,
                  }))}
                  lessons={groupSchedule.lessons.map((lesson) => ({
                    day: lesson.day,
                    time: lesson.time,
                    subject: lesson.subject,
                    lessonType: lesson.lessonType,
                    subgroup: lesson.subgroup,
                    room: lesson.room,
                    secondaryItems:
                      lesson.teacher && lesson.teacher !== '—'
                        ? [lesson.teacher]
                        : [],
                    secondaryClickable: true,
                    parity: lesson.parity,
                  }))}
                  currentWeekParity={weekParity}
                  emptyMessage="Для этой группы расписание на сайте ТГТУ пока не опубликовано."
                  onSecondaryClick={(teacherName) => {
                    void openTeacher(teacherName);
                  }}
                />
              )}
            </div>
          </div>
        )}

        {activeTeacher && (
          <div className="mb-10 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
            <div className="relative border-b border-white/15 px-6 py-6">
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-t-[var(--radius-frame)]">
                <div className="garnet-sweep absolute inset-0 opacity-35" />
              </div>
              <div className="relative flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-[12px] font-medium text-white/70">
                    Преподаватель · {activeTeacher.shortName}
                  </p>
                  <h2 className="mt-1.5 font-display text-[26px] font-medium leading-tight text-white">
                    {activeTeacher.name}
                  </h2>
                  {activeTeacher.faculties.length > 0 && (
                    <p className="mt-1 text-[13px] text-white/75">
                      {activeTeacher.faculties.join(' · ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <ActionTooltip
                    text={
                      isCurrentPinned
                        ? 'Открепить и вернуться к общему каталогу при входе'
                        : 'Открывать этого преподавателя сразу при заходе на сайт'
                    }
                  >
                    <button
                      type="button"
                      onClick={handleTogglePin}
                      className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3.5 text-[12px] font-medium transition-colors ${
                        isCurrentPinned
                          ? 'border-[#ea2845]/50 bg-black/70 text-white'
                          : 'border-white/20 bg-black/50 text-white/90 hover:bg-black/80'
                      }`}
                    >
                      <Bookmark
                        className={`h-3.5 w-3.5 ${
                          isCurrentPinned
                            ? 'fill-[#ea2845] text-[#ea2845]'
                            : 'text-white/80'
                        }`}
                      />
                      <span>
                        {isCurrentPinned ? 'Закреплено' : 'Закрепить'}
                      </span>
                    </button>
                  </ActionTooltip>

                  <ExportMenu
                    disabled={teacherScheduleLoading || !teacherSchedule}
                    icsFeedPath={`/api/schedule/ics?teacher=${encodeURIComponent(activeTeacher.name)}`}
                    pdfDownloadPath={`/api/schedule/pdf?teacher=${encodeURIComponent(activeTeacher.name)}`}
                    xlsxDownloadPath={`/api/schedule/xlsx?teacher=${encodeURIComponent(activeTeacher.name)}`}
                    bundle={
                      teacherSchedule
                        ? {
                            title: teacherSchedule.shortName,
                            subtitle: teacherSchedule.faculties.join(', '),
                            weekParity: teacherSchedule.weekParity,
                            counterpartHeader: 'Группы',
                            lessons: teacherSchedule.lessons.map((l) => ({
                              day: l.day,
                              time: l.time,
                              subject: l.subject,
                              lessonType: l.lessonType,
                              subgroup: l.subgroup,
                              room: l.room,
                              counterpart: l.groups.join(', '),
                              parity: l.parity,
                            })),
                            exams: teacherSchedule.exams.map((e) => ({
                              date: e.date,
                              time: e.time,
                              subject: e.subject,
                              examType: e.examType,
                              room: e.room,
                              counterpart: e.groups.join(', '),
                            })),
                          }
                        : null
                    }
                  />

                  <ActionTooltip
                    text="Скопировать прямую ссылку на расписание преподавателя"
                    align="right"
                  >
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-white/20 bg-black/50 px-3.5 text-[12px] text-white/90 transition-colors hover:bg-black/80"
                    >
                      {copiedLink ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#ea2845]" />
                          <span>Скопировано</span>
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Ссылка</span>
                        </>
                      )}
                    </button>
                  </ActionTooltip>
                </div>
              </div>
            </div>

            <div>
              {teacherScheduleLoading && (
                <div className="flex flex-col items-center justify-center gap-2 py-16 text-[13px] text-[#9b9a9a]">
                  <Loader2 className="h-4 w-4 animate-spin text-[#ea2845]" />
                  <span>Загрузка расписания преподавателя...</span>
                </div>
              )}

              {teacherScheduleError && (
                <div className="p-6 text-[13px] text-white">
                  <span className="mr-2 text-[#ea2845]">[Ошибка]</span>
                  {teacherScheduleError}
                </div>
              )}

              {!teacherScheduleLoading &&
                !teacherScheduleError &&
                teacherSchedule && (
                  <TimetableView
                    exams={teacherSchedule.exams.map((exam) => ({
                      date: exam.date,
                      time: exam.time,
                      subject: exam.subject,
                      examType: exam.examType,
                      room: exam.room,
                      secondaryItems: exam.groups,
                      secondaryClickable: true,
                    }))}
                    lessons={teacherSchedule.lessons.map((lesson) => ({
                      day: lesson.day,
                      time: lesson.time,
                      subject: lesson.subject,
                      lessonType: lesson.lessonType,
                      subgroup: lesson.subgroup,
                      room: lesson.room,
                      secondaryItems: lesson.groups,
                      secondaryClickable: true,
                      parity: lesson.parity,
                    }))}
                    currentWeekParity={weekParity}
                    emptyMessage="Для этого преподавателя занятий не найдено."
                    onSecondaryClick={openGroupByName}
                  />
                )}
            </div>
          </div>
        )}
      </div>

      {/* Directory View (Shown when no specific group/teacher is open) */}
      {!isViewingSchedule && (
        <>
          {directoryTab === 'groups' && error && (
            <div className="mb-6 rounded-[var(--radius-frame)] border border-[#ea2845]/40 bg-[#0b0b0b] p-5 text-[14px] text-white">
              <span className="mr-2 text-[#ea2845]">[Ошибка]</span>
              {error}
            </div>
          )}

          {directoryTab === 'teachers' && teachersError && (
            <div className="mb-6 rounded-[var(--radius-frame)] border border-[#ea2845]/40 bg-[#0b0b0b] p-5 text-[14px] text-white">
              <span className="mr-2 text-[#ea2845]">[Ошибка]</span>
              {teachersError}
            </div>
          )}

          {/* Controls Bar */}
          <div className="mb-6 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
              <div
                className={`relative ${
                  directoryTab === 'groups' ? 'lg:col-span-4' : 'lg:col-span-7'
                }`}
              >
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9b9a9a]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={
                    directoryTab === 'groups'
                      ? 'Группа, направление или ID...'
                      : 'ФИО преподавателя, например: Пиджакова Л.М.'
                  }
                  className="h-11 w-full rounded-[var(--radius-control)] border border-[#373535] bg-[#050303] pr-10 pl-10 text-[14px] text-white placeholder:text-[#9b9a9a] focus:border-white/40 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setPage(1);
                    }}
                    aria-label="Очистить поиск"
                    className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1 text-[#9b9a9a] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div
                className={
                  directoryTab === 'groups' ? 'lg:col-span-4' : 'lg:col-span-5'
                }
              >
                <FacultyDropdown
                  faculties={data?.faculties ?? []}
                  value={selectedFaculty}
                  onChange={(next) => {
                    setSelectedFaculty(next);
                    setPage(1);
                  }}
                />
              </div>

              {directoryTab === 'groups' && (
                <div className="lg:col-span-4">
                  <div className="flex h-11 items-stretch rounded-[var(--radius-control)] border border-[#373535] bg-[#050303] p-1">
                    {DEGREE_OPTIONS.map((opt, idx) => {
                      const active = selectedDegree === opt.code;
                      const isLast = idx === DEGREE_OPTIONS.length - 1;
                      return (
                        <div
                          key={opt.code}
                          className="group/tip relative flex flex-1"
                        >
                          <button
                            type="button"
                            aria-label={opt.label}
                            onClick={() => {
                              setSelectedDegree(opt.code);
                              setPage(1);
                            }}
                            className={`w-full cursor-pointer rounded-[var(--radius-item)] px-2 text-[12px] font-medium whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-[#1e1c1c] text-white'
                                : 'text-[#9b9a9a] hover:text-white'
                            }`}
                          >
                            {opt.short}
                          </button>
                          <span
                            role="tooltip"
                            className={`pointer-events-none absolute bottom-[calc(100%+8px)] z-30 translate-y-1 whitespace-nowrap rounded-[var(--radius-item)] border border-[#373535] bg-[#181818] px-2.5 py-1 text-[11px] text-white opacity-0 shadow-[0_8px_24px_rgba(0,0,0,0.6)] transition-all duration-150 group-hover/tip:translate-y-0 group-hover/tip:opacity-100 ${
                              isLast ? 'right-0' : 'left-1/2 -translate-x-1/2'
                            }`}
                          >
                            {opt.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[12px] text-[#9b9a9a]">
              <span className="tabular-nums">
                {directoryTab === 'groups' ? (
                  <>
                    Найдено групп:{' '}
                    <span className="text-white">{filteredGroups.length}</span>{' '}
                    из {data?.totalGroups ?? 0}
                  </>
                ) : (
                  <>
                    Преподавателей:{' '}
                    <span className="text-white">
                      {filteredTeachers.length}
                    </span>{' '}
                    из {teachersData?.totalTeachers ?? 0}
                  </>
                )}
              </span>
              {(directoryTab === 'groups'
                ? data?.fetchedAt
                : teachersData?.fetchedAt) && (
                <span className="tabular-nums">
                  Обновлено в{' '}
                  {new Date(
                    (directoryTab === 'groups'
                      ? data?.fetchedAt
                      : teachersData?.fetchedAt) as string
                  ).toLocaleTimeString('ru-RU', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              )}
            </div>
          </div>

          {/* Directory Table */}
          <div className="overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
            {directoryTab === 'teachers' && teachersLoading && !teachersData ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
                <Loader2 className="h-5 w-5 animate-spin text-[#ea2845]" />
                <p className="text-[14px] text-white">
                  Индексируем преподавателей по расписанию ТГТУ...
                </p>
                <p className="max-w-md text-[12px] text-[#9b9a9a]">
                  Первый сбор занимает ~20–30 секунд, затем индекс кешируется на
                  сервере и открывается мгновенно.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                {directoryTab === 'groups' ? (
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-white/15 bg-[#181818] text-[12px] font-medium text-[#9b9a9a]">
                        <th className="px-6 py-3.5 font-medium">Группа</th>
                        <th className="px-4 py-3.5 font-medium">Уровень</th>
                        <th className="px-4 py-3.5 font-medium">Направление</th>
                        <th className="px-4 py-3.5 font-medium">Год</th>
                        <th className="px-4 py-3.5 font-medium">Факультет</th>
                        <th className="w-12 px-6 py-3.5 font-medium" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 text-[14px]">
                      {visibleGroups.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-6 py-14 text-center text-[#9b9a9a]"
                          >
                            По заданным критериям группы не найдены.
                          </td>
                        </tr>
                      ) : (
                        visibleGroups.map((group) => {
                          const isPinned =
                            pinnedRef?.type === 'group' &&
                            pinnedRef.id === group.id;
                          return (
                            <tr
                              key={group.id}
                              onClick={() => void openGroup(group)}
                              className="group cursor-pointer transition-colors hover:bg-white/[0.025]"
                            >
                              <td className="px-6 py-3.5 whitespace-nowrap font-display text-[15px] font-medium text-white">
                                <span className="inline-flex items-center gap-2">
                                  {group.name}
                                  {isPinned && (
                                    <Bookmark className="h-3.5 w-3.5 fill-[#ea2845] text-[#ea2845]" />
                                  )}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap text-[13px] text-[#9b9a9a]">
                                {DEGREE_NAME[group.degreeCode] ??
                                  group.degreeCode}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap text-[13px] text-white/90">
                                {group.programCode}
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap text-[13px] tabular-nums text-[#9b9a9a]">
                                {group.year}
                              </td>
                              <td className="max-w-[340px] truncate px-4 py-3.5 text-[13px] text-[#9b9a9a]">
                                {group.faculty}
                              </td>
                              <td className="px-6 py-3.5 text-right whitespace-nowrap">
                                <ChevronRight className="inline-block h-4 w-4 text-[#9b9a9a]/60 transition-all group-hover:translate-x-0.5 group-hover:text-white" />
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-white/15 bg-[#181818] text-[12px] font-medium text-[#9b9a9a]">
                        <th className="px-6 py-3.5 font-medium">
                          Преподаватель
                        </th>
                        <th className="px-4 py-3.5 font-medium">Кратко</th>
                        <th className="px-4 py-3.5 font-medium">Факультеты</th>
                        <th className="px-4 py-3.5 text-right font-medium">
                          Групп
                        </th>
                        <th className="px-4 py-3.5 text-right font-medium">
                          Пар
                        </th>
                        <th className="px-4 py-3.5 text-right font-medium">
                          Экзаменов
                        </th>
                        <th className="w-12 px-6 py-3.5 font-medium" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 text-[14px]">
                      {visibleTeachers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-6 py-14 text-center text-[#9b9a9a]"
                          >
                            Преподаватели по заданному запросу не найдены.
                          </td>
                        </tr>
                      ) : (
                        visibleTeachers.map((teacher) => {
                          const isPinned =
                            pinnedRef?.type === 'teacher' &&
                            pinnedRef.name === teacher.name;
                          return (
                            <tr
                              key={teacher.name}
                              onClick={() => void openTeacher(teacher.name)}
                              className="group cursor-pointer transition-colors hover:bg-white/[0.025]"
                            >
                              <td className="px-6 py-3.5 whitespace-nowrap font-display text-[15px] font-medium text-white">
                                <span className="inline-flex items-center gap-2">
                                  {teacher.name}
                                  {isPinned && (
                                    <Bookmark className="h-3.5 w-3.5 fill-[#ea2845] text-[#ea2845]" />
                                  )}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 whitespace-nowrap text-[13px] text-[#9b9a9a]">
                                {teacher.shortName}
                              </td>
                              <td className="max-w-[320px] truncate px-4 py-3.5 text-[13px] text-[#9b9a9a]">
                                {teacher.faculties.join(', ')}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap text-[13px] tabular-nums text-[#9b9a9a]">
                                {teacher.groupsCount}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap text-[13px] tabular-nums text-white">
                                {teacher.lessonsCount}
                              </td>
                              <td className="px-4 py-3.5 text-right whitespace-nowrap text-[13px] tabular-nums text-[#9b9a9a]">
                                {teacher.examsCount > 0 ? (
                                  <span className="text-[#ea2845]">
                                    {teacher.examsCount}
                                  </span>
                                ) : (
                                  '0'
                                )}
                              </td>
                              <td className="px-6 py-3.5 text-right whitespace-nowrap">
                                <ChevronRight className="inline-block h-4 w-4 text-[#9b9a9a]/60 transition-all group-hover:translate-x-0.5 group-hover:text-white" />
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>

          {/* Floating Pagination Dock */}
          {activeTotalCount > 0 && (
            <div className="pointer-events-none sticky bottom-5 z-30 mt-6 flex justify-center">
              <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-4 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]/85 px-4 py-2 text-[13px] text-[#9b9a9a] shadow-[0_16px_48px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:gap-5 sm:px-5">
                <div className="flex items-center gap-3">
                  <span className="text-[12px] tabular-nums">
                    {rangeStart}–{rangeEnd} из{' '}
                    <span className="text-white">{activeTotalCount}</span>
                  </span>
                  <div className="inline-flex rounded-[var(--radius-control)] border border-white/10 bg-black/50 p-0.5 text-[12px]">
                    {PAGE_SIZE_OPTIONS.map((size) => {
                      const active = pageSize === size;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => {
                            setPageSize(size);
                            setPage(1);
                          }}
                          className={`cursor-pointer rounded-[var(--radius-item)] px-2.5 py-1 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
                            active
                              ? 'bg-[#1e1c1c] text-white'
                              : 'text-[#9b9a9a] hover:text-white'
                          }`}
                        >
                          {size === 0 ? 'Все' : size}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {totalPages > 1 && (
                  <>
                    <span className="hidden h-4 w-px bg-white/15 sm:block" />
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Предыдущая страница"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-item)] text-[#9b9a9a] transition-colors hover:bg-[#1e1c1c] hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      {pageNumbers.map((item, idx) =>
                        item === 'ellipsis' ? (
                          <span
                            key={`ellipsis-${idx}`}
                            className="px-1.5 text-[#9b9a9a]/60 select-none"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setPage(item)}
                            className={`inline-flex h-8 min-w-8 cursor-pointer items-center justify-center rounded-[var(--radius-item)] px-2 text-[13px] tabular-nums transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 ${
                              item === safePage
                                ? 'bg-white font-medium text-black'
                                : 'text-[#9b9a9a] hover:bg-[#1e1c1c] hover:text-white'
                            }`}
                          >
                            {item}
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        aria-label="Следующая страница"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius-item)] text-[#9b9a9a] transition-colors hover:bg-[#1e1c1c] hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </>
                )}

                {showScrollTop && (
                  <>
                    <span className="h-4 w-px bg-white/15" />
                    <button
                      type="button"
                      onClick={scrollToTop}
                      aria-label="Наверх"
                      className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[var(--radius-item)] px-2.5 text-[12px] text-[#9b9a9a] transition-colors hover:bg-[#1e1c1c] hover:text-white focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Наверх</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Subtle Scroll-to-Top button when viewing a long timetable */}
      {isViewingSchedule && showScrollTop && (
        <button
          type="button"
          onClick={scrollToTop}
          aria-label="Наверх"
          className="dropdown-popover fixed right-5 bottom-5 z-30 inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]/85 px-3.5 text-[12px] text-white shadow-[0_12px_32px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-colors hover:bg-[#1e1c1c] focus:outline-none focus-visible:ring-1 focus-visible:ring-white/40"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          <span>Наверх</span>
        </button>
      )}

      {/* Right-click Context Menu for Pinned & Recent chips */}
      {contextMenu && (
        <div
          role="menu"
          onMouseDown={(e) => e.stopPropagation()}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className="dropdown-popover fixed z-50 w-[216px] overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] p-1 text-[13px] shadow-[0_16px_40px_rgba(0,0,0,0.65)]"
        >
          <div className="truncate border-b border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-[#9b9a9a]">
            {contextMenu.ref.label}
          </div>

          <div className="py-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                openSavedRef(contextMenu.ref);
                setContextMenu(null);
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-white/90 transition-colors hover:bg-[#1e1c1c] hover:text-white"
            >
              <ExternalLink className="h-3.5 w-3.5 text-[#9b9a9a]" />
              <span>Открыть</span>
            </button>

            {contextMenu.source === 'recent' && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPinnedRef(contextMenu.ref);
                  setPinnedRefState(contextMenu.ref);
                  setContextMenu(null);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-white/90 transition-colors hover:bg-[#1e1c1c] hover:text-white"
              >
                <Bookmark className="h-3.5 w-3.5 text-[#9b9a9a]" />
                <span>Закрепить</span>
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                void copyRefLink(contextMenu.ref);
                setContextMenu(null);
              }}
              className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-white/90 transition-colors hover:bg-[#1e1c1c] hover:text-white"
            >
              <Link2 className="h-3.5 w-3.5 text-[#9b9a9a]" />
              <span>Скопировать ссылку</span>
            </button>
          </div>

          <div className="border-t border-white/10 pt-1">
            {contextMenu.source === 'pinned' ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setPinnedRef(null);
                  setPinnedRefState(null);
                  setContextMenu(null);
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-[#ea2845] transition-colors hover:bg-[#1e1c1c]"
              >
                <BookmarkMinus className="h-3.5 w-3.5" />
                <span>Открепить</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setRecentRefs(removeRecentRef(contextMenu.ref));
                    setContextMenu(null);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-white/90 transition-colors hover:bg-[#1e1c1c] hover:text-white"
                >
                  <X className="h-3.5 w-3.5 text-[#9b9a9a]" />
                  <span>Убрать из недавних</span>
                </button>

                {nonPinnedRecents.length > 1 && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      clearRecentRefs();
                      setRecentRefs([]);
                      setContextMenu(null);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-[#ea2845] transition-colors hover:bg-[#1e1c1c]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Очистить недавние</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
