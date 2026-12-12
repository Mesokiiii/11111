// # Граф преподавателей и центральность по Брандесу
// # Назначение: Строит неориентированный граф совместного ведения групп преподавателями и вычисляет точную центральность посредничества (Betweenness Centrality) алгоритмом Брандеса.
// # Методы и экспорты: TeacherGraphInput, TeacherCentralityResult, computeBrandesBetweenness, computeTeacherCentrality

import { formatTeacherShortName } from '@/lib/tstu/teachers';
import type { GraphEdge, TeacherCentralityItem } from './types';

export interface TeacherGraphInput {
  teacherGroupMap: Map<string, Set<string>>;
  teacherFacultyMap: Map<string, Set<string>>;
}

export interface TeacherCentralityResult {
  teacherCentrality: TeacherCentralityItem[];
  topGraphNodes: TeacherCentralityItem[];
  topGraphEdges: GraphEdge[];
}

interface TeacherMeta {
  index: number;
  name: string;
  shortName: string;
  faculties: Set<string>;
  groups: Set<string>;
}

/**
 * Exact Brandes' algorithm for unweighted undirected Betweenness Centrality.
 * Safe on disconnected graphs (each connected component is traversed cleanly).
 */
export function computeBrandesBetweenness(adj: number[][]): Float64Array {
  const n = adj.length;
  const betweenness = new Float64Array(n);
  if (n <= 2) return betweenness;

  const queue = new Int32Array(n);
  const stack = new Int32Array(n);
  const dist = new Int32Array(n);
  const sigma = new Float64Array(n);
  const delta = new Float64Array(n);
  const pred: number[][] = Array.from({ length: n }, () => []);

  for (let s = 0; s < n; s += 1) {
    dist.fill(-1);
    sigma.fill(0);
    delta.fill(0);
    for (let i = 0; i < n; i += 1) {
      pred[i].length = 0;
    }

    dist[s] = 0;
    sigma[s] = 1;

    let head = 0;
    let tail = 0;
    let stackTop = 0;
    queue[tail++] = s;

    while (head < tail) {
      const v = queue[head++];
      stack[stackTop++] = v;

      const neighbors = adj[v];
      const nextDist = dist[v] + 1;

      for (let i = 0; i < neighbors.length; i += 1) {
        const w = neighbors[i];
        if (dist[w] < 0) {
          dist[w] = nextDist;
          queue[tail++] = w;
        }
        if (dist[w] === nextDist) {
          sigma[w] += sigma[v];
          pred[w].push(v);
        }
      }
    }

    while (stackTop > 0) {
      const w = stack[--stackTop];
      const preds = pred[w];
      const coeff = (1 + delta[w]) / sigma[w];

      for (let i = 0; i < preds.length; i += 1) {
        const v = preds[i];
        delta[v] += sigma[v] * coeff;
      }

      if (w !== s) {
        betweenness[w] += delta[w];
      }
    }
  }

  // Undirected graph: each unordered pair {u, v} is counted twice
  for (let i = 0; i < n; i += 1) {
    betweenness[i] /= 2;
  }

  return betweenness;
}

/**
 * Builds the teacher co-occurrence graph from teacher->groups and teacher->faculties maps
 * and computes exact unweighted undirected Brandes' Betweenness Centrality.
 */
export function computeTeacherCentrality(
  teacherGroupMap: Map<string, Set<string>>,
  teacherFacultyMap: Map<string, Set<string>>
): TeacherCentralityResult {
  const teachersByName = new Map<string, TeacherMeta>();
  const teachersList: TeacherMeta[] = [];

  for (const [name, groups] of teacherGroupMap.entries()) {
    const meta: TeacherMeta = {
      index: teachersList.length,
      name,
      shortName: formatTeacherShortName(name),
      faculties: teacherFacultyMap.get(name) ?? new Set<string>(),
      groups,
    };
    teachersByName.set(name, meta);
    teachersList.push(meta);
  }

  // Invert teacher->groups to group->teacherIndices (indices stay strictly ascending)
  const groupToTeachers = new Map<string, number[]>();
  for (const meta of teachersList) {
    for (const groupName of meta.groups) {
      let members = groupToTeachers.get(groupName);
      if (!members) {
        members = [];
        groupToTeachers.set(groupName, members);
      }
      members.push(meta.index);
    }
  }

  // Accumulate co-occurrence edge weights across shared student groups
  const edgeWeights = new Map<string, number>();
  for (const members of groupToTeachers.values()) {
    if (members.length <= 1) continue;
    for (let a = 0; a < members.length; a += 1) {
      for (let b = a + 1; b < members.length; b += 1) {
        const key = `${members[a]}|${members[b]}`;
        edgeWeights.set(key, (edgeWeights.get(key) ?? 0) + 1);
      }
    }
  }

  const nTeachers = teachersList.length;
  const adj: number[][] = Array.from({ length: nTeachers }, () => []);
  for (const key of edgeWeights.keys()) {
    const sep = key.indexOf('|');
    const u = Number.parseInt(key.slice(0, sep), 10);
    const v = Number.parseInt(key.slice(sep + 1), 10);
    adj[u].push(v);
    adj[v].push(u);
  }

  const rawBetweenness = computeBrandesBetweenness(adj);
  const normDenominator =
    nTeachers > 2 ? ((nTeachers - 1) * (nTeachers - 2)) / 2 : 1;

  const allCentrality: TeacherCentralityItem[] = teachersList.map((meta) => {
    const raw = rawBetweenness[meta.index] ?? 0;
    const normalized =
      nTeachers > 2 ? Math.min(1, Math.max(0, raw / normDenominator)) : 0;
    const sortedFaculties = Array.from(meta.faculties).sort((a, b) =>
      a.localeCompare(b, 'ru')
    );

    return {
      name: meta.name,
      shortName: meta.shortName,
      faculties: sortedFaculties,
      facultiesCount: sortedFaculties.length,
      groupsCount: meta.groups.size,
      degree: adj[meta.index].length,
      betweenness: Math.round(raw * 100) / 100,
      normalizedBetweenness: Math.round(normalized * 10000) / 10000,
    };
  });

  allCentrality.sort((a, b) => {
    if (b.betweenness !== a.betweenness) {
      return b.betweenness - a.betweenness;
    }
    if (b.facultiesCount !== a.facultiesCount) {
      return b.facultiesCount - a.facultiesCount;
    }
    if (b.groupsCount !== a.groupsCount) {
      return b.groupsCount - a.groupsCount;
    }
    if (b.degree !== a.degree) {
      return b.degree - a.degree;
    }
    return a.name.localeCompare(b.name, 'ru');
  });

  const teacherCentrality = allCentrality.slice(0, 30);
  const topGraphNodes = allCentrality.slice(0, 14);

  const topIndexByName = new Map<string, number>();
  for (const node of topGraphNodes) {
    const meta = teachersByName.get(node.name);
    if (meta) {
      topIndexByName.set(node.name, meta.index);
    }
  }

  const topGraphEdges: GraphEdge[] = [];
  for (let i = 0; i < topGraphNodes.length; i += 1) {
    const idxA = topIndexByName.get(topGraphNodes[i].name);
    if (idxA === undefined) continue;

    for (let j = i + 1; j < topGraphNodes.length; j += 1) {
      const idxB = topIndexByName.get(topGraphNodes[j].name);
      if (idxB === undefined) continue;

      const lo = Math.min(idxA, idxB);
      const hi = Math.max(idxA, idxB);
      const weight = edgeWeights.get(`${lo}|${hi}`);
      if (weight && weight > 0) {
        topGraphEdges.push({
          source: topGraphNodes[i].name,
          target: topGraphNodes[j].name,
          weight,
        });
      }
    }
  }

  topGraphEdges.sort((a, b) => b.weight - a.weight);

  return {
    teacherCentrality,
    topGraphNodes,
    topGraphEdges,
  };
}
