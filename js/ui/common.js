/**
 * @fileoverview Shared DOM Helpers, Safe Escaping, Toast Alerts, Step Player, and SVG Chart
 */

/**
 * Safely escape HTML special characters (crucial for math symbols like <a,b>, <->, ->).
 * @param {string|number} str
 * @returns {string}
 */
export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Show a transient non-blocking toast notification.
 * @param {string} message
 * @param {'info'|'success'|'danger'} [variant='info']
 */
export function showToast(message, variant = 'info') {
  const host = document.getElementById('toast-container');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `toast ${variant === 'success' ? 'toast-success' : variant === 'danger' ? 'toast-danger' : ''}`;
  el.textContent = message;
  host.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 200ms ease';
    setTimeout(() => el.remove(), 220);
  }, 2400);
}

/**
 * Download a plain text / Markdown file offline using Blob URL.
 * @param {string} filename
 * @param {string} content
 * @param {string} [mime='text/markdown;charset=utf-8']
 */
export function downloadTextFile(filename, content, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Lightweight, theme-aware, accessible modal dialog replacing native window.confirm().
 * @param {{ title: string, message: string, confirmText?: string, cancelText?: string, danger?: boolean }} opts
 * @returns {Promise<boolean>}
 */
export function showConfirmModal({
  title,
  message,
  confirmText = '确认',
  cancelText = '取消',
  danger = false,
}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="dm-modal-title">
        <h3 class="modal-title" id="dm-modal-title">${escapeHtml(title)}</h3>
        <p class="modal-message">${escapeHtml(message)}</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-sm" data-modal="cancel">${escapeHtml(cancelText)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'} btn-sm" data-modal="ok">${escapeHtml(confirmText)}</button>
        </div>
      </div>
    `;

    const cleanup = (result) => {
      window.removeEventListener('keydown', onKey);
      backdrop.remove();
      resolve(result);
    };

    const onKey = (e) => {
      if (e.key === 'Escape') cleanup(false);
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) cleanup(false);
    });
    backdrop.querySelector('[data-modal="cancel"]').addEventListener('click', () => cleanup(false));
    backdrop.querySelector('[data-modal="ok"]').addEventListener('click', () => cleanup(true));
    window.addEventListener('keydown', onKey);
    document.body.appendChild(backdrop);
    backdrop.querySelector('[data-modal="ok"]').focus();
  });
}

/**
 * Lightweight, theme-aware input modal replacing native window.prompt().
 * @param {{ title: string, message?: string, defaultValue?: string, placeholder?: string, inputType?: string }} opts
 * @returns {Promise<string|null>}
 */
export function showInputModal({
  title,
  message = '',
  defaultValue = '',
  placeholder = '',
  inputType = 'text',
}) {
  return new Promise((resolve) => {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="dm-modal-title">
        <h3 class="modal-title" id="dm-modal-title">${escapeHtml(title)}</h3>
        ${message ? `<p class="modal-message">${escapeHtml(message)}</p>` : ''}
        <input type="${escapeHtml(inputType)}" class="input input-mono modal-input" value="${escapeHtml(defaultValue)}" placeholder="${escapeHtml(placeholder)}" step="any">
        <div class="modal-actions">
          <button type="button" class="btn btn-sm" data-modal="cancel">取消</button>
          <button type="button" class="btn btn-primary btn-sm" data-modal="ok">确定</button>
        </div>
      </div>
    `;

    const inputEl = backdrop.querySelector('.modal-input');

    const cleanup = (val) => {
      window.removeEventListener('keydown', onKey);
      backdrop.remove();
      resolve(val);
    };

    const onKey = (e) => {
      if (e.key === 'Escape') cleanup(null);
      else if (e.key === 'Enter') cleanup(inputEl.value);
    };

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) cleanup(null);
    });
    backdrop.querySelector('[data-modal="cancel"]').addEventListener('click', () => cleanup(null));
    backdrop.querySelector('[data-modal="ok"]').addEventListener('click', () => cleanup(inputEl.value));
    window.addEventListener('keydown', onKey);
    document.body.appendChild(backdrop);
    inputEl.focus();
    inputEl.select();
  });
}

/**
 * Reusable Step-by-Step Animation Player Controller (for Warshall, Closures, Dijkstra, Kruskal, Euler).
 */
export class StepPlayer {
  /**
   * @param {HTMLElement} hostEl
   * @param {(step: object, index: number) => void} onStepChange
   */
  constructor(hostEl, onStepChange) {
    this.hostEl = hostEl;
    this.onStepChange = onStepChange;
    this.steps = [];
    this.index = 0;
    this.timer = null;
    this.intervalMs = 950;
  }

  load(steps, autoStart = false) {
    this.stop();
    this.steps = steps || [];
    this.index = 0;
    if (this.steps.length === 0) {
      this.hostEl.style.display = 'none';
      this.hostEl.innerHTML = '';
      return;
    }
    this.hostEl.style.display = 'block';
    this._render();
    this.onStepChange(this.steps[0], 0);
    if (autoStart && this.steps.length > 1) {
      this.play();
    }
  }

  clear() {
    this.stop();
    this.steps = [];
    this.index = 0;
    this.hostEl.style.display = 'none';
    this.hostEl.innerHTML = '';
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this._updatePlayBtn();
  }

  play() {
    if (this.steps.length <= 1) return;
    if (this.index >= this.steps.length - 1) {
      this.goTo(0);
    }
    this.stop();
    this.timer = setInterval(() => {
      if (this.index < this.steps.length - 1) {
        this.goTo(this.index + 1);
      } else {
        this.stop();
      }
    }, this.intervalMs);
    this._updatePlayBtn();
  }

  goTo(idx) {
    if (this.steps.length === 0) return;
    this.index = Math.max(0, Math.min(this.steps.length - 1, idx));
    this._updateUI();
    this.onStepChange(this.steps[this.index], this.index);
  }

  _render() {
    this.hostEl.innerHTML = `
      <div class="step-player">
        <div class="step-controls">
          <button type="button" class="btn btn-sm" data-sp="first" title="回到第 1 步">⏮</button>
          <button type="button" class="btn btn-sm" data-sp="prev">上一步</button>
          <button type="button" class="btn btn-primary btn-sm" data-sp="toggle">自动播放</button>
          <button type="button" class="btn btn-sm" data-sp="next">下一步</button>
          <button type="button" class="btn btn-sm" data-sp="last" title="跳到最终步">⏭</button>
          <span class="step-counter" data-sp="counter"></span>
        </div>
        <div class="step-desc" data-sp="desc"></div>
      </div>
    `;

    this.hostEl.querySelector('[data-sp="first"]').addEventListener('click', () => {
      this.stop();
      this.goTo(0);
    });
    this.hostEl.querySelector('[data-sp="prev"]').addEventListener('click', () => {
      this.stop();
      this.goTo(this.index - 1);
    });
    this.hostEl.querySelector('[data-sp="next"]').addEventListener('click', () => {
      this.stop();
      this.goTo(this.index + 1);
    });
    this.hostEl.querySelector('[data-sp="last"]').addEventListener('click', () => {
      this.stop();
      this.goTo(this.steps.length - 1);
    });
    this.hostEl.querySelector('[data-sp="toggle"]').addEventListener('click', () => {
      if (this.timer) this.stop();
      else this.play();
    });

    this._updateUI();
  }

  _updatePlayBtn() {
    const btn = this.hostEl.querySelector('[data-sp="toggle"]');
    if (btn) btn.textContent = this.timer ? '暂停播放' : '自动播放';
  }

  _updateUI() {
    const step = this.steps[this.index];
    if (!step) return;
    const counter = this.hostEl.querySelector('[data-sp="counter"]');
    const desc = this.hostEl.querySelector('[data-sp="desc"]');
    const prevBtn = this.hostEl.querySelector('[data-sp="prev"]');
    const nextBtn = this.hostEl.querySelector('[data-sp="next"]');
    if (counter) counter.textContent = `步骤 ${this.index + 1} / ${this.steps.length}`;
    if (desc) {
      desc.innerHTML = `<strong>${escapeHtml(step.title || '')}</strong><br>${escapeHtml(step.description || '')}`;
    }
    if (prevBtn) prevBtn.disabled = this.index === 0;
    if (nextBtn) nextBtn.disabled = this.index === this.steps.length - 1;
    this._updatePlayBtn();
  }
}

/**
 * Render a clean, theme-aware horizontal SVG accuracy bar chart for exam chapter diagnostics.
 * @param {HTMLElement} hostEl
 * @param {{name: string, correct: number, total: number, accuracy: number}[]} stats
 */
export function renderChapterBarChart(hostEl, stats) {
  const rowH = 34;
  const padTop = 12;
  const labelW = 104;
  const barMaxW = 200;
  const rightPad = 82;
  const width = labelW + barMaxW + rightPad;
  const height = padTop + stats.length * rowH + 8;

  const rowsSvg = stats
    .map((st, idx) => {
      const y = padTop + idx * rowH;
      const barW = Math.round((st.accuracy / 100) * barMaxW);
      const fillVar =
        st.accuracy >= 80
          ? 'var(--status-success)'
          : st.accuracy >= 60
          ? 'var(--status-warning)'
          : 'var(--status-danger)';
      return `
        <g transform="translate(0, ${y})">
          <text x="${labelW - 8}" y="16" text-anchor="end" fill="var(--text-primary)" font-size="12.5" font-weight="500">${escapeHtml(st.name)}</text>
          <rect x="${labelW}" y="4" width="${barMaxW}" height="16" rx="4" fill="var(--bg-surface-alt)" stroke="var(--border-subtle)" />
          <rect x="${labelW}" y="4" width="${Math.max(barW, st.accuracy > 0 ? 4 : 0)}" height="16" rx="4" fill="${fillVar}" />
          <text x="${labelW + barMaxW + 8}" y="16" fill="var(--text-secondary)" font-family="var(--font-mono)" font-size="12">${st.accuracy}% (${st.correct}/${st.total})</text>
        </g>
      `;
    })
    .join('');

  hostEl.innerHTML = `
    <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="各章节正确率柱状图">
      ${rowsSvg}
    </svg>
  `;
}
