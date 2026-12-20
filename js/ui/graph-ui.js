/**
 * @fileoverview Module 4 UI Controller: Graph Theory Algorithm Visualization Sandbox
 */

import {
  analyzeEuler,
  checkBipartite,
  checkTreeForest,
  computeComponents,
  computeHandshaking,
  getGraphPreset,
  runDijkstra,
  runKruskal,
} from '../core/graph.js';
import { GraphCanvas } from '../canvas/graph-canvas.js';
import { StepPlayer, escapeHtml, showInputModal, showToast } from './common.js';

export function initGraphModule() {
  const canvasEl = document.getElementById('graph-canvas');
  const btnUndir = document.getElementById('graph-type-undirected');
  const btnDir = document.getElementById('graph-type-directed');
  const defaultWeightInput = document.getElementById('graph-default-weight');
  const presetSelect = document.getElementById('graph-preset-select');
  const btnClear = document.getElementById('graph-btn-clear');
  const summaryBadge = document.getElementById('graph-summary-badge');
  const hintEl = document.getElementById('graph-canvas-hint');
  const handshakeBadge = document.getElementById('graph-handshake-badge');
  const metricsGrid = document.getElementById('graph-metrics-grid');
  const degreeList = document.getElementById('graph-degree-list');

  const btnClearAlgo = document.getElementById('graph-btn-clear-algo');
  const btnEuler = document.getElementById('graph-algo-euler');
  const btnBipartite = document.getElementById('graph-algo-bipartite');
  const btnTree = document.getElementById('graph-algo-tree');
  const dijkstraSourceSelect = document.getElementById('graph-dijkstra-source');
  const btnDijkstra = document.getElementById('graph-algo-dijkstra');
  const btnKruskal = document.getElementById('graph-algo-kruskal');
  const algoResultEl = document.getElementById('graph-algo-result');
  const playerHost = document.getElementById('graph-step-player-host');

  let graph = { directed: false, nodes: [], edges: [] };
  let edgeSeq = 100;
  let activeStepHandler = null;

  const MODE_HINTS = {
    move: '拖拽顶点调整布局；点击边权标签可直接修改权重',
    addNode: '点击画布空白处添加新顶点',
    addEdge: '按住源顶点拖拽至目标顶点创建带权边（可自环）',
    delete: '点击任意顶点或边将其删除',
  };

  const graphCanvas = new GraphCanvas(canvasEl, {
    onAddNode(x, y) {
      const label = nextVertexLabel();
      graph.nodes.push({ id: label, label, x, y });
      clearAlgorithmOverlay();
      refreshGraphMetrics();
    },
    onAddEdge(fromId, toId) {
      const exists = graph.edges.some((e) =>
        graph.directed
          ? e.from === fromId && e.to === toId
          : (e.from === fromId && e.to === toId) || (e.from === toId && e.to === fromId)
      );
      if (exists) {
        showToast('两点间已存在边，可在「拖拽/改权」模式点击边权修改数值', 'info');
        return;
      }
      const w = parseWeight(defaultWeightInput.value, 1);
      graph.edges.push({ id: `e${edgeSeq++}`, from: fromId, to: toId, weight: w });
      clearAlgorithmOverlay();
      refreshGraphMetrics();
    },
    onDeleteNode(id) {
      graph.nodes = graph.nodes.filter((n) => n.id !== id);
      graph.edges = graph.edges.filter((e) => e.from !== id && e.to !== id);
      clearAlgorithmOverlay();
      refreshGraphMetrics();
    },
    onDeleteEdge(edgeId) {
      graph.edges = graph.edges.filter((e) => e.id !== edgeId);
      clearAlgorithmOverlay();
      refreshGraphMetrics();
    },
    async onEditWeight(edgeId) {
      const edge = graph.edges.find((e) => e.id === edgeId);
      if (!edge) return;
      const input = await showInputModal({
        title: `修改边 (${edge.from}, ${edge.to}) 权值`,
        message: '请输入非负整数或小数（输入负数可测试 Dijkstra 负权边拦截）：',
        defaultValue: String(edge.weight),
        placeholder: '例如：5',
        inputType: 'number',
      });
      if (input === null) return;
      const trimmed = input.trim();
      const val = Number(trimmed);
      if (trimmed === '' || Number.isNaN(val) || !Number.isFinite(val)) {
        showToast('请输入合法数字', 'danger');
        return;
      }
      edge.weight = val;
      clearAlgorithmOverlay();
      refreshGraphMetrics();
    },
  });

  const stepPlayer = new StepPlayer(playerHost, (step, idx) => {
    if (activeStepHandler) activeStepHandler(step, idx);
  });

  function parseWeight(val, fallback = 1) {
    const num = Number(val);
    return Number.isFinite(num) && num >= 0 ? num : fallback;
  }

  function nextVertexLabel() {
    const used = new Set(graph.nodes.map((n) => n.label));
    for (let i = 0; i < 26; i++) {
      const ch = String.fromCharCode(65 + i);
      if (!used.has(ch)) return ch;
    }
    let idx = 1;
    while (used.has(`v${idx}`)) idx++;
    return `v${idx}`;
  }

  function clearAlgorithmOverlay() {
    stepPlayer.clear();
    activeStepHandler = null;
    graphCanvas.setOverlay(null);
    algoResultEl.className = 'callout';
    algoResultEl.textContent = '点击上方算法按钮进行判定或启动分步动画。';
  }

  function syncDirectionButtons() {
    btnUndir.classList.toggle('is-active', !graph.directed);
    btnDir.classList.toggle('is-active', graph.directed);
  }

  function refreshGraphMetrics() {
    syncDirectionButtons();
    graphCanvas.setGraph(graph);

    const hs = computeHandshaking(graph);
    const comp = computeComponents(graph);

    summaryBadge.textContent = `${graph.directed ? '有向图' : '无向图'} · |V|=${hs.vertexCount}, |E|=${hs.edgeCount}`;
    handshakeBadge.className = hs.holds ? 'badge badge-success' : 'badge badge-danger';
    handshakeBadge.textContent = hs.holds ? '握手定理成立 ✓' : '校验异常';

    const compLabel = graph.directed
      ? `弱连通 ${comp.count} / 强连通 ${comp.stronglyConnectedCount}`
      : `${comp.count} 个`;

    metricsGrid.innerHTML = `
      <div class="kv-item"><div class="kv-label">顶点数 |V| / 边数 |E|</div><div class="kv-value">${hs.vertexCount} / ${hs.edgeCount}</div></div>
      <div class="kv-item"><div class="kv-label">总度数 ∑deg(v) vs 2|E|</div><div class="kv-value">${hs.totalDegree} = ${hs.twiceEdges}</div></div>
      <div class="kv-item"><div class="kv-label">奇度顶点数（恒为偶）</div><div class="kv-value">${hs.oddNodes.length} 个</div></div>
      <div class="kv-item"><div class="kv-label">连通分量数</div><div class="kv-value">${escapeHtml(compLabel)}</div></div>
    `;

    if (hs.perNode.length === 0) {
      degreeList.textContent = '暂无顶点。';
    } else if (graph.directed) {
      degreeList.innerHTML =
        `<strong>有向图握手定理：</strong>∑d⁺ = ${hs.totalOut}，∑d⁻ = ${hs.totalIn}，|E| = ${hs.edgeCount}<br>` +
        hs.perNode.map((p) => `${escapeHtml(p.label)}(d⁺=${p.outDegree}, d⁻=${p.inDegree})`).join(' · ');
    } else {
      degreeList.innerHTML =
        `<strong>各顶点度数：</strong>` +
        hs.perNode.map((p) => `${escapeHtml(p.label)}:${p.degree}`).join(' · ');
    }

    // Refresh Dijkstra source dropdown preserving current selection if possible
    const prevSource = dijkstraSourceSelect.value;
    dijkstraSourceSelect.innerHTML = graph.nodes
      .map((n) => `<option value="${escapeHtml(n.id)}">${escapeHtml(n.label)}</option>`)
      .join('');
    if (graph.nodes.some((n) => n.id === prevSource)) {
      dijkstraSourceSelect.value = prevSource;
    }
  }

  function loadPreset(key) {
    const { width, height } = graphCanvas.getSize();
    graph = getGraphPreset(key, width, height);
    clearAlgorithmOverlay();
    refreshGraphMetrics();
  }

  // Mode controls
  document.querySelectorAll('[data-graph-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-graph-mode]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      const mode = btn.getAttribute('data-graph-mode');
      graphCanvas.setMode(mode);
      hintEl.textContent = MODE_HINTS[mode] || '';
    });
  });

  btnUndir.addEventListener('click', () => {
    if (!graph.directed) return;
    graph.directed = false;
    // Deduplicate reciprocal pairs when converting to undirected
    const seen = new Set();
    graph.edges = graph.edges.filter((e) => {
      const k = e.from < e.to ? `${e.from}|${e.to}` : `${e.to}|${e.from}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    clearAlgorithmOverlay();
    refreshGraphMetrics();
  });

  btnDir.addEventListener('click', () => {
    if (graph.directed) return;
    graph.directed = true;
    clearAlgorithmOverlay();
    refreshGraphMetrics();
  });

  presetSelect.addEventListener('change', () => {
    loadPreset(presetSelect.value);
    showToast(`已加载图例：${presetSelect.options[presetSelect.selectedIndex].text}`, 'success');
  });

  btnClear.addEventListener('click', () => {
    graph = { directed: graph.directed, nodes: [], edges: [] };
    clearAlgorithmOverlay();
    refreshGraphMetrics();
  });

  btnClearAlgo.addEventListener('click', clearAlgorithmOverlay);

  // Algorithm 1: Euler Path / Circuit
  btnEuler.addEventListener('click', () => {
    const res = analyzeEuler(graph);
    if (res.kind === 'none') {
      stepPlayer.clear();
      graphCanvas.setOverlay(null);
      algoResultEl.className = 'callout callout-warning';
      algoResultEl.innerHTML = `<strong>${escapeHtml(res.title)}</strong><br>${escapeHtml(res.reason)}`;
      return;
    }

    algoResultEl.className = 'callout callout-success';
    const labelMap = new Map(graph.nodes.map((n) => [n.id, n.label]));
    const trailStr = res.trailNodes.map((id) => labelMap.get(id)).join(' → ');
    algoResultEl.innerHTML = `<strong>${escapeHtml(res.title)}</strong><br>${escapeHtml(res.reason)}<br><span class="mono">欧拉迹：${escapeHtml(trailStr)}</span>`;

    if (res.steps.length > 0) {
      activeStepHandler = (step) => {
        graphCanvas.setOverlay({
          highlightNodes: step.highlightNodes,
          activeNode: step.activeNode,
          primaryEdges: step.highlightEdges,
          activeEdge: step.activeEdge,
        });
      };
      stepPlayer.load(res.steps, false);
    } else {
      stepPlayer.clear();
      graphCanvas.setOverlay({ highlightNodes: res.trailNodes });
    }
  });

  // Algorithm 2: Bipartite 2-Coloring
  btnBipartite.addEventListener('click', () => {
    stepPlayer.clear();
    const res = checkBipartite(graph);
    if (res.isBipartite) {
      algoResultEl.className = 'callout callout-success';
      algoResultEl.innerHTML = `<strong>二分图判定：是二分图 ✓</strong><br>${escapeHtml(res.reason)}`;
      graphCanvas.setOverlay({ bipartiteColors: res.colors });
    } else {
      algoResultEl.className = 'callout callout-danger';
      algoResultEl.innerHTML = `<strong>二分图判定：非二分图 ✕</strong><br>${escapeHtml(res.reason)}`;
      graphCanvas.setOverlay({
        dangerNodes: res.oddCycleNodes,
        dangerEdges: res.oddCycleEdges,
      });
    }
  });

  // Algorithm 3: Tree / Forest Check
  btnTree.addEventListener('click', () => {
    stepPlayer.clear();
    const res = checkTreeForest(graph);
    const dirNote = graph.directed ? '（按底图无向结构判定）' : '';
    if (res.isTree) {
      algoResultEl.className = 'callout callout-success';
      algoResultEl.innerHTML = `<strong>树与森林判定：树 (Tree)${dirNote}</strong><br>${escapeHtml(res.reason)}`;
      graphCanvas.setOverlay({
        highlightNodes: graph.nodes.map((n) => n.id),
        primaryEdges: graph.edges.map((e) => e.id),
      });
    } else if (res.isForest) {
      algoResultEl.className = 'callout callout-info';
      algoResultEl.innerHTML = `<strong>树与森林判定：森林 (Forest)${dirNote}</strong><br>${escapeHtml(res.reason)}`;
      graphCanvas.setOverlay({
        primaryEdges: graph.edges.map((e) => e.id),
      });
    } else {
      algoResultEl.className = 'callout callout-danger';
      algoResultEl.innerHTML = `<strong>树与森林判定：含环（既非树也非森林）${dirNote}</strong><br>${escapeHtml(res.reason)}`;
      graphCanvas.setOverlay({
        dangerNodes: res.cycleNodes,
        dangerEdges: res.cycleEdges,
      });
    }
  });

  // Algorithm 4: Dijkstra Shortest Path
  btnDijkstra.addEventListener('click', () => {
    const src = dijkstraSourceSelect.value;
    if (!src) {
      showToast('请先添加至少一个顶点', 'danger');
      return;
    }
    const res = runDijkstra(graph, src);
    if (!res.valid) {
      stepPlayer.clear();
      algoResultEl.className = 'callout callout-danger';
      algoResultEl.textContent = res.error;
      return;
    }

    const labelMap = new Map(graph.nodes.map((n) => [n.id, n.label]));
    const distSummary = graph.nodes
      .map((n) => {
        const d = res.distances.get(n.id);
        return `${labelMap.get(n.id)}=${d === Infinity ? '∞' : d}`;
      })
      .join('，');

    algoResultEl.className = 'callout callout-success';
    algoResultEl.innerHTML =
      `<strong>Dijkstra 单源最短路（起点 ${escapeHtml(labelMap.get(src))}）</strong><br>` +
      `<span class="mono">最终最短距离：${escapeHtml(distSummary)}</span>`;

    activeStepHandler = (step) => {
      graphCanvas.setOverlay({
        highlightNodes: step.settledNodes,
        activeNode: step.activeNode,
        primaryEdges: step.treeEdges,
        warnEdges: step.relaxedEdges,
        distances: step.distances,
      });
    };
    stepPlayer.load(res.steps, false);
  });

  // Algorithm 5: Kruskal MST
  btnKruskal.addEventListener('click', () => {
    const res = runKruskal(graph);
    if (!res.valid) {
      stepPlayer.clear();
      algoResultEl.className = 'callout callout-warning';
      algoResultEl.textContent = res.error;
      return;
    }

    algoResultEl.className = res.isSpanningTree ? 'callout callout-success' : 'callout callout-info';
    algoResultEl.innerHTML =
      `<strong>Kruskal ${res.isSpanningTree ? '最小生成树 (MST)' : '最小生成森林 (图不连通)'}</strong><br>` +
      `共采纳 ${res.mstEdges.length} 条边，总权值 = <strong class="mono">${res.totalWeight}</strong>。`;

    activeStepHandler = (step) => {
      graphCanvas.setOverlay({
        primaryEdges: step.acceptedEdges,
        dangerEdges: step.rejectedEdges,
        dangerDashed: true,
        activeEdge: step.currentEdge,
        activeEdgeColor: step.decision === 'reject' ? 'danger' : 'warn',
      });
    };
    stepPlayer.load(res.steps, false);
  });

  let firstShown = false;
  loadPreset('weighted_mst');

  return {
    onShow() {
      graphCanvas.resize();
      if (!firstShown) {
        firstShown = true;
        loadPreset(presetSelect.value);
      }
    },
    onThemeChange() {
      graphCanvas.render();
    },
  };
}
