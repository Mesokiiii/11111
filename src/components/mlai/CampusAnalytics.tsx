'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type {
  BuildingHeatmap,
  CampusAnalyticsPayload,
  GraphEdge,
  TeacherCentralityItem,
} from '@/lib/mlai/campusGraph';
import { BELL_SLOTS, WEEKDAYS, WEEKDAYS_SHORT } from '@/lib/mlai/metrics';
import { MathFormula } from '@/components/ui/MathFormula';

interface CampusAnalyticsProps {
  onSelectGroup?: (groupId: string) => void;
}

type RankMode = 'worst' | 'best';

const HEATMAP_SLOTS = BELL_SLOTS.slice(0, 6);
const BUILDING_TABS = ['Все', 'ХТ', 'Уч', 'Вц', 'Ц', 'М', 'Л'] as const;

function truncateLabel(text: string, maxLen = 17): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function formatFetchedTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

interface TeacherNetworkGraphProps {
  nodes: TeacherCentralityItem[];
  edges: GraphEdge[];
  activeTeacherName: string | null;
  pinnedTeacherName: string | null;
  onHoverTeacher: (name: string | null) => void;
  onTogglePinTeacher: (name: string) => void;
}

function TeacherNetworkGraph({
  nodes,
  edges,
  activeTeacherName,
  pinnedTeacherName,
  onHoverTeacher,
  onTogglePinTeacher,
}: TeacherNetworkGraphProps) {
  const width = 560;
  const height = 450;
  const cx = width / 2;
  const cy = height / 2;
  const ringRadius = 148;

  const { positionedNodes, nodeMap, maxNorm, maxEdgeWeight } = useMemo(() => {
    const count = Math.max(nodes.length, 1);
    const maxBetweenness = Math.max(
      ...nodes.map((n) => n.normalizedBetweenness),
      0.0001
    );
    const maxWeight = Math.max(...edges.map((e) => e.weight), 1);

    const placed = nodes.map((node, idx) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * idx) / count;
      const x = cx + ringRadius * Math.cos(angle);
      const y = cy + ringRadius * Math.sin(angle);
      const ratio = node.normalizedBetweenness / maxBetweenness;
      const radius = 6.5 + ratio * 9.5;
      const labelOffset = ringRadius + radius + 12;
      const lx = cx + labelOffset * Math.cos(angle);
      const ly = cy + labelOffset * Math.sin(angle);
      const cosA = Math.cos(angle);

      let textAnchor: 'start' | 'middle' | 'end' = 'middle';
      if (cosA > 0.2) textAnchor = 'start';
      else if (cosA < -0.2) textAnchor = 'end';

      return {
        node,
        idx,
        angle,
        x,
        y,
        radius,
        lx,
        ly,
        textAnchor,
      };
    });

    const map = new Map(placed.map((p) => [p.node.name, p]));
    return {
      positionedNodes: placed,
      nodeMap: map,
      maxNorm: maxBetweenness,
      maxEdgeWeight: maxWeight,
    };
  }, [nodes, edges, cx, cy]);

  const highlightedName = activeTeacherName ?? pinnedTeacherName;

  const { incidentNeighbors, incidentCount } = useMemo(() => {
    const neighbors = new Set<string>();
    let count = 0;
    if (!highlightedName) {
      return { incidentNeighbors: neighbors, incidentCount: 0 };
    }
    for (const edge of edges) {
      if (edge.source === highlightedName) {
        neighbors.add(edge.target);
        count += 1;
      } else if (edge.target === highlightedName) {
        neighbors.add(edge.source);
        count += 1;
      }
    }
    return { incidentNeighbors: neighbors, incidentCount: count };
  }, [edges, highlightedName]);

  const activeNode = highlightedName
    ? nodeMap.get(highlightedName)?.node ?? null
    : null;

  if (nodes.length === 0) {
    return (
      <div className="flex h-[360px] items-center justify-center text-[13px] text-[#9b9a9a]">
        Недостаточно данных для построения графа преподавателей.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="mx-auto block h-auto w-full min-w-[340px] max-w-[560px] select-none text-white"
          role="img"
          aria-label="Граф связности преподавателей ТГТУ по метрике Brandes Betweenness Centrality"
        >
          {/* Subtle architectural guide circle */}
          <circle
            cx={cx}
            cy={cy}
            r={ringRadius}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.07}
            strokeDasharray="3 4"
          />

          {/* Co-occurrence chords */}
          <g>
            {edges.map((edge) => {
              const src = nodeMap.get(edge.source);
              const dst = nodeMap.get(edge.target);
              if (!src || !dst) return null;

              const isIncident =
                highlightedName !== null &&
                (edge.source === highlightedName ||
                  edge.target === highlightedName);
              const dimmed = highlightedName !== null && !isIncident;

              const midX = (src.x + dst.x) / 2;
              const midY = (src.y + dst.y) / 2;
              const ctrlX = midX + (cx - midX) * 0.42;
              const ctrlY = midY + (cy - midY) * 0.42;

              const weightRatio = edge.weight / maxEdgeWeight;
              const strokeWidth = isIncident
                ? 1.6 + weightRatio * 1.8
                : 0.9 + weightRatio * 1.3;
              const strokeOpacity = isIncident
                ? 0.58 + weightRatio * 0.37
                : dimmed
                  ? 0.045
                  : 0.1 + weightRatio * 0.18;

              return (
                <path
                  key={`${edge.source}|${edge.target}`}
                  d={`M${src.x.toFixed(1)},${src.y.toFixed(1)} Q${ctrlX.toFixed(1)},${ctrlY.toFixed(1)} ${dst.x.toFixed(1)},${dst.y.toFixed(1)}`}
                  fill="none"
                  stroke={isIncident ? '#ea2845' : 'currentColor'}
                  strokeWidth={strokeWidth}
                  strokeOpacity={strokeOpacity}
                  className="transition-opacity duration-150"
                />
              );
            })}
          </g>

          {/* Nodes and radial labels */}
          <g>
            {positionedNodes.map((item) => {
              const isSelected = highlightedName === item.node.name;
              const isNeighbor =
                highlightedName !== null &&
                incidentNeighbors.has(item.node.name);
              const dimmed =
                highlightedName !== null && !isSelected && !isNeighbor;
              const isTopThree = item.idx < 3;
              const normRatio = item.node.normalizedBetweenness / maxNorm;

              const nodeFill = isSelected
                ? '#ea2845'
                : isTopThree && !dimmed
                  ? '#ea2845'
                  : 'var(--graphite-slab)';

              const nodeFillOpacity = isSelected
                ? 1
                : isTopThree && !dimmed
                  ? 0.85
                  : 1;

              const nodeStroke =
                isSelected || isNeighbor || isTopThree
                  ? '#ea2845'
                  : 'currentColor';

              const nodeStrokeOpacity = isSelected
                ? 1
                : isNeighbor
                  ? 0.9
                  : dimmed
                    ? 0.15
                    : 0.38;

              return (
                <g
                  key={item.node.name}
                  className="cursor-pointer"
                  onMouseEnter={() => onHoverTeacher(item.node.name)}
                  onMouseLeave={() => onHoverTeacher(null)}
                  onClick={() => onTogglePinTeacher(item.node.name)}
                  opacity={dimmed ? 0.28 : 1}
                >
                  {/* Invisible generous hit target */}
                  <circle
                    cx={item.x}
                    cy={item.y}
                    r={Math.max(item.radius + 7, 16)}
                    fill="transparent"
                  />

                  {isSelected && (
                    <circle
                      cx={item.x}
                      cy={item.y}
                      r={item.radius + 4}
                      fill="none"
                      stroke="#ea2845"
                      strokeWidth={1.25}
                      strokeOpacity={0.55}
                    />
                  )}

                  <circle
                    cx={item.x}
                    cy={item.y}
                    r={item.radius}
                    fill={nodeFill}
                    fillOpacity={nodeFillOpacity}
                    stroke={nodeStroke}
                    strokeWidth={isSelected ? 2 : 1.35}
                    strokeOpacity={nodeStrokeOpacity}
                  />

                  {/* Rank numeral inside larger nodes */}
                  {item.radius >= 10 && (
                    <text
                      x={item.x}
                      y={item.y + 3.5}
                      textAnchor="middle"
                      fill={
                        isSelected || (isTopThree && !dimmed)
                          ? '#ffffff'
                          : 'currentColor'
                      }
                      fillOpacity={
                        isSelected || (isTopThree && !dimmed)
                          ? 0.95
                          : 0.55 + normRatio * 0.35
                      }
                      fontSize="9.5"
                      fontWeight={600}
                    >
                      {item.idx + 1}
                    </text>
                  )}

                  <text
                    x={item.lx}
                    y={item.ly + 3.5}
                    textAnchor={item.textAnchor}
                    fill="currentColor"
                    fillOpacity={isSelected ? 1 : isNeighbor ? 0.92 : 0.72}
                    fontSize={isSelected ? '11.5' : '10.5'}
                    fontWeight={isSelected ? 600 : 400}
                  >
                    {truncateLabel(item.node.shortName)}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Crisp contextual node inspector */}
      <div className="rounded-[var(--radius-control)] border border-white/10 bg-[#181818] px-4 py-3 text-[12px]">
        {activeNode ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-medium text-white">{activeNode.name}</div>
              <div className="flex items-center gap-3 tabular-nums">
                <span className="text-[#9b9a9a]">
                  <MathFormula tex="C_B(v)" /> ={' '}
                  <strong className="font-medium text-[#ea2845]">
                    {activeNode.normalizedBetweenness.toFixed(4)}
                  </strong>
                </span>
                <span className="text-[#9b9a9a]">
                  raw:{' '}
                  <span className="text-white">
                    {activeNode.betweenness.toFixed(1)}
                  </span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums text-[#9b9a9a]">
              <span>
                Групп:{' '}
                <span className="text-white">{activeNode.groupsCount}</span>
              </span>
              <span>
                Степень (deg):{' '}
                <span className="text-white">{activeNode.degree}</span>
              </span>
              <span>
                Связей в топ-{nodes.length}:{' '}
                <span className="text-white">{incidentCount}</span>
              </span>
              <span>
                Факультетов:{' '}
                <span className="text-white">{activeNode.facultiesCount}</span>
              </span>
            </div>

            {activeNode.faculties.length > 0 && (
              <div className="truncate text-[11px] text-[#9b9a9a]" title={activeNode.faculties.join(' · ')}>
                Факультеты: {activeNode.faculties.join(' · ')}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[#9b9a9a]">
            <span>
              Наведите или нажмите на узел графа, чтобы подсветить связи и
              метрику центральности <MathFormula tex="C_B(v)" />.
            </span>
            <span className="tabular-nums text-[11px]">
              {nodes.length} узлов · {edges.length} рёбер
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function CampusAnalytics({ onSelectGroup }: CampusAnalyticsProps) {
  const [payload, setPayload] = useState<CampusAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Section 1 state
  const [selectedBuilding, setSelectedBuilding] = useState<string>('Все');

  // Section 2 state
  const [selectedFaculty, setSelectedFaculty] = useState<string>('ALL');
  const [facultyMenuOpen, setFacultyMenuOpen] = useState(false);
  const [rankMode, setRankMode] = useState<RankMode>('worst');
  const facultyDropdownRef = useRef<HTMLDivElement | null>(null);

  // Section 3 state
  const [hoveredTeacher, setHoveredTeacher] = useState<string | null>(null);
  const [pinnedTeacher, setPinnedTeacher] = useState<string | null>(null);

  const requestIdRef = useRef(0);

  const loadAnalytics = useCallback(async (forceRefresh: boolean) => {
    const reqId = ++requestIdRef.current;
    if (forceRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const url = forceRefresh
        ? '/api/mlai/campus?refresh=1'
        : '/api/mlai/campus';
      const response = await fetch(url, { cache: 'no-store' });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data?.error === 'string'
            ? data.error
            : `HTTP ${response.status}`
        );
      }

      if (reqId === requestIdRef.current) {
        setPayload(data as CampusAnalyticsPayload);
      }
    } catch (err) {
      if (reqId === requestIdRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : 'Не удалось загрузить аналитику университета'
        );
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    loadAnalytics(false);
  }, [loadAnalytics]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        facultyDropdownRef.current &&
        !facultyDropdownRef.current.contains(event.target as Node)
      ) {
        setFacultyMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const activeHeatmap: BuildingHeatmap = useMemo(() => {
    const found = payload?.buildingHeatmaps.find(
      (b) => b.building === selectedBuilding
    );
    if (found) return found;
    return {
      building: selectedBuilding,
      totalSlots: 0,
      peakCount: 0,
      peakDay: '—',
      peakTime: '—',
      idlePercent: 100,
      matrix: Array.from({ length: WEEKDAYS.length }, () =>
        Array.from({ length: HEATMAP_SLOTS.length }, () => 0)
      ),
    };
  }, [payload, selectedBuilding]);

  const rankedGroups = useMemo(() => {
    if (!payload) return [];
    const base =
      selectedFaculty === 'ALL'
        ? payload.groupRankings
        : payload.groupRankings.filter((g) => g.faculty === selectedFaculty);

    const sorted = [...base].sort((a, b) => {
      if (rankMode === 'worst') {
        if (a.efficiencyScore !== b.efficiencyScore) {
          return a.efficiencyScore - b.efficiencyScore;
        }
        return b.totalLoss - a.totalLoss;
      }
      if (b.efficiencyScore !== a.efficiencyScore) {
        return b.efficiencyScore - a.efficiencyScore;
      }
      return a.totalLoss - b.totalLoss;
    });

    return sorted.slice(0, 12);
  }, [payload, selectedFaculty, rankMode]);

  const topTeachers = useMemo(
    () => (payload ? payload.teacherCentrality.slice(0, 15) : []),
    [payload]
  );

  const maxTeacherBetweenness = useMemo(
    () =>
      Math.max(
        ...topTeachers.map((t) => t.normalizedBetweenness),
        0.0001
      ),
    [topTeachers]
  );

  const topGraphNodeNames = useMemo(
    () => new Set(payload?.topGraphNodes.map((n) => n.name) ?? []),
    [payload]
  );

  const handleTogglePinTeacher = useCallback((name: string) => {
    setPinnedTeacher((prev) => (prev === name ? null : name));
  }, []);

  if (loading && !payload) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] px-6 py-20 text-center">
        <Loader2 className="h-5 w-5 animate-spin text-[#ea2845]" />
        <p className="max-w-[560px] text-[13px] text-[#9b9a9a]">
          Анализируем граф всех 438 групп ТГТУ (~20–30 сек при первом запуске,
          далее из кеша)...
        </p>
      </div>
    );
  }

  if (error && !payload) {
    return (
      <div className="flex flex-col items-start justify-between gap-4 rounded-[var(--radius-frame)] border border-[#ea2845]/40 bg-[#0b0b0b] p-5 sm:flex-row sm:items-center">
        <div className="text-[13px] text-white">
          <span className="mr-2 font-medium text-[#ea2845]">[Ошибка]</span>
          {error}
        </div>
        <button
          type="button"
          onClick={() => loadAnalytics(true)}
          className="inline-flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] border border-white/20 bg-[#181818] px-3.5 py-2 text-[12px] font-medium text-white transition-colors hover:bg-[#1e1c1c]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Повторить</span>
        </button>
      </div>
    );
  }

  if (!payload) return null;

  const parityLabel =
    payload.weekParity === 'blue'
      ? 'Синяя неделя'
      : payload.weekParity === 'red'
        ? 'Красная неделя'
        : 'Актуальная неделя';

  return (
    <div className="space-y-8">
      {/* Top Status & Refresh Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[12px] tabular-nums text-[#9b9a9a]">
          <span className="inline-flex items-center gap-2 font-medium text-white">
            <span
              className={`h-2 w-2 rounded-full ${
                payload.weekParity === 'red' ? 'bg-[#ea2845]' : 'bg-[#60a5fa]'
              }`}
            />
            {parityLabel}
          </span>
          <span>
            Проанализировано групп:{' '}
            <strong className="font-medium text-white">
              {payload.totalGroupsAnalyzed}
            </strong>
          </span>
          <span>
            Преподавателей в графе:{' '}
            <strong className="font-medium text-white">
              {payload.totalTeachersAnalyzed}
            </strong>
          </span>
          {payload.fetchedAt && (
            <span>Обновлено в {formatFetchedTime(payload.fetchedAt)}</span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {error && (
            <span className="text-[12px] text-[#ea2845]">{error}</span>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => loadAnalytics(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[#373535] bg-[#181818] px-3 py-1.5 text-[12px] font-medium text-white transition-colors hover:bg-[#1e1c1c] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-[#ea2845] ${
                refreshing ? 'animate-spin' : ''
              }`}
            />
            <span>{refreshing ? 'Обновление...' : 'Обновить данные'}</span>
          </button>
        </div>
      </div>

      {/* Section 1: Campus Building Occupancy Heatmap (6 days x 6 slots) */}
      <section className="overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
        <div className="flex flex-col justify-between gap-4 border-b border-white/15 bg-[#181818] px-5 py-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-[15px] font-medium text-white">
              Тепловая карта нагрузки корпусов (6 дней × 6 пар)
            </h2>
            <p className="mt-0.5 text-[12px] text-[#9b9a9a]">
              Число одновременно занятых аудиторий и потоков по сетке звонков
              ТГТУ
            </p>
          </div>

          <div
            className="inline-flex flex-wrap rounded-[var(--radius-control)] border border-[#373535] bg-[#050303] p-0.5 text-[12px]"
            role="tablist"
            aria-label="Выбор корпуса ТГТУ"
          >
            {BUILDING_TABS.map((bld) => {
              const active = selectedBuilding === bld;
              return (
                <button
                  key={bld}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedBuilding(bld)}
                  className={`cursor-pointer rounded-[var(--radius-item)] px-3 py-1.5 transition-colors ${
                    active
                      ? 'bg-[#1e1c1c] font-medium text-white'
                      : 'text-[#9b9a9a] hover:text-white'
                  }`}
                >
                  {bld}
                </button>
              );
            })}
          </div>
        </div>

        {/* Summary Bar */}
        <div className="grid grid-cols-1 divide-y divide-white/10 border-b border-white/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5">
            <div className="text-[11px] text-[#9b9a9a]">Пиковый слот</div>
            <div className="mt-1 text-[14px] font-medium tabular-nums text-white">
              {activeHeatmap.peakDay} · {activeHeatmap.peakTime} ·{' '}
              <span className="text-[#ea2845]">
                {activeHeatmap.peakCount} пар
              </span>
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-[11px] text-[#9b9a9a]">
              Занятых слотов за неделю
            </div>
            <div className="mt-1 text-[14px] font-medium tabular-nums text-white">
              {activeHeatmap.totalSlots}
            </div>
          </div>
          <div className="px-5 py-3.5">
            <div className="text-[11px] text-[#9b9a9a]">
              Простой аудиторного фонда
            </div>
            <div className="mt-1 text-[14px] font-medium tabular-nums text-white">
              {activeHeatmap.idlePercent}%
            </div>
          </div>
        </div>

        {/* 6x6 Matrix Table */}
        <div className="overflow-x-auto p-5">
          <table className="w-full min-w-[520px] border-separate border-spacing-1.5 text-center text-[13px] tabular-nums">
            <thead>
              <tr>
                <th className="w-[82px] px-2 py-2 text-left text-[12px] font-medium text-[#9b9a9a]">
                  Время
                </th>
                {WEEKDAYS.map((day) => (
                  <th
                    key={day}
                    className="px-2 py-2 text-[12px] font-medium text-[#9b9a9a]"
                    title={day}
                  >
                    {WEEKDAYS_SHORT[day] ?? day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {HEATMAP_SLOTS.map((slotTime, slotIdx) => (
                <tr key={slotTime}>
                  <td className="px-2 py-2.5 text-left text-[12px] font-medium text-[#9b9a9a]">
                    {slotTime}
                  </td>
                  {WEEKDAYS.map((day, dayIdx) => {
                    const count = activeHeatmap.matrix[dayIdx]?.[slotIdx] ?? 0;
                    const alpha =
                      count === 0 || activeHeatmap.peakCount === 0
                        ? 0
                        : (count / activeHeatmap.peakCount) * 0.55;
                    const isPeak =
                      activeHeatmap.peakCount > 0 &&
                      count === activeHeatmap.peakCount;

                    return (
                      <td
                        key={`${day}-${slotTime}`}
                        title={`${selectedBuilding} · ${day}, ${slotTime}: ${count} пар`}
                        style={{
                          backgroundColor:
                            alpha > 0
                              ? `rgba(234, 40, 69, ${alpha.toFixed(3)})`
                              : 'transparent',
                        }}
                        className={`rounded-[var(--radius-item)] border px-2 py-2.5 transition-colors ${
                          isPeak
                            ? 'border-[#ea2845] font-semibold text-white'
                            : count > 0
                              ? 'border-white/10 font-medium text-white'
                              : 'border-white/[0.06] text-[#9b9a9a]/60'
                        }`}
                      >
                        {count}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9b9a9a]">
            <span>
              Корпус: <strong className="font-medium text-white">{selectedBuilding}</strong>
            </span>
            <div className="flex items-center gap-2 tabular-nums">
              <span>0</span>
              <div className="flex items-center gap-1">
                {[0, 0.14, 0.28, 0.42, 0.55].map((a) => (
                  <span
                    key={a}
                    className="h-3 w-5 rounded-[2px] border border-white/10"
                    style={{
                      backgroundColor:
                        a === 0 ? 'transparent' : `rgba(234, 40, 69, ${a})`,
                    }}
                  />
                ))}
              </div>
              <span>{activeHeatmap.peakCount} пар</span>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Group Schedule Rankings (All TSTU Groups) */}
      <section className="overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
        <div className="flex flex-col justify-between gap-4 border-b border-white/15 bg-[#181818] px-5 py-4 lg:flex-row lg:items-center">
          <div>
            <h2 className="font-display text-[15px] font-medium text-white">
              Рейтинг расписаний групп (все {payload.totalGroupsAnalyzed} групп
              ТГТУ)
            </h2>
            <p className="mt-0.5 text-[12px] text-[#9b9a9a]">
              Нажмите на строку группы, чтобы сразу перейти к её оптимизации
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Faculty Filter Dropdown */}
            <div ref={facultyDropdownRef} className="relative min-w-[210px]">
              <button
                type="button"
                onClick={() => setFacultyMenuOpen((prev) => !prev)}
                className="flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[#373535] bg-[#050303] px-3 text-[12px] text-white transition-colors hover:border-white/20"
              >
                <span className="truncate">
                  {selectedFaculty === 'ALL'
                    ? 'Все факультеты'
                    : selectedFaculty}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-[#9b9a9a] transition-transform ${
                    facultyMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {facultyMenuOpen && (
                <div className="dropdown-popover absolute right-0 left-0 z-30 mt-1.5 max-h-[260px] overflow-y-auto rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b] p-1 shadow-[0_16px_40px_rgba(0,0,0,0.65)]">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFaculty('ALL');
                      setFacultyMenuOpen(false);
                    }}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-[var(--radius-item)] px-2.5 py-2 text-left text-[12px] transition-colors ${
                      selectedFaculty === 'ALL'
                        ? 'bg-[#1e1c1c] font-medium text-white'
                        : 'text-[#9b9a9a] hover:bg-white/[0.04] hover:text-white'
                    }`}
                  >
                    <span>Все факультеты</span>
                    <span className="tabular-nums text-[11px] opacity-75">
                      {payload.totalGroupsAnalyzed}
                    </span>
                  </button>

                  {payload.faculties.map((faculty) => {
                    const summary = payload.facultySummaries.find(
                      (f) => f.faculty === faculty
                    );
                    const active = selectedFaculty === faculty;
                    return (
                      <button
                        key={faculty}
                        type="button"
                        onClick={() => {
                          setSelectedFaculty(faculty);
                          setFacultyMenuOpen(false);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-item)] px-2.5 py-2 text-left text-[12px] transition-colors ${
                          active
                            ? 'bg-[#1e1c1c] font-medium text-white'
                            : 'text-[#9b9a9a] hover:bg-white/[0.04] hover:text-white'
                        }`}
                      >
                        <span className="truncate">{faculty}</span>
                        {summary && (
                          <span className="shrink-0 tabular-nums text-[11px] opacity-75">
                            {summary.groupsCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Worst / Best Toggle */}
            <div className="inline-flex rounded-[var(--radius-control)] border border-[#373535] bg-[#050303] p-0.5 text-[12px]">
              <button
                type="button"
                onClick={() => setRankMode('worst')}
                className={`cursor-pointer rounded-[var(--radius-item)] px-3 py-1.5 transition-colors ${
                  rankMode === 'worst'
                    ? 'bg-[#1e1c1c] font-medium text-white'
                    : 'text-[#9b9a9a] hover:text-white'
                }`}
              >
                Антирейтинг (самые тяжёлые)
              </button>
              <button
                type="button"
                onClick={() => setRankMode('best')}
                className={`cursor-pointer rounded-[var(--radius-item)] px-3 py-1.5 transition-colors ${
                  rankMode === 'best'
                    ? 'bg-[#1e1c1c] font-medium text-white'
                    : 'text-[#9b9a9a] hover:text-white'
                }`}
              >
                Топ (самые удачные)
              </button>
            </div>
          </div>
        </div>

        {/* Faculty Average Efficiency Bars */}
        {payload.facultySummaries.length > 0 && (
          <div className="border-b border-white/10 px-5 py-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <span className="font-medium text-white">
                Средняя эффективность <MathFormula tex="E(S)" /> по факультетам
              </span>
              {selectedFaculty !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedFaculty('ALL')}
                  className="cursor-pointer text-[11px] text-[#ea2845] hover:underline"
                >
                  Сбросить фильтр ({selectedFaculty})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-2.5 md:grid-cols-2">
              {payload.facultySummaries.map((item) => {
                const isSelected = selectedFaculty === item.faculty;
                const widthPct = Math.max(
                  2,
                  Math.min(100, item.avgEfficiency)
                );

                return (
                  <button
                    key={item.faculty}
                    type="button"
                    onClick={() =>
                      setSelectedFaculty((prev) =>
                        prev === item.faculty ? 'ALL' : item.faculty
                      )
                    }
                    className={`group flex w-full cursor-pointer flex-col gap-1.5 rounded-[var(--radius-item)] px-2.5 py-1.5 text-left transition-colors ${
                      isSelected
                        ? 'bg-[#1e1c1c]'
                        : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[12px]">
                      <span
                        className="truncate text-white"
                        title={item.faculty}
                      >
                        {item.faculty}
                      </span>
                      <span className="shrink-0 tabular-nums text-[#9b9a9a]">
                        <span className="mr-2 text-[11px]">
                          {item.groupsCount} гр.
                        </span>
                        <strong className="font-medium text-white">
                          {item.avgEfficiency.toFixed(1)}%
                        </strong>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#181818]">
                      <div
                        className={`h-full rounded-[2px] transition-all ${
                          isSelected
                            ? 'bg-[#ea2845]'
                            : item.avgEfficiency < 65
                              ? 'bg-[#ea2845]/80'
                              : 'bg-white/65 group-hover:bg-[#ea2845]'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Top-12 Group Ranking Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-white/10 text-[12px] text-[#9b9a9a]">
                <th className="px-5 py-3 font-medium">Группа</th>
                <th className="px-3 py-3 font-medium">Факультет</th>
                <th className="px-3 py-3 text-right font-medium">
                  <MathFormula tex="E(S)" />
                </th>
                <th className="px-3 py-3 text-right font-medium">
                  Внимание <MathFormula tex="\bar{\eta}" />
                </th>
                <th className="px-3 py-3 text-right font-medium">Переезды</th>
                <th className="px-3 py-3 text-right font-medium">DAG</th>
                <th className="px-5 py-3 text-right font-medium">Окна</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] tabular-nums">
              {rankedGroups.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-[13px] text-[#9b9a9a]"
                  >
                    Для выбранного факультета группы не найдены.
                  </td>
                </tr>
              ) : (
                rankedGroups.map((item, idx) => (
                  <tr
                    key={item.id}
                    onClick={() => onSelectGroup?.(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectGroup?.(item.id);
                      }
                    }}
                    tabIndex={onSelectGroup ? 0 : undefined}
                    role={onSelectGroup ? 'button' : undefined}
                    className={`group transition-colors ${
                      onSelectGroup
                        ? 'cursor-pointer hover:bg-white/[0.04] focus:bg-white/[0.04] focus:outline-none'
                        : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <td className="px-5 py-3 font-medium text-white">
                      <span className="inline-flex items-center gap-2">
                        <span className="w-5 text-[11px] text-[#9b9a9a]">
                          {idx + 1}.
                        </span>
                        <span>{item.name}</span>
                        {onSelectGroup && (
                          <ArrowUpRight className="h-3.5 w-3.5 text-[#9b9a9a] opacity-0 transition-opacity group-hover:text-[#ea2845] group-hover:opacity-100" />
                        )}
                      </span>
                    </td>
                    <td
                      className="max-w-[240px] truncate px-3 py-3 text-[12px] text-[#9b9a9a]"
                      title={item.faculty}
                    >
                      {item.faculty}
                    </td>
                    <td className="px-3 py-3 text-right font-medium">
                      <span
                        className={
                          item.efficiencyScore < 55
                            ? 'text-[#ea2845]'
                            : item.efficiencyScore < 72
                              ? 'text-[#f59e0b]'
                              : 'text-white'
                        }
                      >
                        {item.efficiencyScore.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right text-white">
                      {item.predictedRetention.toFixed(1)}%
                    </td>
                    <td className="px-3 py-3 text-right text-[#9b9a9a]">
                      <span
                        className={
                          item.transitMinutes >= 30
                            ? 'font-medium text-[#ea2845]'
                            : item.transitMinutes > 0
                              ? 'text-white'
                              : ''
                        }
                      >
                        {item.transitMinutes} мин
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <span
                        className={
                          item.dagInversions > 0
                            ? 'font-medium text-[#ea2845]'
                            : 'text-[#9b9a9a]'
                        }
                      >
                        {item.dagInversions}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className={
                          item.gapCount > 0
                            ? 'font-medium text-[#f59e0b]'
                            : 'text-[#9b9a9a]'
                        }
                      >
                        {item.gapCount}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Teacher Bottleneck Graph (Brandes Betweenness Centrality) */}
      <section className="overflow-hidden rounded-[var(--radius-frame)] border border-[#373535] bg-[#0b0b0b]">
        <div className="border-b border-white/15 bg-[#181818] px-5 py-4">
          <h2 className="font-display text-[15px] font-medium text-white">
            Граф «узких мест» преподавателей (Brandes Betweenness Centrality)
          </h2>
          <p className="mt-0.5 text-[12px] text-[#9b9a9a]">
            Узлы-мосты с наибольшим числом кратчайших путей между факультетами:
            перенос их пар создаёт каскад ограничений по всему университету
          </p>
        </div>

        <div className="grid grid-cols-1 divide-y divide-white/10 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          {/* Left: Interactive SVG Circular Network Graph */}
          <div className="p-5 lg:col-span-6">
            <TeacherNetworkGraph
              nodes={payload.topGraphNodes}
              edges={payload.topGraphEdges}
              activeTeacherName={hoveredTeacher}
              pinnedTeacherName={pinnedTeacher}
              onHoverTeacher={setHoveredTeacher}
              onTogglePinTeacher={handleTogglePinTeacher}
            />
          </div>

          {/* Right: Top-15 Ranked Centrality Table */}
          <div className="overflow-x-auto lg:col-span-6">
            <table className="w-full min-w-[460px] border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-white/10 text-[11.5px] text-[#9b9a9a]">
                  <th className="px-4 py-3 font-medium">Преподаватель</th>
                  <th className="px-2.5 py-3 text-right font-medium">
                    Факультетов
                  </th>
                  <th className="px-2.5 py-3 text-right font-medium">Групп</th>
                  <th className="px-2.5 py-3 text-right font-medium">
                    Степень (deg)
                  </th>
                  <th className="px-4 py-3 text-right font-medium">
                    <MathFormula tex="C_B(v)" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {topTeachers.map((teacher, idx) => {
                  const inGraph = topGraphNodeNames.has(teacher.name);
                  const isHighlighted =
                    (hoveredTeacher ?? pinnedTeacher) === teacher.name;
                  const barPct = Math.max(
                    3,
                    (teacher.normalizedBetweenness / maxTeacherBetweenness) *
                      100
                  );

                  return (
                    <tr
                      key={teacher.name}
                      onMouseEnter={() => {
                        if (inGraph) setHoveredTeacher(teacher.name);
                      }}
                      onMouseLeave={() => setHoveredTeacher(null)}
                      onClick={() => {
                        if (inGraph) handleTogglePinTeacher(teacher.name);
                      }}
                      className={`transition-colors ${
                        inGraph ? 'cursor-pointer' : ''
                      } ${
                        isHighlighted
                          ? 'bg-[#1e1c1c]'
                          : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <td
                        className="px-4 py-2.5 font-medium text-white"
                        title={`${teacher.name} (${teacher.faculties.join(', ')})`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span className="w-4 text-[11px] text-[#9b9a9a]">
                            {idx + 1}
                          </span>
                          <span className="truncate max-w-[165px]">
                            {teacher.shortName}
                          </span>
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-[#9b9a9a]">
                        <span
                          className={
                            teacher.facultiesCount >= 3
                              ? 'font-medium text-white'
                              : ''
                          }
                        >
                          {teacher.facultiesCount}
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-white">
                        {teacher.groupsCount}
                      </td>
                      <td className="px-2.5 py-2.5 text-right text-[#9b9a9a]">
                        {teacher.degree}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2.5">
                          <div className="hidden h-1.5 w-14 overflow-hidden rounded-[2px] bg-[#181818] sm:block">
                            <div
                              className="h-full rounded-[2px] bg-[#ea2845]"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                          <span className="w-[46px] text-right font-medium text-white">
                            {teacher.normalizedBetweenness.toFixed(4)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Brandes Betweenness Centrality Formula Card */}
        <div className="border-t border-white/10 bg-[#181818] px-5 py-4">
          <div className="rounded-[var(--radius-control)] border border-white/10 bg-[#0b0b0b] p-4">
            <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
              <div className="max-w-[520px] space-y-1 text-[12px] text-[#9b9a9a]">
                <div className="font-medium text-white">
                  Центральность по посредничеству (алгоритм Брандеса, O(|V||E|))
                </div>
                <p>
                  Метрика измеряет долю кратчайших путей{' '}
                  <MathFormula tex="\sigma_{st}(v) / \sigma_{st}" /> в графе
                  совместной занятости преподавателей, проходящих через вершину{' '}
                  <MathFormula tex="v" />, с нормировкой на{' '}
                  <MathFormula tex="(|V|-1)(|V|-2)/2" />.
                </p>
              </div>
              <div className="shrink-0 text-white/90">
                <MathFormula
                  displayMode
                  tex="C_B(v) = \sum_{s \neq v \neq t} \frac{\sigma_{st}(v)}{\sigma_{st}}"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
