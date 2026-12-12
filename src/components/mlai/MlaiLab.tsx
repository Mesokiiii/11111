'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Loader2,
  Lock,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Unlock,
  Users,
} from 'lucide-react';
import {
  BELL_SLOTS,
  DEFAULT_WEIGHTS,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  WEIGHT_PRESETS,
  evaluateExamSession,
  evaluateWeekLessons,
  extractBuildingCode,
  filterLessonsForWeek,
  getSlotIndex,
  type ObjectiveWeights,
  type OptimizationConstraints,
} from '@/lib/mlai/metrics';
import type { GroupTeacherConstraints } from '@/lib/tstu/teachers';
import {
  runSimulatedAnnealing,
  type ConvergencePoint,
  type OptimizationResult,
} from '@/lib/mlai/optimizer';
import {
  computeParetoFrontier,
  runAlgorithmArena,
  type AlgorithmBenchmarkEntry,
  type ParetoPoint,
} from '@/lib/mlai/algorithms';
import type {
  GroupSchedulePayload,
  ScheduleGroup,
  ScheduleGroupsPayload,
  ScheduleLesson,
} from '@/lib/tstu/types';
import { CampusAnalytics } from './CampusAnalytics';
import { MathFormula } from '@/components/ui/MathFormula';

interface MlaiLabProps {
  initialGroups: ScheduleGroupsPayload | null;
}

type ConcreteParity = 'blue' | 'red';
type MatrixMode = 'before' | 'after';
type ScienceTab = 'convergence' | 'arena' | 'pareto';

const ARENA_COLORS: Record<AlgorithmBenchmarkEntry['id'], string> = {
  sa: '#ea2845',
  tabu: '#60a5fa',
  ga: '#f59e0b',
};

function ArenaComparisonChart({
  entries,
}: {
  entries: AlgorithmBenchmarkEntry[];
}) {
  if (entries.length === 0) return null;

  const width = 620;
  const height = 210;
  const pad = { top: 16, right: 16, bottom: 26, left: 42 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const maxVal = Math.max(
    ...entries.map((e) => e.result.beforeJointLoss),
    1
  ) * 1.1;

  const toX = (progress: number) => pad.left + progress * innerW;
  const toY = (val: number) =>
    pad.top + innerH - (Math.min(val, maxVal) / maxVal) * innerH;

  const yTicks = [0, maxVal / 2, maxVal];

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[210px] w-full min-w-[440px]"
        role="img"
        aria-label="Сравнение сходимости SA, Tabu Search и Genetic Algorithm"
      >
        {yTicks.map((val, idx) => {
          const y = toY(val);
          return (
            <g key={idx}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.1}
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fill="currentColor"
                fillOpacity={0.55}
                fontSize="11"
              >
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {entries.map((entry) => {
          const hist = entry.result.history;
          if (hist.length < 2) return null;
          const maxStep = hist[hist.length - 1].step || 1;
          const d = hist
            .map(
              (p, i) =>
                `${i === 0 ? 'M' : 'L'}${toX(p.step / maxStep).toFixed(1)},${toY(p.bestLoss).toFixed(1)}`
            )
            .join(' ');
          return (
            <path
              key={entry.id}
              d={d}
              fill="none"
              stroke={ARENA_COLORS[entry.id]}
              strokeWidth={2}
              strokeLinejoin="round"
            />
          );
        })}

        {[0, 50, 100].map((pct) => (
          <text
            key={pct}
            x={toX(pct / 100)}
            y={height - 6}
            textAnchor="middle"
            fill="currentColor"
            fillOpacity={0.55}
            fontSize="11"
          >
            {pct}% итераций
          </text>
        ))}
      </svg>
    </div>
  );
}

function ParetoChart({
  points,
  activeMu,
  onSelect,
}: {
  points: ParetoPoint[];
  activeMu: number | null;
  onSelect: (p: ParetoPoint) => void;
}) {
  if (points.length === 0) return null;

  const width = 560;
  const height = 220;
  const pad = { top: 20, right: 24, bottom: 34, left: 48 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const minX = Math.max(0, Math.min(...points.map((p) => p.studentScore)) - 8);
  const maxX = Math.min(100, Math.max(...points.map((p) => p.studentScore)) + 5);
  const minY = Math.max(0, Math.min(...points.map((p) => p.teacherScore)) - 8);
  const maxY = Math.min(100, Math.max(...points.map((p) => p.teacherScore)) + 5);

  const rangeX = Math.max(maxX - minX, 10);
  const rangeY = Math.max(maxY - minY, 10);

  const toX = (val: number) => pad.left + ((val - minX) / rangeX) * innerW;
  const toY = (val: number) =>
    pad.top + innerH - ((val - minY) / rangeY) * innerH;

  const linePath = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'}${toX(p.studentScore).toFixed(1)},${toY(p.teacherScore).toFixed(1)}`
    )
    .join(' ');

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[220px] w-full min-w-[420px]"
        role="img"
        aria-label="Фронт Парето: Студенты vs Преподаватели"
      >
        {[minY, minY + rangeY / 2, maxY].map((v, i) => (
          <g key={i}>
            <line
              x1={pad.left}
              y1={toY(v)}
              x2={width - pad.right}
              y2={toY(v)}
              stroke="currentColor"
              strokeOpacity={0.1}
              strokeDasharray="3 3"
            />
            <text
              x={pad.left - 8}
              y={toY(v) + 4}
              textAnchor="end"
              fill="currentColor"
              fillOpacity={0.55}
              fontSize="11"
            >
              {v.toFixed(0)}%
            </text>
          </g>
        ))}

        {points.length > 1 && (
          <path
            d={linePath}
            fill="none"
            stroke="#ea2845"
            strokeOpacity={0.6}
            strokeWidth={1.75}
            strokeDasharray="4 3"
          />
        )}

        {points.map((p) => {
          const cx = toX(p.studentScore);
          const cy = toY(p.teacherScore);
          const selected = activeMu === p.mu;
          return (
            <g
              key={p.mu}
              onClick={() => onSelect(p)}
              className="cursor-pointer"
            >
              <circle
                cx={cx}
                cy={cy}
                r={selected ? 7 : 5}
                fill={selected ? '#ea2845' : '#ffffff'}
                stroke="#ea2845"
                strokeWidth={2}
              />
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                fill="currentColor"
                fillOpacity={0.85}
                fontSize="10"
              >
                μ={p.mu} ({p.studentScore.toFixed(0)}/{p.teacherScore.toFixed(0)})
              </text>
            </g>
          );
        })}

        <text
          x={pad.left + innerW / 2}
          y={height - 6}
          textAnchor="middle"
          fill="currentColor"
          fillOpacity={0.6}
          fontSize="11"
        >
          Комфорт студентов E
          <tspan baselineShift="sub" fontSize="8">
            stud
          </tspan>{' '}
          (%) →
        </text>
      </svg>
    </div>
  );
}

const BUILDING_TONE: Record<string, string> = {
  Вц: 'border-[#60a5fa]/40 text-[#60a5fa]',
  ХТ: 'border-[#ea2845]/45 text-[#ea2845]',
  Уч: 'border-[#f59e0b]/45 text-[#f59e0b]',
  Ц: 'border-[#10b981]/45 text-[#10b981]',
  М: 'border-[#a855f7]/45 text-[#a855f7]',
  Л: 'border-white/30 text-white/80',
};

const WEIGHT_FIELDS: Array<{
  key: keyof ObjectiveWeights;
  symbol: string;
  label: string;
}> = [
  { key: 'gaps', symbol: 'w₁', label: 'Окна между парами' },
  { key: 'transits', symbol: 'w₂', label: 'Переходы между корпусами' },
  { key: 'imbalance', symbol: 'w₃', label: 'Дисбаланс по дням (σ²)' },
  { key: 'overload', symbol: 'w₄', label: 'Перегрузка (> 3 пар/день)' },
  { key: 'circadian', symbol: 'w₅', label: 'Ранние 08:30 / вечерние' },
  { key: 'stability', symbol: 'w₆', label: 'Штраф за число переносов' },
  { key: 'teacherComfort', symbol: 'w₇', label: 'Психология и комфорт преп.' },
];

const LOSS_BAR_ITEMS = [
  { key: 'transits', label: 'Переходы корпусов', color: 'bg-[#ea2845]' },
  { key: 'teacherComfort', label: 'Комфорт преп.', color: 'bg-[#a855f7]' },
  { key: 'gaps', label: 'Окна', color: 'bg-[#f59e0b]' },
  { key: 'overload', label: 'Перегрузка дня', color: 'bg-[#60a5fa]' },
  { key: 'imbalance', label: 'Дисбаланс дней', color: 'bg-white/70' },
  { key: 'circadian', label: 'Циркадный', color: 'bg-white/30' },
] as const;

function ConvergenceChart({ history }: { history: ConvergencePoint[] }) {
  if (history.length < 2) return null;

  const width = 620;
  const height = 200;
  const pad = { top: 16, right: 16, bottom: 26, left: 42 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const maxStep = history[history.length - 1].step || 1;
  const initialLoss = history[0].bestLoss;
  const maxVal = Math.max(initialLoss * 1.18, 1);
  const minVal = 0;

  const clampY = (val: number) => Math.min(val, maxVal);
  const toX = (step: number) => pad.left + (step / maxStep) * innerW;
  const toY = (val: number) =>
    pad.top + innerH - ((clampY(val) - minVal) / (maxVal - minVal)) * innerH;

  const currentPath = history
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'}${toX(p.step).toFixed(1)},${toY(p.currentLoss).toFixed(1)}`
    )
    .join(' ');

  const bestPath = history
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'}${toX(p.step).toFixed(1)},${toY(p.bestLoss).toFixed(1)}`
    )
    .join(' ');

  const bestArea = `${bestPath} L${toX(maxStep).toFixed(1)},${toY(0).toFixed(1)} L${toX(0).toFixed(1)},${toY(0).toFixed(1)} Z`;

  const yTicks = [0, maxVal / 2, maxVal];

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[200px] w-full min-w-[440px]"
        role="img"
        aria-label="Сходимость целевой функции J(S)"
      >
        {yTicks.map((val, idx) => {
          const y = toY(val);
          return (
            <g key={idx}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="currentColor"
                strokeOpacity={0.1}
                strokeDasharray="3 3"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fill="currentColor"
                fillOpacity={0.55}
                fontSize="11"
              >
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}

        <path d={bestArea} fill="#ea2845" fillOpacity={0.08} />
        <path
          d={currentPath}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.3}
          strokeWidth={1.15}
        />
        <path
          d={bestPath}
          fill="none"
          stroke="#ea2845"
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {[0, Math.round(maxStep / 2), maxStep].map((step) => (
          <text
            key={step}
            x={toX(step)}
            y={height - 6}
            textAnchor="middle"
            fill="currentColor"
            fillOpacity={0.55}
            fontSize="11"
          >
            t = {step}
          </text>
        ))}
      </svg>
    </div>
  );
}

interface WeekMatrixProps {
  lessons: ScheduleLesson[];
  movedKeys?: Set<string>;
  blockedDays: Set<string>;
  lockedKeys: Set<string>;
  sharedStreamKeys: Set<string>;
  interactiveLock?: boolean;
  onToggleLock?: (key: string) => void;
}

function WeekMatrix({
  lessons,
  movedKeys,
  blockedDays,
  lockedKeys,
  sharedStreamKeys,
  interactiveLock = false,
  onToggleLock,
}: WeekMatrixProps) {
  const slotsToShow = useMemo(() => {
    let maxSlot = 4; // at least 08:30..15:45
    for (const lesson of lessons) {
      const idx = getSlotIndex(lesson.time);
      if (idx > maxSlot) maxSlot = idx;
    }
    return BELL_SLOTS.slice(0, Math.min(maxSlot + 1, BELL_SLOTS.length));
  }, [lessons]);

  const cellMap = useMemo(() => {
    const map = new Map<string, ScheduleLesson[]>();
    for (const lesson of lessons) {
      const slotTime = BELL_SLOTS[getSlotIndex(lesson.time)] ?? lesson.time;
      const key = `${lesson.day}|${slotTime}`;
      const existing = map.get(key);
      if (existing) {
        existing.push(lesson);
      } else {
        map.set(key, [lesson]);
      }
    }
    return map;
  }, [lessons]);

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[780px] border-collapse text-left">
        <thead>
          <tr className="border-b border-white/15 bg-[#181818] text-[12px] font-medium text-[#9b9a9a]">
            <th className="w-[68px] px-3 py-2.5 font-medium">Время</th>
            {WEEKDAYS.map((day) => {
              const isBlocked = blockedDays.has(day);
              return (
                <th
                  key={day}
                  className={`w-[15.5%] border-l border-white/10 px-3 py-2.5 font-medium ${
                    isBlocked ? 'bg-white/[0.02]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span>
                      <span className="hidden xl:inline">{day}</span>
                      <span className="xl:hidden">{WEEKDAYS_SHORT[day]}</span>
                    </span>
                    {isBlocked && (
                      <span className="text-[10px] font-medium text-[#ea2845]">
                        ВУЦ / блок
                      </span>
                    )}
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {slotsToShow.map((time) => (
            <tr key={time}>
              <td className="px-3 py-2.5 align-top text-[12px] tabular-nums text-[#9b9a9a]">
                {time}
              </td>
              {WEEKDAYS.map((day) => {
                const key = `${day}|${time}`;
                const items = cellMap.get(key) ?? [];
                const isBlocked = blockedDays.has(day);
                  return (
                    <td
                      key={key}
                      className={`border-l border-white/10 p-2 align-top ${
                        items.some((l) =>
                          movedKeys?.has(`${day}|${time}|${l.parity}`)
                        )
                          ? 'bg-[#ea2845]/[0.07]'
                          : isBlocked
                            ? 'bg-white/[0.015]'
                            : ''
                      }`}
                    >
                      {items.length === 0 ? (
                        <div className="h-[52px]" />
                      ) : (
                        <div className="space-y-1.5">
                          {items.slice(0, 1).map((lesson, idx) => {
                            const unitKey = `${day}|${time}|${lesson.parity}`;
                            const isMoved = movedKeys?.has(unitKey) ?? false;
                            const isLocked = lockedKeys.has(unitKey);
                            const isSharedStream =
                              sharedStreamKeys.has(unitKey);
                            const bld = extractBuildingCode(lesson.room);
                            const tone =
                              BUILDING_TONE[bld] ??
                              'border-white/25 text-white/80';
                            return (
                              <div
                                key={idx}
                                onClick={() => {
                                  if (interactiveLock && onToggleLock) {
                                    onToggleLock(unitKey);
                                  }
                                }}
                                className={`rounded-[var(--radius-item)] border p-2 text-[11px] leading-snug transition-colors ${
                                  interactiveLock
                                    ? 'cursor-pointer hover:border-white/30'
                                    : ''
                                } ${
                                  isMoved
                                    ? 'border-[#ea2845]/55 bg-[#0b0b0b]'
                                    : isLocked
                                      ? 'border-white/30 bg-[#181818]/70'
                                      : 'border-white/10 bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span
                                    className={`rounded-[2px] border px-1 py-0.5 text-[10px] font-medium leading-none ${tone}`}
                                  >
                                    {bld}
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <span className="truncate text-[10px] tabular-nums text-[#9b9a9a]">
                                      {lesson.room}
                                    </span>
                                    {isLocked && (
                                      <Lock className="h-3 w-3 shrink-0 text-white/80" />
                                    )}
                                  </div>
                                </div>
                                <div
                                  title={lesson.subject}
                                  className="mt-1.5 line-clamp-2 font-medium text-white"
                                >
                                  {lesson.subject}
                                </div>
                                <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                                  <span
                                    className={
                                      lesson.parity === 'blue'
                                        ? 'text-[#60a5fa]'
                                        : lesson.parity === 'red'
                                          ? 'text-[#ea2845]'
                                          : 'text-[#9b9a9a]'
                                    }
                                  >
                                    {lesson.parity === 'blue'
                                      ? 'Только синяя'
                                      : lesson.parity === 'red'
                                        ? 'Только красная'
                                        : 'Обе недели'}
                                  </span>
                                  {isMoved && (
                                    <span className="font-medium text-[#ea2845]">
                                      Перенесено
                                    </span>
                                  )}
                                  {!isMoved && isSharedStream && isLocked && (
                                    <span className="text-[#9b9a9a]">
                                      Поток
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </td>
                  );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MlaiLab({ initialGroups }: MlaiLabProps) {
  const groups = useMemo(() => initialGroups?.groups ?? [], [initialGroups]);

  const defaultGroup = useMemo(() => {
    return (
      groups.find((g) => g.name === 'Б.ПИН.ИИ.25.16') ??
      groups.find((g) => g.name === 'Б.БСТ.ИДМ.23.10') ??
      groups[0] ??
      null
    );
  }, [groups]);

  const defaultParity: ConcreteParity =
    initialGroups?.weekParity === 'red' ? 'red' : 'blue';

  const [labView, setLabView] = useState<'group' | 'campus'>('group');
  const [selectedGroup, setSelectedGroup] = useState<ScheduleGroup | null>(
    defaultGroup
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const pickerRef = useRef<HTMLDivElement>(null);

  const [schedule, setSchedule] = useState<GroupSchedulePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [parity, setParity] = useState<ConcreteParity>(defaultParity);
  const [activePreset, setActivePreset] = useState<string>('balanced');
  const [weights, setWeights] = useState<ObjectiveWeights>(DEFAULT_WEIGHTS);
  const [showSliders, setShowSliders] = useState(false);
  const [matrixMode, setMatrixMode] = useState<MatrixMode>('before');
  const [scienceTab, setScienceTab] = useState<ScienceTab>('convergence');
  const [optResult, setOptResult] = useState<OptimizationResult | null>(null);
  const [arenaEntries, setArenaEntries] = useState<AlgorithmBenchmarkEntry[]>(
    []
  );
  const [paretoPoints, setParetoPoints] = useState<ParetoPoint[]>([]);
  const [selectedParetoMu, setSelectedParetoMu] = useState<number | null>(null);

  // Domain constraints: ВУЦ blocked days, manual locks, per-teacher preferences, and real TSTU teacher busy map
  const [blockedDays, setBlockedDays] = useState<string[]>([]);
  const [manualLocks, setManualLocks] = useState<string[]>([]);
  const [lockSharedStreams, setLockSharedStreams] = useState(true);
  const [strictTeacherWorkdays, setStrictTeacherWorkdays] = useState(true);
  const [teacherBlockedDays, setTeacherBlockedDays] = useState<
    Record<string, string[]>
  >({});
  const [showTeacherPanel, setShowTeacherPanel] = useState(false);
  const [useTeacherConstraints, setUseTeacherConstraints] = useState(false);
  const [teacherConstraints, setTeacherConstraints] =
    useState<GroupTeacherConstraints | null>(null);
  const [teacherConstraintsLoading, setTeacherConstraintsLoading] =
    useState(false);
  const [teacherConstraintsError, setTeacherConstraintsError] = useState<
    string | null
  >(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setPickerOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const loadGroupSchedule = useCallback(async (group: ScheduleGroup) => {
    setLoading(true);
    setFetchError(null);
    setOptResult(null);
    setArenaEntries([]);
    setParetoPoints([]);
    setSelectedParetoMu(null);
    setMatrixMode('before');
    setManualLocks([]);
    setTeacherBlockedDays({});
    setTeacherConstraints(null);
    setTeacherConstraintsError(null);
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
      setSchedule(payload);

      // Auto-detect empty days (typical ВУЦ / military training day like Monday)
      const busyDays = new Set(payload.lessons.map((l) => l.day));
      const emptyDays = WEEKDAYS.filter((d) => !busyDays.has(d));
      // Pre-lock Monday or Friday if completely empty (standard TSTU ВУЦ days)
      const autoVuc = emptyDays.filter(
        (d) => d === 'Понедельник' || d === 'Пятница'
      );
      setBlockedDays(autoVuc);
    } catch (err) {
      setFetchError(
        err instanceof Error ? err.message : 'Ошибка загрузки расписания'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedGroup) {
      void loadGroupSchedule(selectedGroup);
    }
  }, [selectedGroup, loadGroupSchedule]);

  const loadTeacherConstraints = useCallback(async (group: ScheduleGroup) => {
    setTeacherConstraintsLoading(true);
    setTeacherConstraintsError(null);
    try {
      const res = await fetch(
        `/api/mlai/constraints?groupId=${encodeURIComponent(group.id)}`
      );
      const payload = (await res.json()) as GroupTeacherConstraints & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error ?? `HTTP ${res.status}`);
      }
      setTeacherConstraints(payload);
    } catch (err) {
      setTeacherConstraintsError(
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить занятость преподавателей'
      );
    } finally {
      setTeacherConstraintsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (useTeacherConstraints && selectedGroup) {
      void loadTeacherConstraints(selectedGroup);
    }
  }, [useTeacherConstraints, selectedGroup, loadTeacherConstraints]);

  const filteredPickerGroups = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return groups.slice(0, 40);
    return groups
      .filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          g.faculty.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [groups, pickerQuery]);

  const allLessons = useMemo(() => schedule?.lessons ?? [], [schedule]);

  const weekLessons = useMemo(
    () => filterLessonsForWeek(allLessons, parity),
    [allLessons, parity]
  );

  const optimizedWeekLessons = useMemo(() => {
    if (!optResult) return [];
    return filterLessonsForWeek(optResult.optimizedLessons, parity);
  }, [optResult, parity]);

  const sharedStreamKeysSet = useMemo(() => {
    if (!useTeacherConstraints || !teacherConstraints) {
      return new Set<string>();
    }
    return new Set(teacherConstraints.sharedStreamKeys);
  }, [useTeacherConstraints, teacherConstraints]);

  const activeLockedKeys = useMemo(() => {
    const set = new Set(manualLocks);
    if (lockSharedStreams) {
      for (const key of sharedStreamKeysSet) {
        set.add(key);
      }
    }
    return set;
  }, [manualLocks, lockSharedStreams, sharedStreamKeysSet]);

  const groupTeachers = useMemo(() => {
    const names = new Set<string>();
    for (const l of allLessons) {
      if (l.teacher && l.teacher !== '—') names.add(l.teacher);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [allLessons]);

  const teacherActiveDaysMap = useMemo(() => {
    if (!useTeacherConstraints || !teacherConstraints) return undefined;
    const map: Record<string, string[]> = {};
    for (const p of teacherConstraints.teacherProfiles) {
      map[p.name] = p.activeDays;
    }
    return map;
  }, [useTeacherConstraints, teacherConstraints]);

  const constraintsObj: OptimizationConstraints = useMemo(
    () => ({
      blockedDays,
      lockedKeys: Array.from(activeLockedKeys),
      teacherExternalSlots:
        useTeacherConstraints && teacherConstraints
          ? teacherConstraints.teacherExternalSlots
          : undefined,
      teacherBlockedDays,
      teacherActiveDays: teacherActiveDaysMap,
      strictTeacherWorkdays: useTeacherConstraints && strictTeacherWorkdays,
    }),
    [
      blockedDays,
      activeLockedKeys,
      useTeacherConstraints,
      teacherConstraints,
      teacherBlockedDays,
      teacherActiveDaysMap,
      strictTeacherWorkdays,
    ]
  );

  function handleToggleTeacherBlockedDay(teacherName: string, day: string) {
    setTeacherBlockedDays((prev) => {
      const current = prev[teacherName] ?? [];
      const next = current.includes(day)
        ? current.filter((d) => d !== day)
        : [...current, day];
      return { ...prev, [teacherName]: next };
    });
    setOptResult(null);
    setArenaEntries([]);
    setParetoPoints([]);
    setSelectedParetoMu(null);
    setMatrixMode('before');
  }

  function handleBlockSaturdayForAllTeachers() {
    setTeacherBlockedDays((prev) => {
      const next = { ...prev };
      for (const name of groupTeachers) {
        const list = next[name] ?? [];
        if (!list.includes('Суббота')) {
          next[name] = [...list, 'Суббота'];
        }
      }
      return next;
    });
    setOptResult(null);
    setArenaEntries([]);
    setParetoPoints([]);
    setSelectedParetoMu(null);
    setMatrixMode('before');
  }

  const beforeBlueMetrics = useMemo(() => {
    if (!schedule) return null;
    return evaluateWeekLessons(
      filterLessonsForWeek(allLessons, 'blue'),
      weights,
      constraintsObj,
      'blue'
    );
  }, [schedule, allLessons, weights, constraintsObj]);

  const beforeRedMetrics = useMemo(() => {
    if (!schedule) return null;
    return evaluateWeekLessons(
      filterLessonsForWeek(allLessons, 'red'),
      weights,
      constraintsObj,
      'red'
    );
  }, [schedule, allLessons, weights, constraintsObj]);

  const currentMetrics =
    parity === 'blue' ? beforeBlueMetrics : beforeRedMetrics;

  function handleToggleBlockedDay(day: string) {
    setBlockedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
    setOptResult(null);
    setArenaEntries([]);
    setParetoPoints([]);
    setSelectedParetoMu(null);
    setMatrixMode('before');
  }

  function handleToggleManualLock(key: string) {
    setManualLocks((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
    setOptResult(null);
    setArenaEntries([]);
    setParetoPoints([]);
    setSelectedParetoMu(null);
    setMatrixMode('before');
  }

  const examAnalysis = useMemo(() => {
    if (!schedule) return null;
    return evaluateExamSession(schedule.exams);
  }, [schedule]);

  function handleRunArena() {
    if (!schedule) return;
    const entries = runAlgorithmArena(allLessons, weights, constraintsObj);
    setArenaEntries(entries);
    const best = [...entries].sort(
      (a, b) => a.result.afterJointLoss - b.result.afterJointLoss
    )[0];
    if (best) {
      setOptResult(best.result);
      setMatrixMode('after');
    }
    setScienceTab('arena');
  }

  function handleRunPareto() {
    if (!schedule) return;
    const front = computeParetoFrontier(allLessons, weights, constraintsObj);
    setParetoPoints(front);
    if (front.length > 0) {
      const mid = front[Math.floor(front.length / 2)];
      setSelectedParetoMu(mid.mu);
      setOptResult(mid.result);
      setMatrixMode('after');
    }
    setScienceTab('pareto');
  }

  function handleRunOptimization(customWeights?: ObjectiveWeights) {
    if (!schedule) return;
    const w = customWeights ?? weights;
    const result = runSimulatedAnnealing(allLessons, w, constraintsObj, 1800);
    setOptResult(result);
    setMatrixMode('after');
  }

  function handleSelectPreset(presetKey: string) {
    const preset = WEIGHT_PRESETS[presetKey];
    if (!preset) return;
    setActivePreset(presetKey);
    setWeights(preset.weights);
    if (optResult && schedule) {
      const result = runSimulatedAnnealing(
        allLessons,
        preset.weights,
        constraintsObj,
        1800
      );
      setOptResult(result);
      setMatrixMode('after');
    }
  }

  function handleWeightChange(key: keyof ObjectiveWeights, value: number) {
    setActivePreset('custom');
    setWeights((prev) => ({ ...prev, [key]: value }));
    setOptResult(null);
    setArenaEntries([]);
    setParetoPoints([]);
    setSelectedParetoMu(null);
    setMatrixMode('before');
  }

  const activeBeforeMetrics =
    optResult
      ? parity === 'blue'
        ? optResult.beforeBlue
        : optResult.beforeRed
      : currentMetrics;

  const activeAfterMetrics =
    optResult
      ? parity === 'blue'
        ? optResult.afterBlue
        : optResult.afterRed
      : null;

  const activeMetrics =
    optResult && matrixMode === 'after' ? activeAfterMetrics : currentMetrics;

  return (
    <section className="mx-auto max-w-[1280px] px-4 py-12 sm:px-8">
      {/* Header */}
      <div className="mb-8 flex flex-col justify-between gap-6 border-b border-white/15 pb-8 lg:flex-row lg:items-end">
        <div>
          <p className="text-[13px] font-medium text-[#9b9a9a]">
            ТГТУ · Комбинаторная оптимизация и графовая аналитика
          </p>
          <h1 className="mt-2.5 font-display text-3xl font-medium leading-[1.1] tracking-[0px] text-white md:text-[44px]">
            {labView === 'group'
              ? 'Анализ и оптимизация'
              : 'Графовая аналитика ТГТУ'}
          </h1>
          <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-[#9b9a9a]">
            {labView === 'group'
              ? 'Логистическая модель опозданий, накопленная когнитивная усталость, педагогический DAG, учёт ВУЦ и психологии преподавателей, арена SA/Tabu/GA и фронт Парето.'
              : 'Тепловая карта загрузки корпусов (ХТ, Уч, Вц, Ц, М, Л), рейтинг всех 438 групп ТГТУ и граф узких мест преподавателей по алгоритму Брандеса (Betweenness Centrality).'}
          </p>
        </div>

        {/* Lab Mode Switcher + Group/Week Selectors */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex h-10 rounded-[var(--radius-control)] border border-[#373535] bg-[#0b0b0b] p-1 text-[12px]">
            <button
              type="button"
              onClick={() => setLabView('group')}
              className={`cursor-pointer rounded-[var(--radius-item)] px-3 transition-colors ${
                labView === 'group'
                  ? 'bg-[#1e1c1c] font-medium text-white'
                  : 'text-[#9b9a9a] hover:text-white'
              }`}
            >
              Оптимизатор группы
            </button>
            <button
              type="button"
              onClick={() => setLabView('campus')}
              className={`cursor-pointer rounded-[var(--radius-item)] px-3 transition-colors ${
                labView === 'campus'
                  ? 'bg-[#1e1c1c] font-medium text-white'
                  : 'text-[#9b9a9a] hover:text-white'
              }`}
            >
              Граф всего ТГТУ (438)
            </button>
          </div>

          {labView === 'group' && (
            <>
              <div ref={pickerRef} className="relative w-[220px]">
            <button
              type="button"
              onClick={() => setPickerOpen((prev) => !prev)}
              className="flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[#373535] bg-[#0b0b0b] px-3.5 text-[13px] font-medium text-white transition-colors hover:border-white/30"
            >
              <span className="truncate">
                {selectedGroup?.name ?? 'Выбрать группу'}
              </span>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-[#9b9a9a] transition-transform ${
                  pickerOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {pickerOpen && (
              <div className="dropdown-popover absolute right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] shadow-[0_16px_40px_rgba(0,0,0,0.65)]">
                <div className="border-b border-white/10 p-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#9b9a9a]" />
                    <input
                      type="text"
                      value={pickerQuery}
                      onChange={(e) => setPickerQuery(e.target.value)}
                      placeholder="Поиск группы..."
                      className="h-8 w-full rounded-[var(--radius-item)] border border-[#373535] bg-[#050303] pr-2 pl-8 text-[12px] text-white placeholder:text-[#9b9a9a] focus:border-white/40 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="max-h-[260px] overflow-y-auto p-1">
                  {filteredPickerGroups.map((group) => (
                    <button
                      key={group.id}
                      type="button"
                      onClick={() => {
                        setSelectedGroup(group);
                        setPickerOpen(false);
                        setPickerQuery('');
                      }}
                      className={`flex w-full cursor-pointer flex-col rounded-[var(--radius-item)] px-2.5 py-2 text-left transition-colors ${
                        selectedGroup?.id === group.id
                          ? 'bg-[#1e1c1c] text-white'
                          : 'text-[#9b9a9a] hover:bg-white/[0.04] hover:text-white'
                      }`}
                    >
                      <span className="text-[13px] font-medium text-white">
                        {group.name}
                      </span>
                      <span className="truncate text-[11px] text-[#9b9a9a]">
                        {group.faculty}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="inline-flex h-10 rounded-[var(--radius-control)] border border-[#373535] bg-[#0b0b0b] p-1 text-[12px]">
            {(
              [
                ['blue', 'Синяя'],
                ['red', 'Красная'],
              ] as const
            ).map(([val, label]) => {
              const beforeScore =
                val === 'blue'
                  ? beforeBlueMetrics?.efficiencyScore
                  : beforeRedMetrics?.efficiencyScore;
              const afterScore = optResult
                ? val === 'blue'
                  ? optResult.afterBlue.efficiencyScore
                  : optResult.afterRed.efficiencyScore
                : null;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setParity(val)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-item)] px-3 transition-colors ${
                    parity === val
                      ? 'bg-[#1e1c1c] font-medium text-white'
                      : 'text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      val === 'blue' ? 'bg-[#60a5fa]' : 'bg-[#ea2845]'
                    }`}
                  />
                  <span>{label}</span>
                  {beforeScore !== undefined && (
                    <span className="tabular-nums text-[11px] text-[#9b9a9a]">
                      {afterScore !== null
                        ? `${Math.round(beforeScore)}→${Math.round(afterScore)}%`
                        : `${Math.round(beforeScore)}%`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
            </>
          )}
        </div>
      </div>

      {labView === 'campus' ? (
        <CampusAnalytics
          onSelectGroup={(groupId) => {
            const found = groups.find((g) => g.id === groupId);
            if (found) {
              setSelectedGroup(found);
              setLabView('group');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}
        />
      ) : (
        <>

      {fetchError && (
        <div className="mb-6 rounded-[var(--radius-frame)] border border-[#ea2845]/40 bg-[#0b0b0b] p-5 text-[13px] text-white">
          <span className="mr-2 text-[#ea2845]">[Ошибка]</span>
          {fetchError}
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center gap-3 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] py-20 text-[13px] text-[#9b9a9a]">
          <Loader2 className="h-4 w-4 animate-spin text-[#ea2845]" />
          <span>Загрузка расписания и расчёт модели...</span>
        </div>
      )}

      {!loading && currentMetrics && activeMetrics && (
        <div className="space-y-8">
          {/* Step 1: Strategy Bar + Run CTA */}
          <div className="rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex flex-wrap items-center gap-2">
                {Object.entries(WEIGHT_PRESETS).map(([key, preset]) => {
                  const selected = activePreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleSelectPreset(key)}
                      className={`cursor-pointer rounded-[var(--radius-control)] border px-3.5 py-2 text-[13px] transition-colors ${
                        selected
                          ? 'border-white/30 bg-[#1e1c1c] font-medium text-white'
                          : 'border-[#373535] bg-[#050303] text-[#9b9a9a] hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setShowSliders((prev) => !prev)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 text-[12px] transition-colors ${
                    showSliders
                      ? 'border-white/30 bg-[#1e1c1c] text-white'
                      : 'border-[#373535] bg-[#050303] text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>
                    Веса <MathFormula tex="w_1\text{–}w_7" />
                  </span>
                </button>

                {groupTeachers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowTeacherPanel((prev) => !prev)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 text-[12px] transition-colors ${
                      showTeacherPanel
                        ? 'border-white/30 bg-[#1e1c1c] text-white'
                        : 'border-[#373535] bg-[#050303] text-[#9b9a9a] hover:text-white'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    <span>Пожелания преп. ({groupTeachers.length})</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleRunOptimization()}
                disabled={useTeacherConstraints && teacherConstraintsLoading}
                className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] bg-white px-5 font-display text-[13px] font-bold text-black transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Оптимизировать расписание</span>
              </button>
            </div>

            {/* Domain Hard Constraints: ВУЦ days + Real TSTU Teacher Conflicts */}
            <div className="mt-4 flex flex-col gap-3 border-t border-white/10 pt-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <span className="text-[#9b9a9a]">
                  Недоступные дни (ВУЦ):
                </span>
                <div className="inline-flex rounded-[var(--radius-control)] border border-[#373535] bg-[#050303] p-0.5">
                  {WEEKDAYS.map((day) => {
                    const blocked = blockedDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => handleToggleBlockedDay(day)}
                        className={`cursor-pointer rounded-[var(--radius-item)] px-2.5 py-1 text-[12px] transition-colors ${
                          blocked
                            ? 'bg-[#ea2845]/20 font-medium text-[#ea2845]'
                            : 'text-[#9b9a9a] hover:text-white'
                        }`}
                      >
                        {WEEKDAYS_SHORT[day]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => {
                    setUseTeacherConstraints((prev) => !prev);
                    setOptResult(null);
                    setMatrixMode('before');
                  }}
                  className={`inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border px-3 py-1.5 transition-colors ${
                    useTeacherConstraints
                      ? 'border-[#ea2845]/50 bg-[#1e1c1c] font-medium text-white'
                      : 'border-[#373535] bg-[#050303] text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  {teacherConstraintsLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ea2845]" />
                  ) : (
                    <Users className="h-3.5 w-3.5 text-[#ea2845]" />
                  )}
                  <span>
                    Учитывать занятость преподавателей ТГТУ
                  </span>
                </button>

                {useTeacherConstraints && teacherConstraints && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setStrictTeacherWorkdays((prev) => !prev);
                        setOptResult(null);
                        setMatrixMode('before');
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-1.5 transition-colors ${
                        strictTeacherWorkdays
                          ? 'border-white/25 bg-[#1e1c1c] text-white'
                          : 'border-[#373535] bg-[#050303] text-[#9b9a9a] hover:text-white'
                      }`}
                    >
                      <Check
                        className={`h-3 w-3 ${
                          strictTeacherWorkdays ? 'text-[#ea2845]' : 'opacity-40'
                        }`}
                      />
                      <span>Только в их рабочие дни</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setLockSharedStreams((prev) => !prev);
                        setOptResult(null);
                        setMatrixMode('before');
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-1.5 transition-colors ${
                        lockSharedStreams
                          ? 'border-white/25 bg-[#1e1c1c] text-white'
                          : 'border-[#373535] bg-[#050303] text-[#9b9a9a] hover:text-white'
                      }`}
                    >
                      {lockSharedStreams ? (
                        <Lock className="h-3 w-3" />
                      ) : (
                        <Unlock className="h-3 w-3" />
                      )}
                      <span>
                        Потоковые ({teacherConstraints.sharedStreamKeys.length})
                      </span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {useTeacherConstraints && teacherConstraintsLoading && (
              <p className="mt-2.5 text-[12px] text-[#9b9a9a]">
                Собираем реальную занятость преподавателей по всем 438 группам ТГТУ...
              </p>
            )}

            {useTeacherConstraints && teacherConstraintsError && (
              <p className="mt-2.5 text-[12px] text-[#ea2845]">
                {teacherConstraintsError}
              </p>
            )}

            {useTeacherConstraints && teacherConstraints && !teacherConstraintsLoading && (
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[#9b9a9a]">
                <span className="inline-flex items-center gap-1.5 text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#ea2845]" />
                  Ограничения преподавателей активны:
                </span>
                <span className="tabular-nums">
                  {teacherConstraints.teachersChecked} преп. ·{' '}
                  {teacherConstraints.externalBusySlotsCount} занятых слотов в
                  других группах · {teacherConstraints.sharedStreamKeys.length}{' '}
                  потоковых пар
                </span>
              </div>
            )}

            {activePreset !== 'custom' && WEIGHT_PRESETS[activePreset] && (
              <p className="mt-2.5 text-[12px] text-[#9b9a9a]">
                Стратегия:{' '}
                <span className="text-white">
                  {WEIGHT_PRESETS[activePreset].description}
                </span>
              </p>
            )}

            {/* Collapsible Per-Teacher Availability & Psychology Panel */}
            {showTeacherPanel && groupTeachers.length > 0 && (
              <div className="mt-4 border-t border-white/10 pt-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                  <span className="text-[#9b9a9a]">
                    Отметьте дни, в которые конкретный преподаватель{' '}
                    <span className="text-white">не может работать</span> (выходной / методический день)
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleBlockSaturdayForAllTeachers}
                      className="cursor-pointer text-[#9b9a9a] hover:text-white"
                    >
                      Запретить Сб всем
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherBlockedDays({});
                        setOptResult(null);
                        setMatrixMode('before');
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-[#9b9a9a] hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Сбросить</span>
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-white/[0.07] rounded-[var(--radius-control)] border border-white/10 bg-[#050303]">
                  {groupTeachers.map((teacherName) => {
                    const manualBlocked = teacherBlockedDays[teacherName] ?? [];
                    const profile = teacherConstraints?.teacherProfiles.find(
                      (p) => p.name === teacherName
                    );

                    return (
                      <div
                        key={teacherName}
                        className="flex flex-col justify-between gap-2.5 px-3.5 py-2.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-white">
                            {teacherName}
                          </div>
                          {profile && (
                            <div className="text-[11px] text-[#9b9a9a]">
                              Рабочие дни в ТГТУ:{' '}
                              {profile.activeDays
                                .map((d) => WEEKDAYS_SHORT[d] ?? d)
                                .join(', ')}
                              {!profile.worksSaturday && ' · по Сб не ведёт'}
                            </div>
                          )}
                        </div>

                        <div className="inline-flex shrink-0 rounded-[var(--radius-control)] border border-[#373535] bg-[#0b0b0b] p-0.5">
                          {WEEKDAYS.map((day) => {
                            const isManualOff = manualBlocked.includes(day);
                            const isInferredOff =
                              useTeacherConstraints &&
                              strictTeacherWorkdays &&
                              profile &&
                              !profile.activeDays.includes(day);

                            return (
                              <button
                                key={day}
                                type="button"
                                onClick={() =>
                                  handleToggleTeacherBlockedDay(
                                    teacherName,
                                    day
                                  )
                                }
                                className={`cursor-pointer rounded-[var(--radius-item)] px-2 py-1 text-[11px] transition-colors ${
                                  isManualOff
                                    ? 'bg-[#ea2845]/25 font-medium text-[#ea2845]'
                                    : isInferredOff
                                      ? 'bg-white/[0.04] text-[#9b9a9a]/50 line-through'
                                      : 'text-[#9b9a9a] hover:text-white'
                                }`}
                              >
                                {WEEKDAYS_SHORT[day]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Collapsible Fine-Tuning Weights */}
            {showSliders && (
              <div className="mt-4 border-t border-white/10 pt-4">
                <div className="mb-3 flex items-center justify-between text-[12px] text-[#9b9a9a]">
                  <span>Тонкая настройка весов целевой функции</span>
                  <button
                    type="button"
                    onClick={() => handleSelectPreset('balanced')}
                    className="inline-flex cursor-pointer items-center gap-1 hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Сбросить</span>
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {WEIGHT_FIELDS.map((field) => (
                    <div
                      key={field.key}
                      className="rounded-[var(--radius-control)] border border-white/10 bg-[#050303] p-3"
                    >
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="text-white">
                          <span className="mr-1.5 text-[#9b9a9a]">
                            {field.symbol}
                          </span>
                          {field.label}
                        </span>
                        <span className="tabular-nums text-[#9b9a9a]">
                          {weights[field.key].toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={3}
                        step={0.05}
                        value={weights[field.key]}
                        onChange={(e) =>
                          handleWeightChange(
                            field.key,
                            Number.parseFloat(e.target.value)
                          )
                        }
                        className="mt-2 h-1.5 w-full cursor-pointer accent-[#ea2845]"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Step 2: Clear Diagnosis — Score, Why It's That Score, and Specific Issues */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Score + Penalty Composition */}
            <div className="rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] p-6 lg:col-span-6">
              <div className="flex items-baseline justify-between gap-4">
                <div>
                  <div className="text-[12px] text-[#9b9a9a]">
                    Эффективность ({parity === 'blue' ? 'Синяя' : 'Красная'}{' '}
                    неделя) <MathFormula tex="E(S)" />
                  </div>
                  <div className="mt-2 flex items-baseline gap-3">
                    <span className="font-display text-4xl font-medium tabular-nums text-white">
                      {activeMetrics.efficiencyScore.toFixed(1)}%
                    </span>
                    {optResult &&
                      matrixMode === 'after' &&
                      activeBeforeMetrics &&
                      activeAfterMetrics &&
                      activeAfterMetrics.efficiencyScore >
                        activeBeforeMetrics.efficiencyScore && (
                        <span className="text-[14px] font-medium tabular-nums text-[#ea2845]">
                          +
                          {(
                            activeAfterMetrics.efficiencyScore -
                            activeBeforeMetrics.efficiencyScore
                          ).toFixed(1)}
                          % (обе недели: {optResult.beforeJointEfficiency.toFixed(0)}
                          % → {optResult.afterJointEfficiency.toFixed(0)}%)
                        </span>
                      )}
                  </div>
                </div>
                <div className="text-right text-[12px] tabular-nums text-[#9b9a9a]">
                  <div>
                    Потери <MathFormula tex="J(S)" />:{' '}
                    <span className="text-white">
                      {activeMetrics.totalLoss.toFixed(2)}
                    </span>
                  </div>
                  <div className="mt-0.5">
                    Энтропия H:{' '}
                    <span className="text-white">
                      {activeMetrics.shannonEntropy.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Stacked Penalty Composition Bar ("Where are points lost?") */}
              <div className="mt-6">
                <div className="mb-2 flex items-center justify-between text-[12px] text-[#9b9a9a]">
                  <span>
                    Из чего складываются потери <MathFormula tex="J(S)" />
                  </span>
                  <span className="tabular-nums">
                    {activeMetrics.totalLoss === 0
                      ? 'Идеально'
                      : `Σ = ${activeMetrics.totalLoss.toFixed(2)}`}
                  </span>
                </div>

                {activeMetrics.totalLoss > 0 ? (
                  <>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-[2px] bg-[#1e1c1c]">
                      {LOSS_BAR_ITEMS.map((item) => {
                        const val = activeMetrics.components[item.key];
                        const pct = (val / activeMetrics.totalLoss) * 100;
                        if (pct < 1) return null;
                        return (
                          <div
                            key={item.key}
                            title={`${item.label}: ${val.toFixed(2)} (${Math.round(pct)}%)`}
                            className={`h-full ${item.color}`}
                            style={{ width: `${pct}%` }}
                          />
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px] text-[#9b9a9a]">
                      {LOSS_BAR_ITEMS.map((item) => {
                        const val = activeMetrics.components[item.key];
                        if (val <= 0) return null;
                        const pct = Math.round(
                          (val / activeMetrics.totalLoss) * 100
                        );
                        return (
                          <span
                            key={item.key}
                            className="inline-flex items-center gap-1.5 tabular-nums"
                          >
                            <span
                              className={`h-2 w-2 rounded-[1px] ${item.color}`}
                            />
                            <span>{item.label}</span>
                            <span className="text-white">{pct}%</span>
                          </span>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="rounded-[var(--radius-control)] border border-white/10 bg-white/[0.02] px-3.5 py-2.5 text-[12px] text-white">
                    Штрафы равны нулю — нарушений логистики и баланса нет.
                  </div>
                )}
              </div>

              {/* Quick Before -> After Metric Comparison + Predictive Scientific KPIs */}
              <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 text-[12px] tabular-nums sm:grid-cols-3">
                <div>
                  <div className="text-[#9b9a9a]">
                    Удержание внимания <MathFormula tex="\bar{\eta}" />
                  </div>
                  <div className="mt-1 text-[15px] font-medium text-white">
                    {activeBeforeMetrics && activeAfterMetrics ? (
                      <>
                        <span className="text-[#9b9a9a] line-through">
                          {activeBeforeMetrics.predictedRetention.toFixed(0)}%
                        </span>{' '}
                        → {activeAfterMetrics.predictedRetention.toFixed(1)}%
                      </>
                    ) : (
                      `${currentMetrics.predictedRetention.toFixed(1)}%`
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[#9b9a9a]">
                    Риск опозданий <MathFormula tex="P_{\mathrm{late}}" />
                  </div>
                  <div className="mt-1 text-[15px] font-medium text-white">
                    {activeBeforeMetrics && activeAfterMetrics ? (
                      <>
                        <span className="text-[#9b9a9a] line-through">
                          {Math.round(activeBeforeMetrics.maxLateProbability * 100)}%
                        </span>{' '}
                        → {Math.round(activeAfterMetrics.maxLateProbability * 100)}%
                      </>
                    ) : (
                      `${Math.round(currentMetrics.maxLateProbability * 100)}%`
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[#9b9a9a]">DAG-инверсии</div>
                  <div className="mt-1 text-[15px] font-medium text-white">
                    {activeBeforeMetrics && activeAfterMetrics ? (
                      <>
                        <span className="text-[#9b9a9a] line-through">
                          {activeBeforeMetrics.dagInversions}
                        </span>{' '}
                        → {activeAfterMetrics.dagInversions}
                      </>
                    ) : (
                      currentMetrics.dagInversions
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[#9b9a9a]">Переезды</div>
                  <div className="mt-1 text-[15px] font-medium text-white">
                    {activeBeforeMetrics && activeAfterMetrics ? (
                      <>
                        <span className="text-[#9b9a9a] line-through">
                          {activeBeforeMetrics.transitMinutes}м
                        </span>{' '}
                        → {activeAfterMetrics.transitMinutes}м
                      </>
                    ) : (
                      `${currentMetrics.transitMinutes} мин`
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-[#9b9a9a]">KL-див. / Джини</div>
                  <div className="mt-1 text-[15px] font-medium text-white">
                    {activeMetrics.klDivergence.toFixed(3)} /{' '}
                    {activeMetrics.giniIndex.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-[#9b9a9a]">Окна / Дней &gt; 3 пар</div>
                  <div className="mt-1 text-[15px] font-medium text-white">
                    {activeMetrics.gapCount} / {activeMetrics.overloadedDays}
                  </div>
                </div>
              </div>
            </div>

            {/* Concrete Issues List ("What specifically is wrong?") */}
            <div className="flex flex-col rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] lg:col-span-6">
              <div className="flex items-center justify-between border-b border-white/10 bg-[#181818] px-5 py-3.5">
                <span className="text-[13px] font-medium text-white">
                  {optResult && matrixMode === 'after'
                    ? 'Проблемы после оптимизации'
                    : 'Найденные проблемы в расписании'}
                </span>
                <span className="text-[12px] tabular-nums text-[#9b9a9a]">
                  {activeMetrics.issues.length}
                </span>
              </div>

              <div className="flex-1 divide-y divide-white/[0.07] px-5">
                {activeMetrics.issues.length === 0 ? (
                  <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-2 py-8 text-center">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-white/15 bg-white/[0.04] text-white">
                      <Check className="h-4 w-4" />
                    </span>
                    <p className="text-[14px] font-medium text-white">
                      Критичных проблем не обнаружено
                    </p>
                    <p className="text-[12px] text-[#9b9a9a]">
                      Нет окон, переездов между корпусами и перегруженных дней.
                    </p>
                  </div>
                ) : (
                  activeMetrics.issues.map((issue, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-4 py-3.5 text-[13px]"
                    >
                      <div>
                        <div className="font-medium text-white">
                          <span className="mr-2 text-[#9b9a9a]">
                            {issue.day}
                          </span>
                          {issue.summary}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[#9b9a9a]">
                          {issue.detail}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 text-[11px] font-medium ${
                          issue.severity === 'high'
                            ? 'text-[#ea2845]'
                            : 'text-[#9b9a9a]'
                        }`}
                      >
                        {issue.severity === 'high' ? 'Критично' : 'Средне'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Step 3: Visual Week Matrix (Before <-> After) */}
          <div className="overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/15 bg-[#181818] px-5 py-3.5">
              <div>
                <h2 className="font-display text-[15px] font-medium text-white">
                  Сетка недели по корпусам
                </h2>
                <p className="mt-0.5 text-[12px] text-[#9b9a9a]">
                  {matrixMode === 'before'
                    ? 'Клик по паре фиксирует её на месте (🔒) · серые столбцы заблокированы (ВУЦ)'
                    : `Перенесено пар: ${optResult?.changes.length ?? 0} · отклонено конфликтных ходов: ${optResult?.rejectedByConstraints ?? 0}`}
                </p>
              </div>

              <div className="inline-flex rounded-[var(--radius-control)] border border-[#373535] bg-[#050303] p-0.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => setMatrixMode('before')}
                  className={`cursor-pointer rounded-[var(--radius-item)] px-3 py-1.5 transition-colors ${
                    matrixMode === 'before'
                      ? 'bg-[#1e1c1c] font-medium text-white'
                      : 'text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  Исходное ({currentMetrics.efficiencyScore.toFixed(0)}%)
                </button>
                <button
                  type="button"
                  disabled={!optResult}
                  onClick={() => setMatrixMode('after')}
                  className={`cursor-pointer rounded-[var(--radius-item)] px-3 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    matrixMode === 'after'
                      ? 'bg-[#1e1c1c] font-medium text-white'
                      : 'text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  {activeAfterMetrics
                    ? `Оптимизированное (${activeAfterMetrics.efficiencyScore.toFixed(0)}%)`
                    : 'После оптимизации'}
                </button>
              </div>
            </div>

            <WeekMatrix
              lessons={
                optResult && matrixMode === 'after'
                  ? optimizedWeekLessons
                  : weekLessons
              }
              movedKeys={
                optResult && matrixMode === 'after'
                  ? optResult.movedKeys
                  : undefined
              }
              blockedDays={new Set(blockedDays)}
              lockedKeys={activeLockedKeys}
              sharedStreamKeys={sharedStreamKeysSet}
              interactiveLock={matrixMode === 'before'}
              onToggleLock={handleToggleManualLock}
            />
          </div>

          {/* Exam Session Readiness Analysis (Ebbinghaus) */}
          {examAnalysis && examAnalysis.examCount > 0 && (
            <div className="overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#110a0b] px-5 py-3.5 text-[13px]">
                <span className="font-medium text-white">
                  Анализ экзаменационной сессии (модель Эббингауза ·{' '}
                  {examAnalysis.examCount} экз.)
                </span>
                <div className="flex flex-wrap items-center gap-4 text-[12px] tabular-nums text-[#9b9a9a]">
                  <span>
                    Готовность <MathFormula tex="R_{\mathrm{exam}}" />:{' '}
                    <span className="font-medium text-white">
                      {examAnalysis.readinessIndex.toFixed(1)}%
                    </span>
                  </span>
                  {examAnalysis.minGapDays !== null && (
                    <span>
                      Мин. интервал:{' '}
                      <span
                        className={
                          examAnalysis.minGapDays <= 2
                            ? 'font-medium text-[#ea2845]'
                            : 'text-white'
                        }
                      >
                        {examAnalysis.minGapDays} дн.
                      </span>
                    </span>
                  )}
                  {examAnalysis.avgGapDays !== null && (
                    <span>
                      Средний:{' '}
                      <span className="text-white">
                        {examAnalysis.avgGapDays} дн.
                      </span>
                    </span>
                  )}
                </div>
              </div>

              {examAnalysis.intervals.length > 0 && (
                <div className="grid grid-cols-1 divide-y divide-white/10 md:grid-cols-3 md:divide-x md:divide-y-0">
                  {examAnalysis.intervals.map((iv, idx) => (
                    <div key={idx} className="px-5 py-3.5 text-[12px]">
                      <div className="flex items-center justify-between tabular-nums">
                        <span className="text-[#9b9a9a]">
                          {iv.fromDate.slice(0, 5)} → {iv.toDate.slice(0, 5)}
                        </span>
                        <span
                          className={`font-medium ${
                            iv.risk === 'high'
                              ? 'text-[#ea2845]'
                              : iv.risk === 'medium'
                                ? 'text-[#f59e0b]'
                                : 'text-white'
                          }`}
                        >
                          +{iv.gapDays} дн. подготовки
                        </span>
                      </div>
                      <div className="mt-1 truncate text-[13px] font-medium text-white">
                        {iv.toSubject}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Step 4: Scientific Analysis Tabs (Convergence | Algorithm Arena | Pareto Frontier) */}
          <div className="overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 bg-[#181818] px-5 py-3">
              <div className="flex flex-wrap items-center gap-5 text-[13px]">
                <button
                  type="button"
                  onClick={() => setScienceTab('convergence')}
                  className={`cursor-pointer border-b-2 py-1 transition-colors ${
                    scienceTab === 'convergence'
                      ? 'border-white font-medium text-white'
                      : 'border-transparent text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  Сходимость и переносы
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (arenaEntries.length === 0) {
                      handleRunArena();
                    } else {
                      setScienceTab('arena');
                    }
                  }}
                  className={`cursor-pointer border-b-2 py-1 transition-colors ${
                    scienceTab === 'arena'
                      ? 'border-[#ea2845] font-medium text-white'
                      : 'border-transparent text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  Арена алгоритмов (SA · Tabu · GA)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (paretoPoints.length === 0) {
                      handleRunPareto();
                    } else {
                      setScienceTab('pareto');
                    }
                  }}
                  className={`cursor-pointer border-b-2 py-1 transition-colors ${
                    scienceTab === 'pareto'
                      ? 'border-[#60a5fa] font-medium text-white'
                      : 'border-transparent text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  Фронт Парето (Студенты ↔ Преп.)
                </button>
              </div>

              {scienceTab === 'arena' && (
                <button
                  type="button"
                  onClick={handleRunArena}
                  className="cursor-pointer rounded-[var(--radius-item)] border border-white/20 px-3 py-1 text-[12px] text-white hover:bg-[#1e1c1c]"
                >
                  Перезапустить бенчмарк
                </button>
              )}
              {scienceTab === 'pareto' && (
                <button
                  type="button"
                  onClick={handleRunPareto}
                  className="cursor-pointer rounded-[var(--radius-item)] border border-white/20 px-3 py-1 text-[12px] text-white hover:bg-[#1e1c1c]"
                >
                  Пересчитать фронт
                </button>
              )}
            </div>

            {scienceTab === 'convergence' && (
              optResult ? (
                <div className="grid grid-cols-1 divide-y divide-white/10 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                  <div className="p-5 lg:col-span-7">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      <span className="font-medium text-white">
                        Сходимость <MathFormula tex="J(S_t)" /> ({optResult.iterations} итераций + 2-opt)
                      </span>
                      <div className="flex items-center gap-4 text-[#9b9a9a]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-0.5 w-3 bg-[#ea2845]" />
                          <span>
                            Лучшее <MathFormula tex="J(S^*)" />
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-0.5 w-3 bg-white/40" />
                          <span>
                            Траектория <MathFormula tex="J(S_t)" />
                          </span>
                        </span>
                      </div>
                    </div>
                    <ConvergenceChart history={optResult.history} />
                  </div>

                  <div className="flex flex-col lg:col-span-5">
                    <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
                      <span className="text-[12px] font-medium text-white">
                        Что именно перенесено
                      </span>
                      <span className="text-[12px] tabular-nums text-[#9b9a9a]">
                        {optResult.changes.length} пар
                      </span>
                    </div>
                    <div className="max-h-[240px] divide-y divide-white/[0.07] overflow-y-auto px-5 text-[12px]">
                      {optResult.changes.length === 0 ? (
                        <p className="py-8 text-center text-[#9b9a9a]">
                          Перестановки не требуются — расписание уже оптимально.
                        </p>
                      ) : (
                        optResult.changes.map((c, idx) => (
                          <div key={idx} className="py-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-white">
                                {c.subject}
                              </span>
                              <span
                                className={`shrink-0 text-[10px] font-medium ${
                                  c.parity === 'blue'
                                    ? 'text-[#60a5fa]'
                                    : c.parity === 'red'
                                      ? 'text-[#ea2845]'
                                      : 'text-[#9b9a9a]'
                                }`}
                              >
                                {c.parity === 'blue'
                                  ? 'Синяя'
                                  : c.parity === 'red'
                                    ? 'Красная'
                                    : 'Обе недели'}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 tabular-nums text-[#9b9a9a]">
                              <span>
                                {WEEKDAYS_SHORT[c.fromDay] ?? c.fromDay}{' '}
                                {c.fromTime}
                              </span>
                              <ArrowRight className="h-3 w-3 text-[#ea2845]" />
                              <span className="font-medium text-white">
                                {WEEKDAYS_SHORT[c.toDay] ?? c.toDay} {c.toTime}
                              </span>
                              {c.room !== '—' && <span>· {c.room}</span>}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="px-6 py-10 text-center text-[13px] text-[#9b9a9a]">
                  Нажмите «Оптимизировать расписание» выше, чтобы построить
                  траекторию сходимости и список переносов.
                </div>
              )
            )}

            {scienceTab === 'arena' && (
              <div className="grid grid-cols-1 divide-y divide-white/10 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                <div className="p-5 lg:col-span-6">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                    <span className="font-medium text-white">
                      Сравнение кривых сходимости <MathFormula tex="J(S^*)" />
                    </span>
                    <div className="flex items-center gap-3 text-[#9b9a9a]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-3 bg-[#ea2845]" /> SA
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-3 bg-[#60a5fa]" /> Tabu
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-3 bg-[#f59e0b]" /> GA
                      </span>
                    </div>
                  </div>
                  <ArenaComparisonChart entries={arenaEntries} />
                </div>

                <div className="overflow-x-auto lg:col-span-6">
                  <table className="w-full border-collapse text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-white/10 text-[12px] text-[#9b9a9a]">
                        <th className="px-4 py-3 font-medium">Алгоритм</th>
                        <th className="px-3 py-3 text-right font-medium">
                          <MathFormula tex="E(S^*)" />
                        </th>
                        <th className="px-3 py-3 text-right font-medium">
                          <MathFormula tex="J(S^*)" />
                        </th>
                        <th className="px-3 py-3 text-right font-medium">Правок</th>
                        <th className="px-3 py-3 text-right font-medium">Время</th>
                        <th className="px-4 py-3 text-right font-medium" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.07] tabular-nums">
                      {arenaEntries.map((e) => (
                        <tr key={e.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3 font-medium text-white">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: ARENA_COLORS[e.id] }}
                              />
                              {e.name}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-right text-white">
                            {e.result.afterJointEfficiency.toFixed(1)}%
                          </td>
                          <td className="px-3 py-3 text-right text-[#9b9a9a]">
                            {e.result.afterJointLoss.toFixed(2)}
                          </td>
                          <td className="px-3 py-3 text-right text-[#9b9a9a]">
                            {e.result.changes.length}
                          </td>
                          <td className="px-3 py-3 text-right text-[#9b9a9a]">
                            {e.runtimeMs} мс
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setOptResult(e.result);
                                setMatrixMode('after');
                              }}
                              className="cursor-pointer text-[12px] text-white underline underline-offset-4 hover:text-[#ea2845]"
                            >
                              Показать
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {scienceTab === 'pareto' && (
              <div className="grid grid-cols-1 divide-y divide-white/10 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                <div className="p-5 lg:col-span-7">
                  <div className="mb-2 text-[12px] text-[#9b9a9a]">
                    Клик по точке на фронте Парето загружает соответствующий
                    компромисс в сетку недели выше
                  </div>
                  <ParetoChart
                    points={paretoPoints}
                    activeMu={selectedParetoMu}
                    onSelect={(p) => {
                      setSelectedParetoMu(p.mu);
                      setOptResult(p.result);
                      setMatrixMode('after');
                    }}
                  />
                </div>
                <div className="divide-y divide-white/[0.07] p-5 text-[12px] lg:col-span-5">
                  {paretoPoints.map((p) => (
                    <button
                      key={p.mu}
                      type="button"
                      onClick={() => {
                        setSelectedParetoMu(p.mu);
                        setOptResult(p.result);
                        setMatrixMode('after');
                      }}
                      className={`flex w-full cursor-pointer items-center justify-between py-2.5 text-left tabular-nums transition-colors ${
                        selectedParetoMu === p.mu
                          ? 'text-white'
                          : 'text-[#9b9a9a] hover:text-white'
                      }`}
                    >
                      <span>
                        <span className="font-medium text-white">
                          μ = {p.mu.toFixed(2)}
                        </span>{' '}
                        · переносов: {p.movesCount}
                      </span>
                      <span>
                        Студ. <strong className="text-white">{p.studentScore.toFixed(1)}%</strong>{' '}
                        / Преп. <strong className="text-white">{p.teacherScore.toFixed(1)}%</strong>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Step 5: Mathematical Formulation (KaTeX) */}
          <div className="rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] p-6">
            <h2 className="font-display text-[15px] font-medium text-white">
              Математическая постановка задачи
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 text-[13px] text-[#9b9a9a] md:grid-cols-2">
              <div className="rounded-[var(--radius-control)] border border-white/10 p-4">
                <div className="text-[12px] font-medium text-white">
                  1. Связанная двухнедельная функция потерь
                </div>
                <div className="mt-3 space-y-2 text-white/90">
                  <MathFormula
                    displayMode
                    tex="J_{\mathrm{joint}}(S) = \frac{J_{\mathrm{blue}}(S) + J_{\mathrm{red}}(S)}{2} + w_6 \|\Delta S\|_0 \to \min"
                  />
                  <MathFormula
                    displayMode
                    tex="J_p(S) = w_1 P_{\mathrm{gap}} + w_2 \sum P_{\mathrm{late}} + w_3 D_{\mathrm{KL}}(P \| U) + w_4 (P_{\mathrm{fat}} + P_{\mathrm{DAG}}) + w_5 P_{\mathrm{circ}} + w_7 P_{\mathrm{teach}}"
                  />
                </div>
              </div>

              <div className="rounded-[var(--radius-control)] border border-white/10 p-4">
                <div className="text-[12px] font-medium text-white">
                  2. Логистическая модель опозданий и KL-дивергенция
                </div>
                <div className="mt-3 space-y-2 text-white/90">
                  <MathFormula
                    displayMode
                    tex="P_{\mathrm{late}}(i \to j) = \sigma\!\left(\frac{D(b_i, b_j) - \Delta\tau_{\mathrm{break}}}{3}\right) = \frac{1}{1 + e^{-(D - \Delta\tau)/3}}"
                  />
                  <MathFormula
                    displayMode
                    tex="D_{\mathrm{KL}}(P \| U) = \sum_{d \in D_{\mathrm{act}}} p_d \ln\!\left(p_d \cdot |D_{\mathrm{act}}|\right), \quad G(S) = \frac{\sum_{i,j}|n_i - n_j|}{2|D_{\mathrm{act}}|\sum n_i}"
                  />
                </div>
              </div>

              <div className="rounded-[var(--radius-control)] border border-white/10 p-4">
                <div className="text-[12px] font-medium text-white">
                  3. Накопленная когнитивная усталость и удержание внимания
                </div>
                <div className="mt-3 space-y-2 text-white/90">
                  <MathFormula
                    displayMode
                    tex="F_{d,i} = \beta_{\Delta\tau}\, F_{d,i-1} + \gamma(s_i), \qquad \bar{\eta}(S) = \frac{1}{N}\sum_{d,i}\Big(A(k_i) - \kappa\max(0,\, F_{d,i} - 1.5)\Big)"
                  />
                  <MathFormula
                    displayMode
                    tex="P_{\mathrm{DAG}} = \sum_{(u,v) \in E_{\mathrm{subj}}} \mathbb{I}\!\big[\mathrm{rank}(u) > \mathrm{rank}(v) \;\wedge\; t(u) < t(v)\big]"
                  />
                </div>
              </div>

              <div className="rounded-[var(--radius-control)] border border-white/10 p-4">
                <div className="text-[12px] font-medium text-white">
                  4. Критерий Метрополиса, Парето и готовность к сессии
                </div>
                <div className="mt-3 space-y-2 text-white/90">
                  <MathFormula
                    displayMode
                    tex="P(\Delta J, T_t) = \begin{cases} 1, & \Delta J \le 0 \\ \exp\!\left(-\dfrac{\Delta J}{T_t}\right), & \Delta J > 0 \end{cases}, \qquad R_{\mathrm{exam}} = \frac{1}{m}\sum_{k=1}^{m}\left(1 - e^{-\Delta t_k / 2.5}\right)"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </section>
  );
}
