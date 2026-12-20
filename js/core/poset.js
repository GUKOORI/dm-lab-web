/**
 * @fileoverview Pure Mathematical Engine for Posets & Hasse Diagrams
 * Zero DOM dependencies. Handles partial order validation, reflexive/transitive
 * reduction, bottom-up topological layering, subset bounds (UB/LB/LUB/GLB),
 * extremal elements, and lattice determination.
 */

/**
 * Create an n×n zero boolean matrix.
 * @param {number} n
 * @returns {number[][]}
 */
function createZeroMatrix(n) {
  return Array.from({ length: n }, () => new Array(n).fill(0));
}

/**
 * Clone a 2D matrix.
 * @param {number[][]} m
 * @returns {number[][]}
 */
function cloneMatrix(m) {
  return m.map((row) => row.slice());
}

/**
 * Compute reflexive-transitive closure via Warshall's algorithm.
 * @param {number[][]} raw
 * @returns {number[][]}
 */
function computeReflexiveTransitiveClosure(raw) {
  const n = raw.length;
  const m = cloneMatrix(raw);
  for (let i = 0; i < n; i++) {
    m[i][i] = 1;
  }
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < n; i++) {
      if (!m[i][k]) continue;
      for (let j = 0; j < n; j++) {
        if (m[k][j]) m[i][j] = 1;
      }
    }
  }
  return m;
}

/**
 * Find a directed cycle of length >= 2 in a raw matrix (witness to antisymmetry violation).
 * @param {number[][]} raw
 * @returns {number[] | null} array of node indices forming a cycle [v0, v1, ..., v0], or null
 */
function findCycleLengthAtLeast2(raw) {
  const n = raw.length;
  const color = new Array(n).fill(0); // 0=unvisited, 1=visiting, 2=done
  const parent = new Array(n).fill(-1);

  for (let start = 0; start < n; start++) {
    if (color[start] !== 0) continue;
    const stack = [{ u: start, nextIdx: 0 }];
    color[start] = 1;

    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      let advanced = false;
      for (let v = top.nextIdx; v < n; v++) {
        top.nextIdx = v + 1;
        if (v === top.u || !raw[top.u][v]) continue;
        if (color[v] === 1) {
          // Reconstruct cycle v -> ... -> top.u -> v
          const cycle = [v];
          let cur = top.u;
          while (cur !== v && cur !== -1) {
            cycle.push(cur);
            cur = parent[cur];
          }
          cycle.reverse();
          cycle.push(v);
          return cycle;
        }
        if (color[v] === 0) {
          color[v] = 1;
          parent[v] = top.u;
          stack.push({ u: v, nextIdx: 0 });
          advanced = true;
          break;
        }
      }
      if (!advanced) {
        color[top.u] = 2;
        stack.pop();
      }
    }
  }
  return null;
}

/**
 * Validate whether a directed graph (nodes, edges) defines a valid partial order
 * (either directly or via its reflexive-transitive closure without cycles of length >= 2).
 *
 * @param {{id: string, label: string}[]} nodes
 * @param {{from: string, to: string}[]} edges - directed edge from -> to meaning from <= to
 * @returns {object} Validation result, closure matrix, cover edges, and removed edge stats
 */
export function buildHasseDiagram(nodes, edges) {
  const n = nodes.length;
  const idToIdx = new Map();
  nodes.forEach((node, idx) => idToIdx.set(node.id, idx));

  const raw = createZeroMatrix(n);
  let rawSelfLoops = 0;
  const dedupRawEdges = [];
  const seen = new Set();

  for (const e of edges) {
    const u = idToIdx.get(e.from);
    const v = idToIdx.get(e.to);
    if (u === undefined || v === undefined) continue;
    const key = `${u}->${v}`;
    if (seen.has(key)) continue;
    seen.add(key);
    raw[u][v] = 1;
    dedupRawEdges.push({ from: e.from, to: e.to, u, v });
    if (u === v) rawSelfLoops++;
  }

  // Check properties on raw relation R
  let rawReflexive = true;
  let rawAntisymmetric = true;
  let rawTransitive = true;
  for (let i = 0; i < n; i++) {
    if (!raw[i][i]) rawReflexive = false;
    for (let j = i + 1; j < n; j++) {
      if (raw[i][j] && raw[j][i]) rawAntisymmetric = false;
    }
  }
  outerTrans: for (let i = 0; i < n; i++) {
    for (let k = 0; k < n; k++) {
      if (!raw[i][k]) continue;
      for (let j = 0; j < n; j++) {
        if (raw[k][j] && !raw[i][j]) {
          rawTransitive = false;
          break outerTrans;
        }
      }
    }
  }

  const cycleIdx = findCycleLengthAtLeast2(raw);
  if (cycleIdx) {
    return {
      valid: false,
      isDirectPoset: false,
      rawProperties: {
        reflexive: rawReflexive,
        antisymmetric: false,
        transitive: rawTransitive,
      },
      cycleIds: cycleIdx.map((idx) => nodes[idx].id),
      cycleLabels: cycleIdx.map((idx) => nodes[idx].label),
      error: `违反反对称性：检测到长度 ≥ 2 的有向环 ${cycleIdx.map((i) => nodes[i].label).join(' → ')}`,
      closureMatrix: null,
      coverEdges: [],
      removedSelfLoops: [],
      removedTransitiveEdges: [],
      levels: new Map(),
      maxLevel: 0,
    };
  }

  // Valid DAG -> reflexive-transitive closure forms a unique partial order
  const closure = computeReflexiveTransitiveClosure(raw);

  // Strict order S: closure without diagonal
  const strict = createZeroMatrix(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i !== j && closure[i][j]) strict[i][j] = 1;
    }
  }

  // Transitive reduction (cover relation): (u, v) in S with no k s.t. u < k < v
  const coverMatrix = createZeroMatrix(n);
  const coverEdges = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!strict[i][j]) continue;
      let hasIntermediate = false;
      for (let k = 0; k < n; k++) {
        if (k !== i && k !== j && strict[i][k] && strict[k][j]) {
          hasIntermediate = true;
          break;
        }
      }
      if (!hasIntermediate) {
        coverMatrix[i][j] = 1;
        coverEdges.push({ from: nodes[i].id, to: nodes[j].id, u: i, v: j });
      }
    }
  }

  // Classify removed raw edges
  const removedSelfLoops = [];
  const removedTransitiveEdges = [];
  for (const e of dedupRawEdges) {
    if (e.u === e.v) {
      removedSelfLoops.push({ from: e.from, to: e.to });
    } else if (!coverMatrix[e.u][e.v]) {
      removedTransitiveEdges.push({ from: e.from, to: e.to });
    }
  }

  // Topological layering: minimal elements at level 0 (bottom), larger elements above
  const levelArr = new Array(n).fill(0);
  const inDeg = new Array(n).fill(0);
  for (const e of coverEdges) {
    inDeg[e.v]++;
  }
  const queue = [];
  for (let i = 0; i < n; i++) {
    if (inDeg[i] === 0) queue.push(i);
  }
  let head = 0;
  while (head < queue.length) {
    const u = queue[head++];
    for (let v = 0; v < n; v++) {
      if (!coverMatrix[u][v]) continue;
      if (levelArr[u] + 1 > levelArr[v]) {
        levelArr[v] = levelArr[u] + 1;
      }
      inDeg[v]--;
      if (inDeg[v] === 0) queue.push(v);
    }
  }

  const levels = new Map();
  let maxLevel = 0;
  for (let i = 0; i < n; i++) {
    levels.set(nodes[i].id, levelArr[i]);
    if (levelArr[i] > maxLevel) maxLevel = levelArr[i];
  }

  return {
    valid: true,
    isDirectPoset: rawReflexive && rawAntisymmetric && rawTransitive,
    rawProperties: {
      reflexive: rawReflexive,
      antisymmetric: rawAntisymmetric,
      transitive: rawTransitive,
    },
    cycleIds: null,
    cycleLabels: null,
    error: null,
    closureMatrix: closure,
    coverMatrix,
    coverEdges: coverEdges.map(({ from, to }) => ({ from, to })),
    removedSelfLoops,
    removedTransitiveEdges,
    rawSelfLoopsCount: rawSelfLoops,
    levels,
    maxLevel,
    idToIdx,
  };
}

/**
 * Compute bottom-up layered coordinates (smaller at bottom, larger at top)
 * with 2-pass barycenter ordering to reduce edge crossings.
 *
 * @param {{id: string, label: string}[]} nodes
 * @param {object} hasseResult - output of buildHasseDiagram
 * @param {number} width - Canvas logical width
 * @param {number} height - Canvas logical height
 * @param {number} [padding=56]
 * @returns {Map<string, {x: number, y: number}>}
 */
export function layoutHasse(nodes, hasseResult, width, height, padding = 56) {
  const positions = new Map();
  if (!hasseResult.valid || nodes.length === 0) return positions;

  const { levels, maxLevel, coverEdges } = hasseResult;
  const buckets = Array.from({ length: maxLevel + 1 }, () => []);
  for (const node of nodes) {
    const lv = levels.get(node.id) ?? 0;
    buckets[lv].push(node.id);
  }

  // Initial deterministic sort within each level by numeric value if possible, else label
  const labelMap = new Map(nodes.map((nd) => [nd.id, nd.label]));
  for (const bucket of buckets) {
    bucket.sort((a, b) => {
      const la = labelMap.get(a) || a;
      const lb = labelMap.get(b) || b;
      const na = Number(la);
      const nb = Number(lb);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
      return la.localeCompare(lb, 'zh-CN');
    });
  }

  // Build adjacency lists for barycenter sweeps
  const parentsOf = new Map(nodes.map((nd) => [nd.id, []]));
  const childrenOf = new Map(nodes.map((nd) => [nd.id, []]));
  for (const e of coverEdges) {
    childrenOf.get(e.from)?.push(e.to);
    parentsOf.get(e.to)?.push(e.from);
  }

  const orderIndex = new Map();
  const refreshOrder = () => {
    for (const bucket of buckets) {
      bucket.forEach((id, i) => orderIndex.set(id, i));
    }
  };
  refreshOrder();

  // 2 passes: bottom-up then top-down
  for (let pass = 0; pass < 2; pass++) {
    for (let lv = 1; lv <= maxLevel; lv++) {
      buckets[lv].sort((a, b) => {
        const pa = parentsOf.get(a);
        const pb = parentsOf.get(b);
        const ba = pa.length ? pa.reduce((s, id) => s + (orderIndex.get(id) ?? 0), 0) / pa.length : orderIndex.get(a);
        const bb = pb.length ? pb.reduce((s, id) => s + (orderIndex.get(id) ?? 0), 0) / pb.length : orderIndex.get(b);
        return ba - bb;
      });
      refreshOrder();
    }
    for (let lv = maxLevel - 1; lv >= 0; lv--) {
      buckets[lv].sort((a, b) => {
        const ca = childrenOf.get(a);
        const cb = childrenOf.get(b);
        const ba = ca.length ? ca.reduce((s, id) => s + (orderIndex.get(id) ?? 0), 0) / ca.length : orderIndex.get(a);
        const bb = cb.length ? cb.reduce((s, id) => s + (orderIndex.get(id) ?? 0), 0) / cb.length : orderIndex.get(b);
        return ba - bb;
      });
      refreshOrder();
    }
  }

  const pad =
    typeof padding === 'number'
      ? {
          top: Math.max(padding, 48),
          bottom: Math.max(padding, 60),
          left: Math.min(padding, Math.max(32, Math.floor(width * 0.09))),
          right: Math.min(padding, Math.max(32, Math.floor(width * 0.09))),
        }
      : {
          top: padding.top ?? 52,
          bottom: padding.bottom ?? 60,
          left: padding.left ?? 36,
          right: padding.right ?? 36,
        };

  const usableW = Math.max(width - pad.left - pad.right, 80);
  const usableH = Math.max(height - pad.top - pad.bottom, 80);

  for (let lv = 0; lv <= maxLevel; lv++) {
    const bucket = buckets[lv];
    // level 0 at bottom (height - pad.bottom), maxLevel at top (pad.top)
    const y =
      maxLevel === 0
        ? pad.top + usableH / 2
        : height - pad.bottom - (lv / maxLevel) * usableH;

    const count = bucket.length;
    for (let i = 0; i < count; i++) {
      const x =
        count === 1
          ? width / 2
          : pad.left + ((i + 0.5) / count) * usableW;
      positions.set(bucket[i], { x, y });
    }
  }

  return positions;
}

/**
 * Compute extremal elements (maximal, minimal, greatest, least) for a given subset S
 * (or the entire poset A when subsetIds includes all nodes).
 *
 * @param {{id: string, label: string}[]} nodes
 * @param {number[][]} closureMatrix - n×n partial order matrix M[u][v] === 1 iff u <= v
 * @param {string[]} subsetIds
 * @returns {{maximal: string[], minimal: string[], greatest: string|null, least: string|null}}
 */
export function computeExtremals(nodes, closureMatrix, subsetIds) {
  const idToIdx = new Map(nodes.map((nd, idx) => [nd.id, idx]));
  const indices = [...new Set(subsetIds)]
    .map((id) => idToIdx.get(id))
    .filter((idx) => idx !== undefined);

  if (indices.length === 0) {
    return { maximal: [], minimal: [], greatest: null, least: null };
  }

  const maximal = [];
  const minimal = [];
  let greatest = null;
  let least = null;

  for (const x of indices) {
    let hasStrictlyGreater = false;
    let hasStrictlySmaller = false;
    let isAboveAll = true;
    let isBelowAll = true;

    for (const y of indices) {
      if (x !== y) {
        if (closureMatrix[x][y]) hasStrictlyGreater = true;
        if (closureMatrix[y][x]) hasStrictlySmaller = true;
      }
      if (!closureMatrix[y][x]) isAboveAll = false;
      if (!closureMatrix[x][y]) isBelowAll = false;
    }

    if (!hasStrictlyGreater) maximal.push(nodes[x].id);
    if (!hasStrictlySmaller) minimal.push(nodes[x].id);
    if (isAboveAll) greatest = nodes[x].id;
    if (isBelowAll) least = nodes[x].id;
  }

  return { maximal, minimal, greatest, least };
}

/**
 * Analyze a subset B ⊆ A in a verified poset:
 * Upper bounds, Lower bounds, LUB (sup B), GLB (inf B), and B's own extremals.
 *
 * @param {{id: string, label: string}[]} nodes
 * @param {number[][]} closureMatrix
 * @param {string[]} subsetIds
 * @returns {object}
 */
export function analyzeSubset(nodes, closureMatrix, subsetIds) {
  const n = nodes.length;
  const idToIdx = new Map(nodes.map((nd, idx) => [nd.id, idx]));
  const bIndices = [...new Set(subsetIds)]
    .map((id) => idToIdx.get(id))
    .filter((idx) => idx !== undefined);

  const upperBounds = [];
  const lowerBounds = [];

  for (let x = 0; x < n; x++) {
    let isUB = true;
    let isLB = true;
    for (const b of bIndices) {
      if (!closureMatrix[b][x]) isUB = false;
      if (!closureMatrix[x][b]) isLB = false;
    }
    if (isUB) upperBounds.push(nodes[x].id);
    if (isLB) lowerBounds.push(nodes[x].id);
  }

  const ubExt = computeExtremals(nodes, closureMatrix, upperBounds);
  const lbExt = computeExtremals(nodes, closureMatrix, lowerBounds);
  const subsetExt = computeExtremals(nodes, closureMatrix, bIndices.map((i) => nodes[i].id));

  return {
    subsetIds: bIndices.map((i) => nodes[i].id),
    upperBounds,
    lowerBounds,
    lub: ubExt.least,
    glb: lbExt.greatest,
    maximal: subsetExt.maximal,
    minimal: subsetExt.minimal,
    greatest: subsetExt.greatest,
    least: subsetExt.least,
  };
}

/**
 * Determine whether a finite poset (A, <=) is a Lattice (every pair has LUB & GLB).
 *
 * @param {{id: string, label: string}[]} nodes
 * @param {number[][]} closureMatrix
 * @returns {{isLattice: boolean, counterexample: object | null}}
 */
export function checkLattice(nodes, closureMatrix) {
  const n = nodes.length;
  if (n === 0) {
    return { isLattice: false, counterexample: { reason: '空集不构成格' } };
  }

  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const res = analyzeSubset(nodes, closureMatrix, [nodes[i].id, nodes[j].id]);
      if (res.lub === null || res.glb === null) {
        const missing = [];
        if (res.lub === null) {
          missing.push(
            res.upperBounds.length === 0
              ? '无上界（不存在 LUB）'
              : `上界 {${res.upperBounds.map((id) => nodes.find((nd) => nd.id === id)?.label ?? id).join(', ')}} 中无最小元（不存在唯一 LUB）`
          );
        }
        if (res.glb === null) {
          missing.push(
            res.lowerBounds.length === 0
              ? '无下界（不存在 GLB）'
              : `下界 {${res.lowerBounds.map((id) => nodes.find((nd) => nd.id === id)?.label ?? id).join(', ')}} 中无最大元（不存在唯一 GLB）`
          );
        }
        return {
          isLattice: false,
          counterexample: {
            pairIds: [nodes[i].id, nodes[j].id],
            pairLabels: [nodes[i].label, nodes[j].label],
            missingLUB: res.lub === null,
            missingGLB: res.glb === null,
            reason: `节点对 {${nodes[i].label}, ${nodes[j].label}} ${missing.join('，且 ')}`,
          },
        };
      }
    }
  }

  return { isLattice: true, counterexample: null };
}

/**
 * Built-in Poset Presets (providing FULL partial order edges including reflexive
 * and transitive pairs so Hasse reduction visibly strips them).
 *
 * @param {string} presetKey
 * @returns {{name: string, nodes: {id:string,label:string}[], edges: {from:string,to:string}[]}}
 */
export function getPosetPreset(presetKey) {
  if (presetKey === 'd12' || presetKey === 'd24') {
    const target = presetKey === 'd12' ? 12 : 24;
    const divs = [];
    for (let d = 1; d <= target; d++) {
      if (target % d === 0) divs.push(d);
    }
    const nodes = divs.map((d) => ({ id: `n${d}`, label: String(d) }));
    const edges = [];
    for (const a of divs) {
      for (const b of divs) {
        if (b % a === 0) edges.push({ from: `n${a}`, to: `n${b}` });
      }
    }
    return { name: `整除偏序集 (D${target}, |)`, nodes, edges };
  }

  if (presetKey === 'power3') {
    const elems = ['a', 'b', 'c'];
    const subsets = [];
    for (let mask = 0; mask < 8; mask++) {
      const members = [];
      for (let bit = 0; bit < 3; bit++) {
        if (mask & (1 << bit)) members.push(elems[bit]);
      }
      subsets.push({
        mask,
        id: `s${mask}`,
        label: members.length === 0 ? '∅' : `{${members.join(',')}}`,
      });
    }
    const nodes = subsets.map(({ id, label }) => ({ id, label }));
    const edges = [];
    for (const u of subsets) {
      for (const v of subsets) {
        if ((u.mask & v.mask) === u.mask) {
          edges.push({ from: u.id, to: v.id });
        }
      }
    }
    return { name: '幂集偏序集 (P({a,b,c}), ⊆)', nodes, edges };
  }

  if (presetKey === 'diamond') {
    const nodes = [
      { id: '0', label: '0' },
      { id: 'a', label: 'a' },
      { id: 'b', label: 'b' },
      { id: 'c', label: 'c' },
      { id: '1', label: '1' },
    ];
    const base = [
      ['0', 'a'], ['0', 'b'], ['0', 'c'],
      ['a', '1'], ['b', '1'], ['c', '1'],
      ['0', '1'],
    ];
    const edges = [
      ...nodes.map((nd) => ({ from: nd.id, to: nd.id })),
      ...base.map(([from, to]) => ({ from, to })),
    ];
    return { name: '钻石格 M3', nodes, edges };
  }

  if (presetKey === 'pentagon') {
    const nodes = [
      { id: '0', label: '0' },
      { id: 'a', label: 'a' },
      { id: 'b', label: 'b' },
      { id: 'c', label: 'c' },
      { id: '1', label: '1' },
    ];
    const base = [
      ['0', 'a'], ['a', 'b'], ['b', '1'],
      ['0', 'c'], ['c', '1'],
      ['0', 'b'], ['0', '1'], ['a', '1'],
    ];
    const edges = [
      ...nodes.map((nd) => ({ from: nd.id, to: nd.id })),
      ...base.map(([from, to]) => ({ from, to })),
    ];
    return { name: '五角格 N5（非模格）', nodes, edges };
  }

  if (presetKey === 'nonlattice_bowtie') {
    const nodes = [
      { id: 'a', label: 'a' },
      { id: 'b', label: 'b' },
      { id: 'c', label: 'c' },
      { id: 'd', label: 'd' },
    ];
    const base = [
      ['a', 'c'], ['a', 'd'],
      ['b', 'c'], ['b', 'd'],
    ];
    const edges = [
      ...nodes.map((nd) => ({ from: nd.id, to: nd.id })),
      ...base.map(([from, to]) => ({ from, to })),
    ];
    return { name: '蝴蝶结偏序集（非格）', nodes, edges };
  }

  // nonlattice_fork
  const nodes = [
    { id: 'a', label: 'a' },
    { id: 'b', label: 'b' },
    { id: 'c', label: 'c' },
    { id: 'd', label: 'd' },
    { id: 'e', label: 'e' },
  ];
  const base = [
    ['a', 'b'], ['a', 'c'],
    ['b', 'd'], ['c', 'e'],
    ['a', 'd'], ['a', 'e'],
  ];
  const edges = [
    ...nodes.map((nd) => ({ from: nd.id, to: nd.id })),
    ...base.map(([from, to]) => ({ from, to })),
  ];
  return { name: '分叉树偏序集（无上界非格）', nodes, edges };
}
