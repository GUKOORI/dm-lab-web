/**
 * @fileoverview Pure Graph Theory Algorithm Engine
 * Zero DOM dependencies. Implements Handshaking Lemma verification, Connected &
 * Strongly Connected Components, Eulerian Path/Circuit (Hierholzer),
 * Bipartite 2-Coloring with odd-cycle witness, Tree/Forest check,
 * Dijkstra shortest path (step-by-step), and Kruskal MST (step-by-step).
 */

/**
 * Compute vertex degrees and verify the Handshaking Lemma.
 * In undirected graphs, a self-loop contributes 2 to its vertex's degree so ∑deg(v) = 2|E| always holds.
 *
 * @param {{directed: boolean, nodes: {id:string,label:string}[], edges: {id:string,from:string,to:string,weight:number}[]}} graph
 */
export function computeHandshaking(graph) {
  const { directed, nodes, edges } = graph;
  const inDeg = new Map(nodes.map((n) => [n.id, 0]));
  const outDeg = new Map(nodes.map((n) => [n.id, 0]));
  const deg = new Map(nodes.map((n) => [n.id, 0]));

  for (const e of edges) {
    if (!deg.has(e.from) || !deg.has(e.to)) continue;
    if (directed) {
      outDeg.set(e.from, outDeg.get(e.from) + 1);
      inDeg.set(e.to, inDeg.get(e.to) + 1);
      deg.set(e.from, deg.get(e.from) + 1);
      deg.set(e.to, deg.get(e.to) + 1);
    } else {
      if (e.from === e.to) {
        deg.set(e.from, deg.get(e.from) + 2);
      } else {
        deg.set(e.from, deg.get(e.from) + 1);
        deg.set(e.to, deg.get(e.to) + 1);
      }
    }
  }

  let totalDegree = 0;
  let totalIn = 0;
  let totalOut = 0;
  const oddNodes = [];

  const perNode = nodes.map((n) => {
    const d = deg.get(n.id);
    const idg = inDeg.get(n.id);
    const odg = outDeg.get(n.id);
    totalDegree += d;
    totalIn += idg;
    totalOut += odg;
    if (d % 2 === 1) oddNodes.push(n.id);
    return { id: n.id, label: n.label, degree: d, inDegree: idg, outDegree: odg };
  });

  const validEdgesCount = edges.filter((e) => deg.has(e.from) && deg.has(e.to)).length;
  const holds = directed
    ? totalIn === validEdgesCount && totalOut === validEdgesCount && totalDegree === 2 * validEdgesCount
    : totalDegree === 2 * validEdgesCount && oddNodes.length % 2 === 0;

  return {
    directed,
    vertexCount: nodes.length,
    edgeCount: validEdgesCount,
    totalDegree,
    totalIn,
    totalOut,
    twiceEdges: 2 * validEdgesCount,
    oddNodes,
    oddCountEven: oddNodes.length % 2 === 0,
    perNode,
    holds,
  };
}

/**
 * Compute connected components (weakly connected for directed graphs) and
 * strongly connected components (Kosaraju) when directed.
 *
 * @param {object} graph
 */
export function computeComponents(graph) {
  const { directed, nodes, edges } = graph;
  const undirAdj = new Map(nodes.map((n) => [n.id, []]));
  const dirAdj = new Map(nodes.map((n) => [n.id, []]));
  const revAdj = new Map(nodes.map((n) => [n.id, []]));

  for (const e of edges) {
    if (!undirAdj.has(e.from) || !undirAdj.has(e.to)) continue;
    undirAdj.get(e.from).push(e.to);
    undirAdj.get(e.to).push(e.from);
    dirAdj.get(e.from).push(e.to);
    revAdj.get(e.to).push(e.from);
  }

  // Weak / Undirected components via BFS
  const visited = new Set();
  const components = [];
  for (const n of nodes) {
    if (visited.has(n.id)) continue;
    const comp = [];
    const q = [n.id];
    visited.add(n.id);
    while (q.length > 0) {
      const u = q.shift();
      comp.push(u);
      for (const v of undirAdj.get(u)) {
        if (!visited.has(v)) {
          visited.add(v);
          q.push(v);
        }
      }
    }
    components.push(comp);
  }

  // Strongly connected components (Kosaraju) if directed
  let scc = null;
  if (directed) {
    const seen1 = new Set();
    const order = [];
    for (const n of nodes) {
      if (seen1.has(n.id)) continue;
      // Iterative post-order DFS
      const stack = [{ u: n.id, idx: 0 }];
      seen1.add(n.id);
      while (stack.length > 0) {
        const top = stack[stack.length - 1];
        const neighbors = dirAdj.get(top.u);
        if (top.idx < neighbors.length) {
          const v = neighbors[top.idx++];
          if (!seen1.has(v)) {
            seen1.add(v);
            stack.push({ u: v, idx: 0 });
          }
        } else {
          order.push(top.u);
          stack.pop();
        }
      }
    }

    const seen2 = new Set();
    scc = [];
    for (let i = order.length - 1; i >= 0; i--) {
      const start = order[i];
      if (seen2.has(start)) continue;
      const comp = [];
      const stack = [start];
      seen2.add(start);
      while (stack.length > 0) {
        const u = stack.pop();
        comp.push(u);
        for (const v of revAdj.get(u)) {
          if (!seen2.has(v)) {
            seen2.add(v);
            stack.push(v);
          }
        }
      }
      scc.push(comp);
    }
  }

  return {
    count: components.length,
    components,
    isConnected: nodes.length === 0 ? true : components.length === 1,
    stronglyConnectedCount: scc ? scc.length : null,
    stronglyConnectedComponents: scc,
  };
}

/**
 * Determine Eulerian Circuit / Eulerian Path existence and construct the exact
 * trail via Hierholzer's Algorithm for animated visualization.
 *
 * @param {object} graph
 */
export function analyzeEuler(graph) {
  const { directed, nodes, edges } = graph;
  const labelMap = new Map(nodes.map((n) => [n.id, n.label]));

  if (nodes.length === 0) {
    return {
      kind: 'none',
      title: '空图',
      reason: '图中没有顶点，无法判定欧拉迹。',
      trailNodes: [],
      trailEdges: [],
      steps: [],
    };
  }

  if (edges.length === 0) {
    return {
      kind: nodes.length === 1 ? 'circuit' : 'none',
      title: nodes.length === 1 ? '平凡欧拉回路（零边单点）' : '无边图（不连通）',
      reason:
        nodes.length === 1
          ? '单顶点无边图满足平凡欧拉回路定义。'
          : `图中包含 ${nodes.length} 个孤立顶点且无边。`,
      trailNodes: nodes.length === 1 ? [nodes[0].id] : [],
      trailEdges: [],
      steps: [],
    };
  }

  const hs = computeHandshaking(graph);
  const nonIsolated = hs.perNode.filter((p) => p.degree > 0).map((p) => p.id);
  const nonIsolatedSet = new Set(nonIsolated);

  // Check connectivity among all non-isolated vertices (weakly connected in directed mode)
  const undirAdj = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (!undirAdj.has(e.from) || !undirAdj.has(e.to)) continue;
    undirAdj.get(e.from).push(e.to);
    undirAdj.get(e.to).push(e.from);
  }
  const visited = new Set([nonIsolated[0]]);
  const q = [nonIsolated[0]];
  while (q.length > 0) {
    const u = q.shift();
    for (const v of undirAdj.get(u)) {
      if (!visited.has(v)) {
        visited.add(v);
        q.push(v);
      }
    }
  }
  for (const id of nonIsolated) {
    if (!visited.has(id)) {
      return {
        kind: 'none',
        title: '非欧拉图（边不连通）',
        reason: '存在处于不同连通分量的边，无法一笔遍历所有边。',
        trailNodes: [],
        trailEdges: [],
        steps: [],
      };
    }
  }

  let kind = 'none';
  let startNode = nonIsolated[0];
  let reason = '';

  if (!directed) {
    const oddNodes = hs.perNode.filter((p) => p.degree % 2 === 1);
    if (oddNodes.length === 0) {
      kind = 'circuit';
      reason = '所有非孤立顶点连通且奇度顶点数为 0，存在欧拉回路（欧拉图）。';
    } else if (oddNodes.length === 2) {
      kind = 'path';
      startNode = oddNodes[0].id;
      reason = `所有非孤立顶点连通且恰有 2 个奇度顶点（${oddNodes.map((o) => o.label).join('、')}），存在欧拉通路（半欧拉图）。`;
    } else {
      return {
        kind: 'none',
        title: '不存在欧拉通路 / 回路',
        reason: `无向图奇度顶点数为 ${oddNodes.length} 个（${oddNodes.map((o) => o.label).join('、')}），既不为 0 也不为 2。`,
        trailNodes: [],
        trailEdges: [],
        steps: [],
      };
    }
  } else {
    const startCandidates = [];
    const endCandidates = [];
    const unbalanced = [];
    for (const p of hs.perNode) {
      if (!nonIsolatedSet.has(p.id)) continue;
      const diff = p.outDegree - p.inDegree;
      if (diff === 1) startCandidates.push(p);
      else if (diff === -1) endCandidates.push(p);
      else if (diff !== 0) unbalanced.push(p);
    }

    if (unbalanced.length === 0 && startCandidates.length === 0 && endCandidates.length === 0) {
      kind = 'circuit';
      reason = '所有非孤立顶点弱连通且每个顶点出度等于入度，存在有向欧拉回路。';
    } else if (unbalanced.length === 0 && startCandidates.length === 1 && endCandidates.length === 1) {
      kind = 'path';
      startNode = startCandidates[0].id;
      reason = `恰有一点 ${startCandidates[0].label} (出度-入度=1) 与一点 ${endCandidates[0].label} (入度-出度=1)，其余出入度相等，存在有向欧拉通路。`;
    } else {
      return {
        kind: 'none',
        title: '不存在有向欧拉通路 / 回路',
        reason: '不满足有向图出入度平衡条件（需全相等，或恰有一点出-入=1、一点入-出=1）。',
        trailNodes: [],
        trailEdges: [],
        steps: [],
      };
    }
  }

  // Hierholzer's Algorithm to build exact edge-by-edge trail
  const adj = new Map(nodes.map((n) => [n.id, []]));
  const usedEdge = new Set();
  for (const e of edges) {
    if (!adj.has(e.from) || !adj.has(e.to)) continue;
    adj.get(e.from).push({ to: e.to, edgeId: e.id });
    if (!directed && e.from !== e.to) {
      adj.get(e.to).push({ to: e.from, edgeId: e.id });
    }
  }

  const stack = [{ node: startNode, viaEdge: null }];
  const revNodes = [];
  const revEdges = [];

  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const list = adj.get(top.node);
    while (list.length > 0 && usedEdge.has(list[list.length - 1].edgeId)) {
      list.pop();
    }
    if (list.length > 0) {
      const next = list.pop();
      usedEdge.add(next.edgeId);
      stack.push({ node: next.to, viaEdge: next.edgeId });
    } else {
      stack.pop();
      revNodes.push(top.node);
      if (top.viaEdge !== null) revEdges.push(top.viaEdge);
    }
  }

  const trailNodes = revNodes.reverse();
  const trailEdges = revEdges.reverse();

  const steps = trailEdges.map((edgeId, idx) => {
    const u = trailNodes[idx];
    const v = trailNodes[idx + 1];
    return {
      title: `第 ${idx + 1} / ${trailEdges.length} 步：${labelMap.get(u)} → ${labelMap.get(v)}`,
      description: `已走过路径：${trailNodes.slice(0, idx + 2).map((id) => labelMap.get(id)).join(' → ')}`,
      highlightNodes: trailNodes.slice(0, idx + 2),
      activeNode: v,
      highlightEdges: trailEdges.slice(0, idx + 1),
      activeEdge: edgeId,
    };
  });

  return {
    kind,
    title: kind === 'circuit' ? '存在欧拉回路 (Eulerian Circuit)' : '存在欧拉通路 (Eulerian Path)',
    reason,
    trailNodes,
    trailEdges,
    steps,
  };
}

/**
 * Bipartite 2-Coloring check via BFS.
 * If non-bipartite, reconstructs an exact odd-cycle witness.
 *
 * @param {object} graph
 */
export function checkBipartite(graph) {
  const { nodes, edges } = graph;
  const labelMap = new Map(nodes.map((n) => [n.id, n.label]));

  // Self-loop is an odd cycle of length 1 -> immediately non-bipartite
  for (const e of edges) {
    if (e.from === e.to && labelMap.has(e.from)) {
      return {
        isBipartite: false,
        colors: new Map(),
        partU: [],
        partV: [],
        oddCycleNodes: [e.from],
        oddCycleEdges: [e.id],
        reason: `顶点 ${labelMap.get(e.from)} 存在自环（长为 1 的奇圈），故不是二分图。`,
      };
    }
  }

  const adj = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (!adj.has(e.from) || !adj.has(e.to)) continue;
    adj.get(e.from).push({ to: e.to, edgeId: e.id });
    adj.get(e.to).push({ to: e.from, edgeId: e.id });
  }

  const color = new Map();
  const parent = new Map();
  const parentEdge = new Map();

  for (const n of nodes) {
    if (color.has(n.id)) continue;
    color.set(n.id, 0);
    parent.set(n.id, null);
    const q = [n.id];

    while (q.length > 0) {
      const u = q.shift();
      const cu = color.get(u);
      for (const { to: v, edgeId } of adj.get(u)) {
        if (!color.has(v)) {
          color.set(v, 1 - cu);
          parent.set(v, u);
          parentEdge.set(v, edgeId);
          q.push(v);
        } else if (color.get(v) === cu) {
          // Conflict found: reconstruct odd cycle through LCA of u and v in BFS tree
          const pathU = [];
          const edgesU = [];
          let cur = u;
          while (cur !== null) {
            pathU.push(cur);
            if (parentEdge.has(cur)) edgesU.push(parentEdge.get(cur));
            cur = parent.get(cur);
          }
          const setU = new Map(pathU.map((id, idx) => [id, idx]));

          const pathV = [];
          const edgesV = [];
          cur = v;
          while (cur !== null && !setU.has(cur)) {
            pathV.push(cur);
            if (parentEdge.has(cur)) edgesV.push(parentEdge.get(cur));
            cur = parent.get(cur);
          }
          const lca = cur;
          const idxLca = setU.get(lca);

          const oddCycleNodes = [
            ...pathU.slice(0, idxLca + 1).reverse(),
            ...pathV,
          ];
          const oddCycleEdges = [
            ...edgesU.slice(0, idxLca),
            ...edgesV,
            edgeId,
          ];

          return {
            isBipartite: false,
            colors: color,
            partU: [],
            partV: [],
            oddCycleNodes,
            oddCycleEdges,
            conflictEdge: edgeId,
            reason: `发现长度为 ${oddCycleNodes.length} 的奇圈：${[...oddCycleNodes, oddCycleNodes[0]].map((id) => labelMap.get(id)).join(' - ')}，故无法 2-着色（非二分图）。`,
          };
        }
      }
    }
  }

  const partU = [];
  const partV = [];
  for (const n of nodes) {
    if (color.get(n.id) === 0) partU.push(n.id);
    else partV.push(n.id);
  }

  return {
    isBipartite: true,
    colors: color,
    partU,
    partV,
    oddCycleNodes: [],
    oddCycleEdges: [],
    reason: `成功 2-着色！二分划分 U = {${partU.map((id) => labelMap.get(id)).join(', ')}}，V = {${partV.map((id) => labelMap.get(id)).join(', ')}}。`,
  };
}

/**
 * Check whether the (underlying undirected) graph is a Tree or a Forest.
 *
 * @param {object} graph
 */
export function checkTreeForest(graph) {
  const { nodes, edges } = graph;
  const labelMap = new Map(nodes.map((n) => [n.id, n.label]));

  if (nodes.length === 0) {
    return {
      isTree: false,
      isForest: true,
      hasCycle: false,
      cycleNodes: [],
      cycleEdges: [],
      componentCount: 0,
      reason: '空图（无环，不构成非空树）。',
    };
  }

  // Check self-loop
  for (const e of edges) {
    if (e.from === e.to && labelMap.has(e.from)) {
      return {
        isTree: false,
        isForest: false,
        hasCycle: true,
        cycleNodes: [e.from],
        cycleEdges: [e.id],
        componentCount: computeComponents(graph).count,
        reason: `顶点 ${labelMap.get(e.from)} 存在自环，含环故不是树或森林。`,
      };
    }
  }

  // Check parallel edges (in undirected sense)
  const pairEdge = new Map();
  for (const e of edges) {
    if (!labelMap.has(e.from) || !labelMap.has(e.to)) continue;
    const key = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
    if (pairEdge.has(key)) {
      return {
        isTree: false,
        isForest: false,
        hasCycle: true,
        cycleNodes: [e.from, e.to],
        cycleEdges: [pairEdge.get(key), e.id],
        componentCount: computeComponents(graph).count,
        reason: `顶点 ${labelMap.get(e.from)} 与 ${labelMap.get(e.to)} 之间存在重边（长为 2 的环），故不是树或森林。`,
      };
    }
    pairEdge.set(key, e.id);
  }

  const adj = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (!adj.has(e.from) || !adj.has(e.to)) continue;
    adj.get(e.from).push({ to: e.to, edgeId: e.id });
    adj.get(e.to).push({ to: e.from, edgeId: e.id });
  }

  // DFS cycle finder
  const visited = new Set();
  const parent = new Map();
  const parentEdge = new Map();
  let cycleNodes = [];
  let cycleEdges = [];

  function dfs(u) {
    visited.add(u);
    for (const { to: v, edgeId } of adj.get(u)) {
      if (v === parent.get(u)) continue;
      if (visited.has(v)) {
        // Found cycle from v to u
        cycleNodes = [u];
        cycleEdges = [edgeId];
        let cur = u;
        while (cur !== v && parent.has(cur)) {
          cycleEdges.push(parentEdge.get(cur));
          cur = parent.get(cur);
          cycleNodes.push(cur);
        }
        return true;
      }
      parent.set(v, u);
      parentEdge.set(v, edgeId);
      if (dfs(v)) return true;
    }
    return false;
  }

  let hasCycle = false;
  for (const n of nodes) {
    if (!visited.has(n.id)) {
      if (dfs(n.id)) {
        hasCycle = true;
        break;
      }
    }
  }

  const comp = computeComponents(graph);
  const isForest = !hasCycle;
  const isTree = isForest && comp.count === 1;

  let reason = '';
  if (isTree) {
    reason = `连通且无环（|V|=${nodes.length}, |E|=${edges.length} = |V|-1, 连通分量 c=1），判定为【树 (Tree)】。`;
  } else if (isForest) {
    reason = `无环但包含 ${comp.count} 个连通分量（|E|=${edges.length} = |V|-c），判定为【森林 (Forest)】。`;
  } else {
    reason = `检测到回路 ${[...cycleNodes, cycleNodes[0]].map((id) => labelMap.get(id)).join(' - ')}，既非树也非森林。`;
  }

  return {
    isTree,
    isForest,
    hasCycle,
    cycleNodes,
    cycleEdges,
    componentCount: comp.count,
    reason,
  };
}

/**
 * Dijkstra's Shortest Path algorithm with step-by-step snapshots.
 *
 * @param {object} graph
 * @param {string} sourceId
 */
export function runDijkstra(graph, sourceId) {
  const { directed, nodes, edges } = graph;
  const labelMap = new Map(nodes.map((n) => [n.id, n.label]));

  if (!labelMap.has(sourceId)) {
    return { valid: false, error: '请选择有效的起点顶点', steps: [], distances: new Map(), prevNode: new Map(), prevEdge: new Map() };
  }

  for (const e of edges) {
    if (e.weight < 0) {
      return {
        valid: false,
        error: `Dijkstra 算法要求所有边权非负，检测到负权边 (${labelMap.get(e.from)}-${labelMap.get(e.to)}, w=${e.weight})`,
        steps: [],
        distances: new Map(),
        prevNode: new Map(),
        prevEdge: new Map(),
      };
    }
  }

  const adj = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    if (!adj.has(e.from) || !adj.has(e.to)) continue;
    adj.get(e.from).push({ to: e.to, weight: e.weight, edgeId: e.id });
    if (!directed && e.from !== e.to) {
      adj.get(e.to).push({ to: e.from, weight: e.weight, edgeId: e.id });
    }
  }

  const dist = new Map(nodes.map((n) => [n.id, Infinity]));
  const prevNode = new Map(nodes.map((n) => [n.id, null]));
  const prevEdge = new Map(nodes.map((n) => [n.id, null]));
  const settled = new Set();

  dist.set(sourceId, 0);

  const snapshot = (title, description, activeNode, relaxedEdges = []) => {
    const treeEdges = [];
    for (const [, eid] of prevEdge.entries()) {
      if (eid !== null) treeEdges.push(eid);
    }
    return {
      title,
      description,
      activeNode,
      settledNodes: [...settled],
      treeEdges,
      relaxedEdges,
      distances: new Map(dist),
    };
  };

  const steps = [
    snapshot(
      `初始化：起点 ${labelMap.get(sourceId)}`,
      `设 dist(${labelMap.get(sourceId)}) = 0，其余顶点距离为 ∞。`,
      sourceId
    ),
  ];

  while (settled.size < nodes.length) {
    let u = null;
    let best = Infinity;
    for (const n of nodes) {
      if (!settled.has(n.id) && dist.get(n.id) < best) {
        best = dist.get(n.id);
        u = n.id;
      }
    }
    if (u === null) break; // remaining vertices unreachable

    settled.add(u);
    const relaxedEdges = [];
    const relaxLogs = [];

    for (const { to: v, weight, edgeId } of adj.get(u)) {
      if (settled.has(v)) continue;
      const cand = dist.get(u) + weight;
      if (cand < dist.get(v)) {
        const oldVal = dist.get(v);
        dist.set(v, cand);
        prevNode.set(v, u);
        prevEdge.set(v, edgeId);
        relaxedEdges.push(edgeId);
        relaxLogs.push(`${labelMap.get(v)}: ${oldVal === Infinity ? '∞' : oldVal}→${cand}`);
      }
    }

    steps.push(
      snapshot(
        `确定最短路顶点 ${labelMap.get(u)}（dist = ${best}）`,
        relaxLogs.length > 0
          ? `从 ${labelMap.get(u)} 松弛邻边，更新距离：${relaxLogs.join('，')}。`
          : `从 ${labelMap.get(u)} 出发未产生更短路径更新。`,
        u,
        relaxedEdges
      )
    );
  }

  return {
    valid: true,
    error: null,
    sourceId,
    distances: dist,
    prevNode,
    prevEdge,
    steps,
  };
}

/**
 * Kruskal's Minimum Spanning Tree / Forest algorithm with step-by-step snapshots.
 *
 * @param {object} graph
 */
export function runKruskal(graph) {
  const { directed, nodes, edges } = graph;
  const labelMap = new Map(nodes.map((n) => [n.id, n.label]));

  if (directed) {
    return {
      valid: false,
      error: 'Kruskal 最小生成树算法适用于无向加权图，请先切换到「无向图」模式。',
      mstEdges: [],
      totalWeight: 0,
      isSpanningTree: false,
      steps: [],
    };
  }

  if (nodes.length === 0) {
    return {
      valid: true,
      error: null,
      mstEdges: [],
      totalWeight: 0,
      isSpanningTree: false,
      steps: [],
    };
  }

  // Union-Find (DSU)
  const parent = new Map(nodes.map((n) => [n.id, n.id]));
  function find(x) {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root);
    let cur = x;
    while (cur !== root) {
      const nxt = parent.get(cur);
      parent.set(cur, root);
      cur = nxt;
    }
    return root;
  }

  const validEdges = edges
    .filter((e) => labelMap.has(e.from) && labelMap.has(e.to))
    .slice()
    .sort((a, b) => a.weight - b.weight || a.id.localeCompare(b.id));

  const accepted = [];
  const rejected = [];
  let totalWeight = 0;

  const steps = [
    {
      title: '按边权升序排列',
      description: `共 ${validEdges.length} 条边已按权值升序排序，依次使用并查集判环并择优加入生成树。`,
      acceptedEdges: [],
      rejectedEdges: [],
      currentEdge: null,
      decision: 'init',
      totalWeight: 0,
    },
  ];

  for (const e of validEdges) {
    const ru = find(e.from);
    const rv = find(e.to);
    const edgeLabel = `(${labelMap.get(e.from)}-${labelMap.get(e.to)}, w=${e.weight})`;

    if (ru !== rv) {
      parent.set(ru, rv);
      accepted.push(e.id);
      totalWeight += e.weight;
      steps.push({
        title: `采纳边 ${edgeLabel}`,
        description: `两端点属于不同连通块，加入后不成环，当前生成树总权值 = ${totalWeight}。`,
        acceptedEdges: accepted.slice(),
        rejectedEdges: rejected.slice(),
        currentEdge: e.id,
        decision: 'accept',
        totalWeight,
      });
    } else {
      rejected.push(e.id);
      steps.push({
        title: `拒绝边 ${edgeLabel}`,
        description: `两端点已在同一连通块内（含自环或成环），予以舍弃，总权值保持 ${totalWeight}。`,
        acceptedEdges: accepted.slice(),
        rejectedEdges: rejected.slice(),
        currentEdge: e.id,
        decision: 'reject',
        totalWeight,
      });
    }
  }

  const isSpanningTree = accepted.length === Math.max(0, nodes.length - 1);

  return {
    valid: true,
    error: null,
    mstEdges: accepted,
    totalWeight,
    isSpanningTree,
    steps,
  };
}

/**
 * Built-in Graph Presets (normalized 0..1 positions mapped onto canvas dimensions).
 * @param {string} key
 * @param {number} width
 * @param {number} height
 */
export function getGraphPreset(key, width = 760, height = 500) {
  const padX = Math.max(34, Math.min(56, Math.round(width * 0.1)));
  const padTop = 48;
  const padBottom = 58;
  const usableW = Math.max(width - padX * 2, 80);
  const usableH = Math.max(height - padTop - padBottom, 80);
  const px = (rx) => Math.round(padX + rx * usableW);
  const py = (ry) => Math.round(padTop + ry * usableH);

  const make = (directed, rawNodes, rawEdges) => ({
    directed,
    nodes: rawNodes.map(([id, label, rx, ry]) => ({ id, label, x: px(rx), y: py(ry) })),
    edges: rawEdges.map(([from, to, weight = 1], idx) => ({
      id: `e${idx + 1}`,
      from,
      to,
      weight,
    })),
  });

  switch (key) {
    case 'weighted_mst':
      return make(
        false,
        [
          ['A', 'A', 0.12, 0.5],
          ['B', 'B', 0.36, 0.16],
          ['C', 'C', 0.36, 0.84],
          ['D', 'D', 0.64, 0.16],
          ['E', 'E', 0.64, 0.84],
          ['F', 'F', 0.88, 0.5],
        ],
        [
          ['A', 'B', 4],
          ['A', 'C', 2],
          ['B', 'C', 1],
          ['B', 'D', 5],
          ['C', 'D', 8],
          ['C', 'E', 10],
          ['D', 'E', 2],
          ['D', 'F', 6],
          ['E', 'F', 3],
        ]
      );

    case 'euler_circuit':
      return make(
        false,
        [
          ['v1', 'v1', 0.5, 0.1],
          ['v2', 'v2', 0.85, 0.38],
          ['v3', 'v3', 0.72, 0.86],
          ['v4', 'v4', 0.28, 0.86],
          ['v5', 'v5', 0.15, 0.38],
        ],
        [
          ['v1', 'v2', 1],
          ['v2', 'v3', 1],
          ['v3', 'v4', 1],
          ['v4', 'v5', 1],
          ['v5', 'v1', 1],
          ['v1', 'v3', 2],
          ['v3', 'v5', 2],
          ['v5', 'v2', 2],
          ['v2', 'v4', 2],
          ['v4', 'v1', 2],
        ]
      );

    case 'euler_path':
      // Classic "house / envelope" graph (2 odd vertices at bottom corners)
      return make(
        false,
        [
          ['v1', 'v1', 0.5, 0.12],
          ['v2', 'v2', 0.25, 0.42],
          ['v3', 'v3', 0.75, 0.42],
          ['v4', 'v4', 0.25, 0.86],
          ['v5', 'v5', 0.75, 0.86],
        ],
        [
          ['v1', 'v2', 1],
          ['v1', 'v3', 1],
          ['v2', 'v3', 1],
          ['v2', 'v4', 1],
          ['v3', 'v5', 1],
          ['v4', 'v5', 1],
          ['v2', 'v5', 1],
          ['v3', 'v4', 1],
        ]
      );

    case 'bipartite_k33':
      return make(
        false,
        [
          ['u1', 'u1', 0.22, 0.18],
          ['u2', 'u2', 0.22, 0.5],
          ['u3', 'u3', 0.22, 0.82],
          ['v1', 'v1', 0.78, 0.18],
          ['v2', 'v2', 0.78, 0.5],
          ['v3', 'v3', 0.78, 0.82],
        ],
        [
          ['u1', 'v1', 1], ['u1', 'v2', 1], ['u1', 'v3', 1],
          ['u2', 'v1', 1], ['u2', 'v2', 1], ['u2', 'v3', 1],
          ['u3', 'v1', 1], ['u3', 'v2', 1], ['u3', 'v3', 1],
        ]
      );

    case 'odd_cycle':
      return make(
        false,
        [
          ['a', 'a', 0.5, 0.12],
          ['b', 'b', 0.82, 0.4],
          ['c', 'c', 0.7, 0.85],
          ['d', 'd', 0.3, 0.85],
          ['e', 'e', 0.18, 0.4],
        ],
        [
          ['a', 'b', 2],
          ['b', 'c', 3],
          ['c', 'd', 1],
          ['d', 'e', 4],
          ['e', 'a', 2],
        ]
      );

    case 'tree':
      return make(
        false,
        [
          ['r', 'r', 0.5, 0.12],
          ['a', 'a', 0.28, 0.44],
          ['b', 'b', 0.72, 0.44],
          ['c', 'c', 0.14, 0.82],
          ['d', 'd', 0.4, 0.82],
          ['e', 'e', 0.62, 0.82],
          ['f', 'f', 0.86, 0.82],
        ],
        [
          ['r', 'a', 2],
          ['r', 'b', 3],
          ['a', 'c', 1],
          ['a', 'd', 4],
          ['b', 'e', 2],
          ['b', 'f', 5],
        ]
      );

    case 'forest':
      return make(
        false,
        [
          ['a', 'a', 0.24, 0.22],
          ['b', 'b', 0.12, 0.72],
          ['c', 'c', 0.36, 0.72],
          ['d', 'd', 0.72, 0.22],
          ['e', 'e', 0.6, 0.72],
          ['f', 'f', 0.86, 0.72],
        ],
        [
          ['a', 'b', 2],
          ['a', 'c', 3],
          ['d', 'e', 1],
          ['d', 'f', 4],
        ]
      );

    case 'directed_dijkstra':
      return make(
        true,
        [
          ['S', 'S', 0.12, 0.5],
          ['A', 'A', 0.38, 0.18],
          ['B', 'B', 0.38, 0.82],
          ['C', 'C', 0.68, 0.18],
          ['D', 'D', 0.68, 0.82],
          ['T', 'T', 0.9, 0.5],
        ],
        [
          ['S', 'A', 2],
          ['S', 'B', 6],
          ['A', 'B', 3],
          ['A', 'C', 7],
          ['B', 'D', 1],
          ['D', 'C', 2],
          ['C', 'T', 3],
          ['D', 'T', 5],
        ]
      );

    default:
      return make(false, [], []);
  }
}
