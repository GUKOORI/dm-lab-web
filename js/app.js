/**
 * @fileoverview DM-Lab Web Application Entry Point
 * Coordinates Dark/Light theme switching (including mobile status-bar theme-color),
 * URL hash module routing (#poset/#relation/#logic/#graph/#exam), tab onShow/onHide
 * lifecycle sync, keyboard shortcuts (Alt+1..5, Alt+F), and offline Service Worker.
 */

import { initPosetModule } from './ui/poset-ui.js';
import { initRelationModule } from './ui/relation-ui.js';
import { initLogicModule } from './ui/logic-ui.js';
import { initGraphModule } from './ui/graph-ui.js';
import { initExamModule } from './ui/exam-ui.js';
import { initCheatsheetDrawer } from './ui/cheatsheet-ui.js';

const THEME_STORAGE_KEY = 'dmlab_web_theme';

function initTheme(onThemeChanged) {
  const root = document.documentElement;
  const toggleBtn = document.getElementById('btn-theme-toggle');
  const iconEl = document.getElementById('theme-icon');
  const labelEl = document.getElementById('theme-label');
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    const next = theme === 'light' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    if (themeColorMeta) {
      themeColorMeta.setAttribute('content', next === 'light' ? '#f4f2ec' : '#0d1117');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors in restricted private/offline contexts
    }
    if (next === 'dark') {
      iconEl.textContent = '☀';
      labelEl.textContent = '护眼浅色';
    } else {
      iconEl.textContent = '☾';
      labelEl.textContent = '极客深色';
    }
    // Wait one animation frame so computed CSS variables settle before Canvas redraw
    requestAnimationFrame(() => onThemeChanged(next));
  }

  let saved = 'dark';
  try {
    saved = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
  } catch {
    saved = 'dark';
  }
  applyTheme(saved);

  toggleBtn.addEventListener('click', () => {
    const cur = root.getAttribute('data-theme') || 'dark';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  });
}

function registerOfflineSW() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Silently ignore if SW registration is blocked by browser privacy mode
    });
  }
}

function bootstrap() {
  initCheatsheetDrawer();

  const controllers = {
    poset: initPosetModule(),
    relation: initRelationModule(),
    logic: initLogicModule(),
    graph: initGraphModule(),
    exam: initExamModule(),
  };

  const tabs = [...document.querySelectorAll('.nav-tab[data-module]')];
  const panels = new Map(
    [...document.querySelectorAll('.module-panel')].map((el) => [el.id.replace('panel-', ''), el])
  );

  let activeModuleKey = null;

  function activateModule(moduleKey, syncHash = true) {
    if (!panels.has(moduleKey)) return;

    if (activeModuleKey && activeModuleKey !== moduleKey) {
      controllers[activeModuleKey]?.onHide?.();
    }
    activeModuleKey = moduleKey;

    for (const tab of tabs) {
      const isTarget = tab.getAttribute('data-module') === moduleKey;
      tab.setAttribute('aria-selected', String(isTarget));
    }

    for (const [key, panel] of panels.entries()) {
      panel.classList.toggle('is-active', key === moduleKey);
    }

    if (syncHash) {
      try {
        const targetHash = `#${moduleKey}`;
        if (window.location.hash !== targetHash) {
          history.replaceState(null, '', targetHash);
        }
      } catch {
        // Ignore in sandboxed/file contexts
      }
    }

    requestAnimationFrame(() => {
      controllers[moduleKey]?.onShow?.();
    });
  }

  for (const tab of tabs) {
    tab.addEventListener('click', () => {
      activateModule(tab.getAttribute('data-module'));
    });
  }

  window.addEventListener('hashchange', () => {
    const hashKey = window.location.hash.replace(/^#/, '');
    if (panels.has(hashKey) && hashKey !== activeModuleKey) {
      activateModule(hashKey, false);
    }
  });

  // Keyboard shortcuts: Alt+1..5 to switch modules
  const moduleOrder = ['poset', 'relation', 'logic', 'graph', 'exam'];
  window.addEventListener('keydown', (evt) => {
    if (!evt.altKey || evt.ctrlKey || evt.metaKey) return;
    const idx = Number(evt.key) - 1;
    if (idx >= 0 && idx < moduleOrder.length) {
      evt.preventDefault();
      activateModule(moduleOrder[idx]);
    }
  });

  initTheme(() => {
    for (const ctrl of Object.values(controllers)) {
      ctrl?.onThemeChange?.();
    }
  });

  // Collapse secondary toolbar drawers by default on mobile phones to keep canvas + results visible
  const mobileMQ = window.matchMedia('(max-width: 720px)');
  const syncExtraToolbars = (isMobile) => {
    document.querySelectorAll('details.toolbar-extra').forEach((el) => {
      el.open = !isMobile;
    });
  };
  syncExtraToolbars(mobileMQ.matches);
  if (typeof mobileMQ.addEventListener === 'function') {
    mobileMQ.addEventListener('change', (e) => syncExtraToolbars(e.matches));
  }

  // Restore initial module from URL hash (e.g. #exam, #logic) or default to poset
  const initialHash = window.location.hash.replace(/^#/, '');
  const initialKey = panels.has(initialHash) ? initialHash : 'poset';
  activateModule(initialKey, false);

  registerOfflineSW();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
