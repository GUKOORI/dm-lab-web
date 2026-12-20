/**
 * @fileoverview Interactive 02324 High-Frequency Formula & Theorem Cheatsheet Drawer
 * Supports live keyword filtering across formulas, tables, and chapter names,
 * collapsible sections, Esc/backdrop close, and Alt+F shortcut.
 */

import { CHEATSHEET_SECTIONS } from '../exam/cheatsheet-data.js';
import { escapeHtml } from './common.js';

export function initCheatsheetDrawer() {
  const openBtn = document.getElementById('btn-cheatsheet-open');
  const closeBtn = document.getElementById('btn-cheatsheet-close');
  const backdrop = document.getElementById('cheatsheet-backdrop');
  const drawer = document.getElementById('cheatsheet-drawer');
  const searchInput = document.getElementById('cs-search-input');
  const expandAllBtn = document.getElementById('cs-btn-expand-all');
  const bodyHost = document.getElementById('cs-body-host');

  if (!drawer || !backdrop || !bodyHost) {
    return { open() {}, close() {}, toggle() {} };
  }

  let isOpen = false;
  let allExpanded = false;

  function renderSections(query = '') {
    const q = query.trim().toLowerCase();
    const matched = [];

    for (const sec of CHEATSHEET_SECTIONS) {
      const secHeaderMatch =
        !q ||
        sec.chapter.toLowerCase().includes(q) ||
        sec.title.toLowerCase().includes(q) ||
        sec.keywords.toLowerCase().includes(q);

      const matchedItems = (sec.items || []).filter(
        (it) =>
          secHeaderMatch ||
          it.name.toLowerCase().includes(q) ||
          it.expr.toLowerCase().includes(q)
      );

      const tableMatch =
        sec.table &&
        (secHeaderMatch ||
          sec.table.headers.some((h) => h.toLowerCase().includes(q)) ||
          sec.table.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q))));

      if (matchedItems.length > 0 || tableMatch) {
        matched.push({
          ...sec,
          items: secHeaderMatch ? sec.items : matchedItems,
          showTable: Boolean(tableMatch),
        });
      }
    }

    if (matched.length === 0) {
      bodyHost.innerHTML = `<div class="wb-empty-state">未检索到与「${escapeHtml(query)}」相关的公式或定理，试试搜索：德摩根、哈夫曼、欧拉、幺元、格、传递。</div>`;
      return;
    }

    bodyHost.innerHTML = matched
      .map((sec, idx) => {
        const shouldOpen = Boolean(q) || allExpanded || idx === 0;
        let tableHtml = '';
        if (sec.showTable && sec.table) {
          const ths = sec.table.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
          const trs = sec.table.rows
            .map((row) => `<tr>${row.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
            .join('');
          tableHtml = `<div class="cs-table-wrap"><table class="cs-table"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
        }

        const itemsHtml = (sec.items || [])
          .map(
            (it) => `
            <div class="cs-item">
              <div class="cs-item-name">${escapeHtml(it.name)}</div>
              <div class="cs-item-expr">${escapeHtml(it.expr)}</div>
            </div>
          `
          )
          .join('');

        return `
          <details class="cs-section" ${shouldOpen ? 'open' : ''}>
            <summary>
              <span><span class="badge badge-accent" style="margin-right:0.35rem">${escapeHtml(sec.chapter)}</span>${escapeHtml(sec.title)}</span>
              <span style="color:var(--text-muted);font-size:0.76rem">▾</span>
            </summary>
            <div class="cs-section-body">
              ${tableHtml}
              ${itemsHtml}
            </div>
          </details>
        `;
      })
      .join('');
  }

  function open() {
    isOpen = true;
    backdrop.classList.add('is-open');
    drawer.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
    drawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (!bodyHost.innerHTML) renderSections('');
  }

  function close() {
    isOpen = false;
    backdrop.classList.remove('is-open');
    drawer.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    drawer.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  function toggle() {
    if (isOpen) close();
    else open();
  }

  openBtn?.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  backdrop.addEventListener('click', close);

  searchInput?.addEventListener('input', () => {
    renderSections(searchInput.value);
  });

  expandAllBtn?.addEventListener('click', () => {
    allExpanded = !allExpanded;
    expandAllBtn.textContent = allExpanded ? '全部折叠' : '全部展开';
    renderSections(searchInput.value);
  });

  window.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape' && isOpen) {
      close();
    } else if (evt.altKey && !evt.ctrlKey && !evt.metaKey && evt.key.toLowerCase() === 'f') {
      evt.preventDefault();
      toggle();
    }
  });

  renderSections('');

  return { open, close, toggle };
}
