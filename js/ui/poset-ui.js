/**
 * @fileoverview Module 1 UI Controller: Hasse Diagram & Poset Interactive Lab
 */

import {
  analyzeSubset,
  buildHasseDiagram,
  checkLattice,
  computeExtremals,
  getPosetPreset,
  layoutHasse,
} from '../core/poset.js';
import { PosetCanvas } from '../canvas/poset-canvas.js';
import { escapeHtml, showToast } from './common.js';

export function initPosetModule() {
  const canvasEl = document.getElementById('poset-canvas');
  const presetSelect = document.getElementById('poset-preset-select');
  const btnHasse = document.getElementById('poset-btn-hasse');
  const btnToggleRaw = document.getElementById('poset-btn-toggle-raw');
  const btnClearSubset = document.getElementById('poset-btn-clear-subset');
  const btnClear = document.getElementById('poset-btn-clear');
  const hintEl = document.getElementById('poset-canvas-hint');
  const edgeSummaryEl = document.getElementById('poset-edge-summary');
  const latticeBadgeEl = document.getElementById('poset-lattice-badge');
  const validationBoxEl = document.getElementById('poset-validation-box');
  const globalExtEl = document.getElementById('poset-global-extremals');
  const subsetCountEl = document.getElementById('poset-subset-count');
  const subsetChipsEl = document.getElementById('poset-subset-chips');
  const subsetMetricsEl = document.getElementById('poset-subset-metrics');
  const subsetStepsEl = document.getElementById('poset-subset-steps');

  let nodes = [];
  let rawEdges = [];
  let subsetIds = new Set();
  let nodeCounter = 1;
  let showRawRedundant = false;

  const MODE_HINTS = {
    select: '点击节点加入/移出子集 B；拖拽节点调整位置',
    addNode: '点击画布空白处新增偏序集元素节点',
    addEdge: '按住较小节点 a 拖拽至较大节点 b，建立偏序关系 a ≤ b',
    delete: '点击任意节点或边将其删除',
  };

  const posetCanvas = new PosetCanvas(canvasEl, {
    onAddNode(x, y) {
      const label = nextUniqueLabel();
      const id = `u${Date.now().toString(36)}_${nodeCounter++}`;
      nodes.push({ id, label, x, y });
      recompute(false);
    },
    onAddEdge(fromId, toId) {
      if (rawEdges.some((e) => e.from === fromId && e.to === toId)) {
        showToast('该有向关系边已存在', 'info');
        return;
      }
      rawEdges.push({ from: fromId, to: toId });
      recompute(false);
    },
    onDeleteNode(id) {
      nodes = nodes.filter((n) => n.id !== id);
      rawEdges = rawEdges.filter((e) => e.from !== id && e.to !== id);
      subsetIds.delete(id);
      recompute(false);
    },
    onDeleteEdge(fromId, toId) {
      rawEdges = rawEdges.filter((e) => !(e.from === fromId && e.to === toId));
      recompute(false);
    },
    onToggleSubset(id) {
      if (subsetIds.has(id)) subsetIds.delete(id);
      else subsetIds.add(id);
      recompute(false);
    },
  });

  function nextUniqueLabel() {
    const existing = new Set(nodes.map((n) => n.label));
    for (let i = 0; i < 26; i++) {
      const ch = String.fromCharCode(97 + i);
      if (!existing.has(ch)) return ch;
    }
    let idx = 1;
    while (existing.has(`x${idx}`)) idx++;
    return `x${idx}`;
  }

  function labelOf(id) {
    return nodes.find((n) => n.id === id)?.label ?? id;
  }

  function fmtSet(ids) {
    if (!ids || ids.length === 0) return '∅（无）';
    return `{${ids.map(labelOf).join(', ')}}`;
  }

  function applyLayout(hasse) {
    const { width, height } = posetCanvas.getSize();
    const narrow = width < 460;
    const posMap = layoutHasse(nodes, hasse, width, height, {
      top: narrow ? 50 : 54,
      bottom: narrow ? 60 : 64,
      left: narrow ? 34 : 46,
      right: narrow ? 34 : 46,
    });
    for (const n of nodes) {
      const p = posMap.get(n.id);
      if (p) {
        n.x = p.x;
        n.y = p.y;
      }
    }
  }

  function recompute(autoLayout = false) {
    const hasse = buildHasseDiagram(nodes, rawEdges);

    if (autoLayout && hasse.valid) {
      applyLayout(hasse);
    }

    let globalExt = { maximal: [], minimal: [], greatest: null, least: null };
    let subsetAnalysis = null;
    let latticeResult = { isLattice: false, counterexample: null };

    if (hasse.valid && nodes.length > 0) {
      globalExt = computeExtremals(nodes, hasse.closureMatrix, nodes.map((n) => n.id));
      subsetAnalysis = analyzeSubset(nodes, hasse.closureMatrix, [...subsetIds]);
      latticeResult = checkLattice(nodes, hasse.closureMatrix);
    }

    posetCanvas.setState({
      nodes,
      rawEdges,
      hasse,
      subsetIds,
      subsetAnalysis,
      latticeResult,
    });

    // Update top summary badge
    edgeSummaryEl.textContent = hasse.valid
      ? `${nodes.length} 节点 · ${hasse.coverEdges.length} 覆盖边`
      : `${nodes.length} 节点 · 关系冲突`;

    // Validation & Lattice panel
    if (nodes.length === 0) {
      validationBoxEl.className = 'callout';
      validationBoxEl.textContent = '当前画布为空，请加载预设或点击画布添加节点。';
      latticeBadgeEl.className = 'badge';
      latticeBadgeEl.textContent = '空集';
      globalExtEl.innerHTML = '';
    } else if (!hasse.valid) {
      validationBoxEl.className = 'callout callout-danger';
      validationBoxEl.innerHTML =
        `<strong>非偏序关系（无法生成哈斯图）</strong><br>${escapeHtml(hasse.error)}。<br>` +
        `请使用「点击删除」移除红色环上的冲突边。`;
      latticeBadgeEl.className = 'badge badge-danger';
      latticeBadgeEl.textContent = '非偏序';
      globalExtEl.innerHTML = '';
    } else {
      validationBoxEl.className = 'callout callout-success';
      const statusText = hasse.isDirectPoset
        ? '输入关系本身已满足自反、反对称、传递（完整偏序关系）'
        : '输入边无长度 ≥ 2 的有向环，已由自反传递闭包唯一确定偏序关系';
      const latText = latticeResult.isLattice
        ? '所有无序元素对均存在唯一 LUB 与 GLB，判定为【格 (Lattice)】。'
        : `非格，反例：${latticeResult.counterexample.reason}。`;

      validationBoxEl.innerHTML =
        `<strong>偏序关系验证通过</strong>（去自反边 ${hasse.removedSelfLoops.length} 条，去冗余传递边 ${hasse.removedTransitiveEdges.length} 条，保留覆盖边 ${hasse.coverEdges.length} 条）<br>` +
        `${escapeHtml(statusText)}。<br>${escapeHtml(latText)}`;

      latticeBadgeEl.className = latticeResult.isLattice ? 'badge badge-success' : 'badge badge-warning';
      latticeBadgeEl.textContent = latticeResult.isLattice ? '是格 (Lattice)' : '非格';

      globalExtEl.innerHTML = `
        <div class="kv-item"><div class="kv-label">整集极大元</div><div class="kv-value">${escapeHtml(fmtSet(globalExt.maximal))}</div></div>
        <div class="kv-item"><div class="kv-label">整集极小元</div><div class="kv-value">${escapeHtml(fmtSet(globalExt.minimal))}</div></div>
        <div class="kv-item"><div class="kv-label">整集最大元</div><div class="kv-value">${escapeHtml(globalExt.greatest ? labelOf(globalExt.greatest) : '无')}</div></div>
        <div class="kv-item"><div class="kv-label">整集最小元</div><div class="kv-value">${escapeHtml(globalExt.least ? labelOf(globalExt.least) : '无')}</div></div>
      `;
    }

    // Subset B quick-toggle chips
    subsetChipsEl.innerHTML = nodes
      .map(
        (n) =>
          `<button type="button" class="node-chip ${subsetIds.has(n.id) ? 'is-selected' : ''}" data-sub-id="${escapeHtml(n.id)}">${escapeHtml(n.label)}</button>`
      )
      .join('');

    subsetChipsEl.querySelectorAll('[data-sub-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-sub-id');
        if (subsetIds.has(id)) subsetIds.delete(id);
        else subsetIds.add(id);
        recompute(false);
      });
    });

    // Subset B metrics & step explanation
    if (!hasse.valid || nodes.length === 0) {
      subsetCountEl.textContent = 'B = ∅';
      subsetMetricsEl.innerHTML = '';
      subsetStepsEl.innerHTML = '请先构造合法偏序集，然后在画布或上方标签中点选任意子集 B。';
    } else if (subsetIds.size === 0) {
      subsetCountEl.textContent = 'B = ∅';
      subsetMetricsEl.innerHTML = '';
      subsetStepsEl.innerHTML =
        '请在画布上点击节点（或点击上方元素标签）选取非空子集 <strong>B</strong>，即可实时高亮上界、下界、LUB、GLB 与极值元。';
    } else {
      const bLabels = [...subsetIds].map(labelOf);
      subsetCountEl.textContent = `B = {${bLabels.join(', ')}}`;
      subsetMetricsEl.innerHTML = `
        <div class="kv-item"><div class="kv-label">上界 UB(B)</div><div class="kv-value">${escapeHtml(fmtSet(subsetAnalysis.upperBounds))}</div></div>
        <div class="kv-item"><div class="kv-label">下界 LB(B)</div><div class="kv-value">${escapeHtml(fmtSet(subsetAnalysis.lowerBounds))}</div></div>
        <div class="kv-item"><div class="kv-label">最小上界 LUB (sup B)</div><div class="kv-value" style="color:var(--status-success)">${escapeHtml(subsetAnalysis.lub ? labelOf(subsetAnalysis.lub) : '不存在')}</div></div>
        <div class="kv-item"><div class="kv-label">最大下界 GLB (inf B)</div><div class="kv-value" style="color:var(--status-warning)">${escapeHtml(subsetAnalysis.glb ? labelOf(subsetAnalysis.glb) : '不存在')}</div></div>
        <div class="kv-item"><div class="kv-label">B 的极大 / 极小元</div><div class="kv-value">${escapeHtml(fmtSet(subsetAnalysis.maximal))} / ${escapeHtml(fmtSet(subsetAnalysis.minimal))}</div></div>
        <div class="kv-item"><div class="kv-label">B 的最大 / 最小元</div><div class="kv-value">${escapeHtml(subsetAnalysis.greatest ? labelOf(subsetAnalysis.greatest) : '无')} / ${escapeHtml(subsetAnalysis.least ? labelOf(subsetAnalysis.least) : '无')}</div></div>
      `;

      subsetStepsEl.innerHTML =
        `<strong>分步推导（子集 B = {${escapeHtml(bLabels.join(', '))}}）：</strong><br>` +
        `1. 求上界：找所有满足 ∀b∈B, b ≤ x 的元素 → UB(B) = ${escapeHtml(fmtSet(subsetAnalysis.upperBounds))}；其最小元即 LUB = <strong>${escapeHtml(subsetAnalysis.lub ? labelOf(subsetAnalysis.lub) : '不存在')}</strong>。<br>` +
        `2. 求下界：找所有满足 ∀b∈B, x ≤ b 的元素 → LB(B) = ${escapeHtml(fmtSet(subsetAnalysis.lowerBounds))}；其最大元即 GLB = <strong>${escapeHtml(subsetAnalysis.glb ? labelOf(subsetAnalysis.glb) : '不存在')}</strong>。`;
    }
  }

  function loadPreset(key) {
    const preset = getPosetPreset(key);
    nodes = preset.nodes.map((n) => ({ ...n, x: 0, y: 0 }));
    rawEdges = preset.edges.map((e) => ({ ...e }));
    subsetIds = new Set();
    // Pre-select a meaningful 2-element subset for immediate pedagogical clarity
    if (key === 'd12') subsetIds = new Set(['n2', 'n3']);
    else if (key === 'd24') subsetIds = new Set(['n4', 'n6']);
    else if (key === 'power3') subsetIds = new Set(['s1', 's2']);
    else if (key === 'nonlattice_bowtie') subsetIds = new Set(['a', 'b']);
    else if (key === 'nonlattice_fork') subsetIds = new Set(['b', 'c']);
    recompute(true);
  }

  // Mode buttons
  document.querySelectorAll('[data-poset-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-poset-mode]').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      const mode = btn.getAttribute('data-poset-mode');
      posetCanvas.setMode(mode);
      hintEl.textContent = MODE_HINTS[mode] || '';
    });
  });

  presetSelect.addEventListener('change', () => {
    loadPreset(presetSelect.value);
    showToast(`已加载预设：${presetSelect.options[presetSelect.selectedIndex].text}`, 'success');
  });

  btnHasse.addEventListener('click', () => {
    const hasse = buildHasseDiagram(nodes, rawEdges);
    if (!hasse.valid) {
      showToast('当前图存在有向环，无法生成标准哈斯图', 'danger');
      recompute(false);
      return;
    }
    applyLayout(hasse);
    recompute(false);
    showToast('已按「下小上大」拓扑分层重排标准哈斯图', 'success');
  });

  btnToggleRaw.addEventListener('click', () => {
    showRawRedundant = !showRawRedundant;
    btnToggleRaw.setAttribute('aria-pressed', String(showRawRedundant));
    btnToggleRaw.classList.toggle('btn-mode', true);
    btnToggleRaw.classList.toggle('is-active', showRawRedundant);
    posetCanvas.setShowRawRedundant(showRawRedundant);
  });

  btnClearSubset.addEventListener('click', () => {
    subsetIds.clear();
    recompute(false);
  });

  btnClear.addEventListener('click', () => {
    nodes = [];
    rawEdges = [];
    subsetIds.clear();
    recompute(false);
  });

  // Initial load
  let firstShown = false;
  loadPreset('d12');

  return {
    onShow() {
      posetCanvas.resize();
      if (!firstShown) {
        firstShown = true;
        recompute(true);
      }
    },
    onThemeChange() {
      posetCanvas.render();
    },
  };
}
