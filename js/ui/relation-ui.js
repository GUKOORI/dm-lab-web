/**
 * @fileoverview Module 2 UI Controller: Binary Relation Matrix & Warshall Closure Studio
 */

import {
  analyzeRelationProperties,
  cloneMatrix,
  computeReflexiveClosureSteps,
  computeSymmetricClosureSteps,
  computeWarshallSteps,
  defaultLabels,
  getRelationPreset,
} from '../core/relation.js';
import { RelationCanvas } from '../canvas/relation-canvas.js';
import { StepPlayer, escapeHtml, showToast } from './common.js';

export function initRelationModule() {
  const sizeSelect = document.getElementById('rel-size-select');
  const presetSelect = document.getElementById('rel-preset-select');
  const btnRandom = document.getElementById('rel-btn-random');
  const btnR = document.getElementById('rel-btn-closure-r');
  const btnS = document.getElementById('rel-btn-closure-s');
  const btnT = document.getElementById('rel-btn-closure-t');
  const btnApplyClosure = document.getElementById('rel-btn-apply-closure');
  const btnResetClosure = document.getElementById('rel-btn-reset-closure');
  const modeBadge = document.getElementById('rel-mode-badge');
  const matrixHost = document.getElementById('rel-matrix-container');
  const propsHost = document.getElementById('rel-props-list');
  const specialBadges = document.getElementById('rel-special-badges');
  const graphSummary = document.getElementById('rel-graph-summary');
  const playerHost = document.getElementById('rel-step-player-host');
  const canvasEl = document.getElementById('rel-canvas');

  let n = Number(sizeSelect.value) || 4;
  let labels = defaultLabels(n);
  let baseMatrix = getRelationPreset('chain_cycle', n);

  // Active state
  let activeClosureMode = null; // null | 'r' | 's' | 't'
  let activeClosureFinal = null;
  let activeStepData = null;
  let selectedPropKey = null; // property key whose counterexample is highlighted

  const relCanvas = new RelationCanvas(canvasEl);

  const stepPlayer = new StepPlayer(playerHost, (step) => {
    activeStepData = step;
    renderAll();
  });

  function exitClosureDemo(applyFinal = false) {
    if (applyFinal && activeClosureFinal) {
      baseMatrix = cloneMatrix(activeClosureFinal);
      showToast('已将闭包结果写回关系矩阵，可继续叠加其他闭包或编辑', 'success');
    }
    stepPlayer.clear();
    activeClosureMode = null;
    activeClosureFinal = null;
    activeStepData = null;
    btnResetClosure.disabled = true;
    if (btnApplyClosure) btnApplyClosure.disabled = true;
    modeBadge.textContent = '编辑模式（点击格子切换 0/1）';
    modeBadge.className = 'badge badge-accent';
    renderAll();
  }

  function startClosureDemo(kind) {
    selectedPropKey = null;
    activeClosureMode = kind;
    btnResetClosure.disabled = false;
    if (btnApplyClosure) btnApplyClosure.disabled = false;
    let res;
    if (kind === 'r') {
      res = computeReflexiveClosureSteps(baseMatrix, labels);
      modeBadge.textContent = '演示模式：自反闭包 r(R)';
    } else if (kind === 's') {
      res = computeSymmetricClosureSteps(baseMatrix, labels);
      modeBadge.textContent = '演示模式：对称闭包 s(R)';
    } else {
      res = computeWarshallSteps(baseMatrix, labels);
      modeBadge.textContent = '演示模式：Warshall 传递闭包 t(R)';
    }
    activeClosureFinal = res.finalMatrix;
    modeBadge.className = 'badge badge-warning';
    stepPlayer.load(res.steps, false);
    showToast(`已生成 ${res.steps.length} 步演示，可单步推进或点击「应用到矩阵」`, 'info');
  }

  function getDisplayMatrix() {
    return activeStepData ? activeStepData.matrix : baseMatrix;
  }

  function renderAll() {
    const displayMatrix = getDisplayMatrix();
    const props = analyzeRelationProperties(displayMatrix, labels);

    // Clear selected counterexample if the property now holds
    if (selectedPropKey && props[selectedPropKey]?.holds) {
      selectedPropKey = null;
    }

    const activeCE =
      selectedPropKey && !activeClosureMode
        ? props[selectedPropKey]?.counterexamples[0] || null
        : null;

    // 1. Render Matrix Table
    const addedNowSet = new Set((activeStepData?.addedEdges || []).map((e) => `${e.from},${e.to}`));
    const ceCellSet = new Set((activeCE?.cells || []).map(([i, j]) => `${i},${j}`));
    const pivot = activeStepData?.pivot ?? -1;

    let html = '<table class="matrix-table" aria-label="二元关系 0/1 矩阵"><thead><tr><th></th>';
    for (let j = 0; j < n; j++) {
      html += `<th class="${j === pivot ? 'is-pivot' : ''}">${escapeHtml(labels[j])}</th>`;
    }
    html += '</tr></thead><tbody>';

    for (let i = 0; i < n; i++) {
      html += `<tr><th class="${i === pivot ? 'is-pivot' : ''}">${escapeHtml(labels[i])}</th>`;
      for (let j = 0; j < n; j++) {
        const val = displayMatrix[i][j];
        const key = `${i},${j}`;
        const classes = ['matrix-cell'];
        if (val) classes.push('is-one');
        if (addedNowSet.has(key)) classes.push('is-added');
        if (ceCellSet.has(key)) classes.push('is-counterexample');
        if (pivot >= 0 && (i === pivot || j === pivot)) classes.push('is-pivot-line');

        html += `<td><button type="button" class="${classes.join(' ')}" data-r="${i}" data-c="${j}" aria-label="矩阵元素 (${escapeHtml(labels[i])},${escapeHtml(labels[j])}) 值为 ${val}">${val}</button></td>`;
      }
      html += '</tr>';
    }
    html += '</tbody></table>';
    matrixHost.innerHTML = html;

    matrixHost.querySelectorAll('.matrix-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        if (activeClosureMode) {
          showToast('当前处于闭包动画演示模式，点击「退出闭包演示」后可继续编辑矩阵', 'info');
          return;
        }
        const r = Number(cell.getAttribute('data-r'));
        const c = Number(cell.getAttribute('data-c'));
        baseMatrix[r][c] = baseMatrix[r][c] ? 0 : 1;
        renderAll();
      });
    });

    // 2. Render 5 Properties Checklist
    const propKeys = ['reflexive', 'irreflexive', 'symmetric', 'antisymmetric', 'transitive'];
    propsHost.innerHTML = propKeys
      .map((key) => {
        const p = props[key];
        const isSel = selectedPropKey === key;
        const ceText = p.holds
          ? '全部元素对满足条件'
          : `反例 (${p.counterexamples.length} 处)：${p.counterexamples[0].text}`;
        return `
          <div class="prop-row ${isSel ? 'is-selected' : ''}" data-prop-key="${key}" role="button" tabindex="0">
            <div>
              <div class="prop-name">${escapeHtml(p.name)}</div>
              <div class="prop-detail">${escapeHtml(ceText)}</div>
            </div>
            <span class="badge ${p.holds ? 'badge-success' : 'badge-danger'}">${p.holds ? '满足 ✓' : '不满足 ✕'}</span>
          </div>
        `;
      })
      .join('');

    propsHost.querySelectorAll('.prop-row').forEach((row) => {
      const toggle = () => {
        const key = row.getAttribute('data-prop-key');
        if (props[key].holds) {
          selectedPropKey = null;
        } else {
          if (activeClosureMode) exitClosureDemo(false);
          selectedPropKey = selectedPropKey === key ? null : key;
        }
        renderAll();
      };
      row.addEventListener('click', toggle);
      row.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      });
    });

    // Special Equivalence / Poset badges
    const badges = [];
    if (props.isEquivalence) badges.push('<span class="badge badge-success">等价关系</span>');
    if (props.isPartialOrder) badges.push('<span class="badge badge-info">偏序关系</span>');
    specialBadges.innerHTML = badges.join('');

    // Edge count summary
    let edgeCount = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (displayMatrix[i][j]) edgeCount++;
      }
    }
    graphSummary.textContent = `${edgeCount} 条有向边`;

    // 3. Update Directed Graph Canvas
    relCanvas.setState({
      labels,
      baseMatrix,
      displayMatrix,
      addedEdges: activeStepData?.addedEdges || [],
      cumulativeAdded: activeStepData?.cumulativeAdded || [],
      pivot,
      counterexample: activeCE,
    });
  }

  // Event bindings
  sizeSelect.addEventListener('change', () => {
    n = Number(sizeSelect.value);
    labels = defaultLabels(n);
    baseMatrix = getRelationPreset(presetSelect.value, n);
    selectedPropKey = null;
    exitClosureDemo(false);
  });

  presetSelect.addEventListener('change', () => {
    baseMatrix = getRelationPreset(presetSelect.value, n);
    selectedPropKey = null;
    exitClosureDemo(false);
  });

  btnRandom.addEventListener('click', () => {
    baseMatrix = Array.from({ length: n }, () =>
      Array.from({ length: n }, () => (Math.random() < 0.3 ? 1 : 0))
    );
    selectedPropKey = null;
    exitClosureDemo(false);
  });

  btnR.addEventListener('click', () => startClosureDemo('r'));
  btnS.addEventListener('click', () => startClosureDemo('s'));
  btnT.addEventListener('click', () => startClosureDemo('t'));
  btnApplyClosure?.addEventListener('click', () => exitClosureDemo(true));
  btnResetClosure.addEventListener('click', () => exitClosureDemo(false));

  renderAll();

  return {
    onShow() {
      relCanvas.resize();
    },
    onThemeChange() {
      relCanvas.render();
    },
  };
}
