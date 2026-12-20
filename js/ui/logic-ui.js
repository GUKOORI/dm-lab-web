/**
 * @fileoverview Module 3 UI Controller: Propositional Logic, Truth Table, PDNF/PCNF & Equivalence
 */

import { analyzeFormula, checkEquivalence } from '../core/logic.js';
import { escapeHtml } from './common.js';

export function initLogicModule() {
  const presetSelect = document.getElementById('logic-preset-select');
  const formulaInput = document.getElementById('logic-formula-input');
  const btnAnalyze = document.getElementById('logic-btn-analyze');
  const errorBox = document.getElementById('logic-error-box');
  const typeBadge = document.getElementById('logic-type-badge');
  const varsBadge = document.getElementById('logic-vars-badge');
  const tableHost = document.getElementById('logic-truth-table-host');
  const nfHost = document.getElementById('logic-nf-host');

  const eqInputA = document.getElementById('logic-eq-a');
  const eqInputB = document.getElementById('logic-eq-b');
  const btnEq = document.getElementById('logic-btn-eq');
  const eqBadge = document.getElementById('logic-eq-badge');
  const eqResult = document.getElementById('logic-eq-result');

  function insertAtCursor(input, text) {
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + text + input.value.slice(end);
    const caret = start + text.length;
    input.setSelectionRange(caret, caret);
    input.focus();
  }

  function runAnalyze() {
    errorBox.style.display = 'none';
    errorBox.textContent = '';
    try {
      const res = analyzeFormula(formulaInput.value, 8);

      // Classification badge
      const badgeCls =
        res.classification === 'tautology'
          ? 'badge-success'
          : res.classification === 'contradiction'
          ? 'badge-danger'
          : 'badge-info';
      typeBadge.className = `badge ${badgeCls}`;
      typeBadge.textContent = res.classificationLabel;
      varsBadge.textContent =
        res.variables.length > 0
          ? `变元：(${res.variables.join(', ')}) · ${res.rows.length} 行`
          : '无变元（常值公式）';

      // Build Truth Table HTML
      let thead = '<thead><tr><th>编码</th>';
      for (const v of res.variables) {
        thead += `<th>${escapeHtml(v)}</th>`;
      }
      res.subformulas.forEach((sf, idx) => {
        const isLast = idx === res.subformulas.length - 1;
        thead += `<th class="${isLast ? 'col-final' : ''}">${escapeHtml(sf.label)}</th>`;
      });
      thead += '<th>对应项</th></tr></thead>';

      const tbodyRows = res.rows
        .map((row) => {
          const rowCls = row.value === 1 ? 'row-true' : 'row-false';
          let tds = `<td>${row.index} (${escapeHtml(row.binary)})</td>`;
          for (const bit of row.bits) {
            tds += `<td>${bit}</td>`;
          }
          row.subValues.forEach((sv, idx) => {
            const isLast = idx === row.subValues.length - 1;
            tds += `<td class="${isLast ? 'col-final' : ''}">${sv}</td>`;
          });
          const termLabel =
            row.value === 1
              ? `<span style="color:var(--status-success)">${escapeHtml(row.mintermCode)}</span>`
              : `<span style="color:var(--status-danger)">${escapeHtml(row.maxtermCode)}</span>`;
          tds += `<td>${termLabel}</td>`;
          return `<tr class="${rowCls}">${tds}</tr>`;
        })
        .join('');

      tableHost.innerHTML = `<table class="data-table">${thead}<tbody>${tbodyRows}</tbody></table>`;

      // Render PDNF & PCNF cards
      nfHost.innerHTML = `
        <div class="nf-box">
          <div class="nf-box-title">
            <span style="color:var(--status-success)">主析取范式 (PDNF)</span>
            <span class="badge badge-success">${res.pdnf.indices.length} 个极小项</span>
          </div>
          <div class="nf-formula" style="margin-bottom:0.45rem">${escapeHtml(res.pdnf.shortNotation)}</div>
          <div class="nf-formula">${escapeHtml(res.pdnf.expanded)}</div>
        </div>
        <div class="nf-box">
          <div class="nf-box-title">
            <span style="color:var(--status-danger)">主合取范式 (PCNF)</span>
            <span class="badge badge-danger">${res.pcnf.indices.length} 个极大项</span>
          </div>
          <div class="nf-formula" style="margin-bottom:0.45rem">${escapeHtml(res.pcnf.shortNotation)}</div>
          <div class="nf-formula">${escapeHtml(res.pcnf.expanded)}</div>
        </div>
      `;
    } catch (err) {
      errorBox.style.display = 'block';
      errorBox.textContent = `语法错误：${err.message}`;
      typeBadge.className = 'badge badge-danger';
      typeBadge.textContent = '解析失败';
    }
  }

  function runEquivalenceCheck() {
    try {
      const res = checkEquivalence(eqInputA.value, eqInputB.value, 8);
      if (res.equivalent) {
        eqBadge.className = 'badge badge-success';
        eqBadge.textContent = '逻辑等价 (A ⇔ B)';
        eqResult.className = 'callout callout-success';
        eqResult.innerHTML =
          `<strong>验证通过：</strong><span class="mono">${escapeHtml(res.formattedA)}</span> ⇔ ` +
          `<span class="mono">${escapeHtml(res.formattedB)}</span>。<br>` +
          `在全部 ${res.totalRows} 组赋值（变元：${escapeHtml(res.variables.join(', ') || '无')}）下真值完全一致。`;
      } else {
        eqBadge.className = 'badge badge-danger';
        eqBadge.textContent = `不等价（${res.counterexamples.length} 处反例）`;
        eqResult.className = 'callout callout-danger';
        const first = res.counterexamples[0];
        const assignStr = res.variables.map((v) => `${v}=${first.env[v] ? 1 : 0}`).join(', ');
        const extraNote =
          res.counterexamples.length > 1 ? `（共检测到 ${res.counterexamples.length} 组反例赋值）` : '';
        eqResult.innerHTML =
          `<strong>不等价：</strong>存在反例赋值 <span class="mono">${escapeHtml(assignStr || '常值')}</span> ${extraNote}：<br>` +
          `此时 <span class="mono">${escapeHtml(res.formattedA)} = ${first.valA}</span>，而 ` +
          `<span class="mono">${escapeHtml(res.formattedB)} = ${first.valB}</span>。`;
      }
    } catch (err) {
      eqBadge.className = 'badge badge-danger';
      eqBadge.textContent = '公式有误';
      eqResult.className = 'callout callout-danger';
      eqResult.textContent = `解析错误：${err.message}`;
    }
  }

  // Track whichever logic formula input was focused last (main or equivalence A/B)
  let activeInput = formulaInput;
  [formulaInput, eqInputA, eqInputB].forEach((inp) => {
    inp.addEventListener('focus', () => {
      activeInput = inp;
    });
  });

  // Symbol pad insertion targets the active logic input
  document.querySelectorAll('.sym-btn[data-insert]').forEach((btn) => {
    btn.addEventListener('click', () => {
      insertAtCursor(activeInput || formulaInput, btn.getAttribute('data-insert'));
    });
  });

  document.getElementById('logic-btn-clear-input')?.addEventListener('click', () => {
    const target = activeInput || formulaInput;
    target.value = '';
    target.focus();
  });

  presetSelect.addEventListener('change', () => {
    formulaInput.value = presetSelect.value;
    activeInput = formulaInput;
    runAnalyze();
  });

  btnAnalyze.addEventListener('click', runAnalyze);
  formulaInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runAnalyze();
  });

  btnEq.addEventListener('click', runEquivalenceCheck);
  eqInputA.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runEquivalenceCheck();
  });
  eqInputB.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runEquivalenceCheck();
  });

  // Initial computation
  runAnalyze();
  runEquivalenceCheck();

  return {
    onShow() {},
    onThemeChange() {},
  };
}
