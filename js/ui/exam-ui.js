/**
 * @fileoverview Module 5 UI Controller: Self-Study Discrete Math (02324) Mock Exam Engine,
 * Local Wrong-Question Book & Focused Practice Mode, and A4 Print Mode.
 * Supports Choice (单选), Judge (判断), and Fill-in-Blank/Calculation (填空计算) questions.
 */

import {
  CHAPTERS,
  buildWrongNotesMarkdown,
  checkSingleAnswer,
  generateExamPaper,
  gradeExam,
} from '../exam/exam-engine.js';
import {
  clearWrongBook,
  exportWrongBookMarkdown,
  loadExamStats,
  loadWrongBook,
  recordExamStats,
  recordWrongItems,
  removeWrongItem,
} from '../exam/wrong-book.js';
import {
  downloadTextFile,
  escapeHtml,
  renderChapterBarChart,
  showConfirmModal,
  showToast,
} from './common.js';

const LETTERS = ['A', 'B', 'C', 'D'];

export function initExamModule() {
  const sizeSelect = document.getElementById('exam-preset-size');
  const chapterFilterSelect = document.getElementById('exam-chapter-filter');
  const typeFilterSelect = document.getElementById('exam-type-filter');
  const btnGenerate = document.getElementById('exam-btn-generate');

  const btnModeOnline = document.getElementById('exam-mode-online');
  const btnModeWrongBook = document.getElementById('exam-mode-wrongbook');
  const btnModePrint = document.getElementById('exam-mode-print');
  const wbCountSpan = document.getElementById('exam-wb-count');
  const printAnsWrap = document.getElementById('exam-print-ans-wrap');
  const printWithAnsCheckbox = document.getElementById('exam-print-with-answers');
  const btnDoPrint = document.getElementById('exam-btn-do-print');

  const onlineView = document.getElementById('exam-online-view');
  const studyStatsEl = document.getElementById('exam-study-stats');
  const wrongBookView = document.getElementById('exam-wrong-book-view');
  const printSheet = document.getElementById('exam-print-sheet');

  const paperCodeBadge = document.getElementById('exam-paper-code');
  const progressBadge = document.getElementById('exam-progress-badge');
  const timerDisplay = document.getElementById('exam-timer-display');
  const btnPause = document.getElementById('exam-btn-pause');
  const btnSubmit = document.getElementById('exam-btn-submit');
  const btnExportMd = document.getElementById('exam-btn-export-md');
  const statusBadge = document.getElementById('exam-status-badge');
  const qNavHost = document.getElementById('exam-q-nav');
  const questionsHost = document.getElementById('exam-questions-host');
  const reportPanel = document.getElementById('exam-report-panel');
  const scoreBadge = document.getElementById('exam-score-badge');
  const summaryMetrics = document.getElementById('exam-summary-metrics');
  const chapterChartHost = document.getElementById('exam-chapter-chart');

  let currentPaper = null;
  let userAnswers = {};
  let submitted = false;
  let lastGrade = null;
  let viewMode = 'online'; // 'online' | 'wrongbook' | 'print'
  let tabActive = false;
  let timerPaused = false;

  // Wrong book state
  let wbFilterChapter = 'all';
  let wbDrillMode = false;
  let wbDrillIndex = 0;
  let wbDrillItems = [];
  let wbDrillPick = null;
  let wbDrillChecked = null; // null | { isCorrect, userDisplay, rightDisplay }

  let remainingSeconds = 0;
  let timerHandle = null;

  function refreshWrongBookBadge() {
    const items = loadWrongBook();
    if (wbCountSpan) wbCountSpan.textContent = String(items.length);
    return items;
  }

  function renderStudyStats() {
    if (!studyStatsEl) return;
    const st = loadExamStats();
    if (st.examsTaken === 0) {
      studyStatsEl.style.display = 'none';
      return;
    }
    studyStatsEl.style.display = 'flex';
    studyStatsEl.innerHTML =
      `<span>累计模考 <strong>${st.examsTaken}</strong> 场</span>` +
      `<span>累计刷题 <strong>${st.totalAnswered}</strong> 道</span>` +
      `<span>综合正确率 <strong>${st.accuracy}%</strong></span>` +
      `<span>历史最高 <strong>${st.bestScore}</strong> 分</span>`;
  }

  function formatTime(sec) {
    const s = Math.max(0, sec);
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function syncPauseUI() {
    if (btnPause) {
      btnPause.disabled = submitted;
      btnPause.setAttribute('aria-pressed', String(timerPaused));
      btnPause.textContent = timerPaused ? '继续计时' : '暂停计时';
    }
    timerDisplay.classList.toggle('is-paused', timerPaused || !tabActive || viewMode !== 'online');
  }

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function startTimer(minutes) {
    stopTimer();
    timerPaused = false;
    remainingSeconds = minutes * 60;
    timerDisplay.textContent = formatTime(remainingSeconds);
    timerDisplay.classList.remove('is-urgent');
    syncPauseUI();

    timerHandle = setInterval(() => {
      if (submitted) {
        stopTimer();
        return;
      }
      // Only tick when user is actively taking the online exam on a visible tab
      if (!tabActive || viewMode !== 'online' || timerPaused || document.visibilityState !== 'visible') {
        return;
      }
      remainingSeconds--;
      timerDisplay.textContent = formatTime(remainingSeconds);
      if (remainingSeconds <= 180) {
        timerDisplay.classList.add('is-urgent');
      }
      if (remainingSeconds <= 0) {
        stopTimer();
        showToast('考试时间已到，系统已自动交卷批改！', 'info');
        submitExam();
      }
    }, 1000);
  }

  function isQuestionAnswered(q) {
    const val = userAnswers[q.number];
    if (q.questionType === 'fill') {
      return typeof val === 'string' && val.trim().length > 0;
    }
    return val !== undefined && val !== null;
  }

  function updateProgress() {
    if (!currentPaper) return;
    const answeredCount = currentPaper.questions.filter(isQuestionAnswered).length;
    progressBadge.textContent = `已答 ${answeredCount} / ${currentPaper.totalQuestions}`;
  }

  function renderNavStrip() {
    if (!currentPaper) return;
    qNavHost.innerHTML = currentPaper.questions
      .map((q) => {
        const cls = ['q-nav-btn'];
        if (submitted && lastGrade) {
          const item = lastGrade.items[q.number - 1];
          cls.push(item.isCorrect ? 'is-correct' : 'is-wrong');
        } else if (isQuestionAnswered(q)) {
          cls.push('is-answered');
        }
        return `<button type="button" class="${cls.join(' ')}" data-jump-q="${q.number}">${q.number}</button>`;
      })
      .join('');

    qNavHost.querySelectorAll('[data-jump-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const num = btn.getAttribute('data-jump-q');
        const target = document.getElementById(`exam-q-card-${num}`);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  }

  /**
   * Render interactive body (choice / judge / fill) for an online exam question.
   */
  function renderQuestionInteractiveBody(q, picked, isLocked, gradedItem) {
    const qType = q.questionType || 'choice';

    if (qType === 'fill') {
      const val = typeof picked === 'string' ? picked : '';
      const cls = ['fill-input'];
      if (gradedItem) cls.push(gradedItem.isCorrect ? 'is-right' : 'is-wrong');
      const feedback = gradedItem
        ? gradedItem.isCorrect
          ? `<span class="fill-answer-feedback" style="color:var(--status-success)">✓ 回答正确</span>`
          : `<span class="fill-answer-feedback" style="color:var(--status-danger)">✕ 正确答案：${escapeHtml(q.correctText)}</span>`
        : '';
      return `
        <div class="fill-answer-box">
          <input type="text" class="${cls.join(' ')}" data-fill-q="${q.number}" value="${escapeHtml(val)}" placeholder="${escapeHtml(q.placeholder || '请输入答案')}" autocomplete="off" ${isLocked ? 'disabled' : ''}>
          ${feedback}
        </div>
      `;
    }

    const isJudge = qType === 'judge';
    const optsHtml = (q.options || [])
      .map((opt, idx) => {
        const optCls = ['exam-option'];
        if (isLocked) {
          optCls.push('is-locked');
          if (idx === q.answerIndex) optCls.push('is-right');
          else if (picked === idx) optCls.push('is-wrong-pick');
        } else if (picked === idx) {
          optCls.push('is-selected');
        }
        const keyPrefix = isJudge ? '' : `<span class="exam-opt-key">${LETTERS[idx]}.</span>`;
        return `
          <button type="button" class="${optCls.join(' ')}" data-q="${q.number}" data-opt="${idx}" ${isLocked ? 'disabled' : ''}>
            ${keyPrefix}
            <span>${escapeHtml(opt)}</span>
          </button>
        `;
      })
      .join('');

    return `<div class="exam-options ${isJudge ? 'is-judge' : ''}">${optsHtml}</div>`;
  }

  function renderQuestions() {
    if (!currentPaper) return;
    if (currentPaper.questions.length === 0) {
      questionsHost.innerHTML = `<div class="wb-empty-state">当前筛选条件下暂无匹配题目，请切换「章节」或「题型」后重新生成试卷。</div>`;
      return;
    }

    questionsHost.innerHTML = currentPaper.questions
      .map((q) => {
        const picked = userAnswers[q.number];
        const gradedItem = submitted && lastGrade ? lastGrade.items[q.number - 1] : null;
        const cardCls = ['exam-question-card'];
        if (gradedItem) cardCls.push(gradedItem.isCorrect ? 'is-correct' : 'is-wrong');

        const typeBadgeCls =
          q.questionType === 'fill'
            ? 'badge-warning'
            : q.questionType === 'judge'
            ? 'badge-info'
            : 'badge-accent';

        const statusPill = gradedItem
          ? gradedItem.isCorrect
            ? '<span class="badge badge-success">回答正确 ✓</span>'
            : `<span class="badge badge-danger">答错 · 答案：${escapeHtml(gradedItem.rightDisplay)}</span>`
          : '';

        const expHtml = submitted
          ? `<div class="exam-explanation"><strong>分步解析：</strong>\n${escapeHtml(q.explanation)}</div>` +
            (gradedItem?.isCorrect
              ? `<div class="wb-card-actions"><button type="button" class="btn btn-sm" data-bookmark-q="${q.number}">收藏进错题本（标记易错/蒙对）</button></div>`
              : '')
          : '';

        return `
          <article class="${cardCls.join(' ')}" id="exam-q-card-${q.number}">
            <div class="exam-q-meta">
              <div class="exam-q-tags">
                <span class="badge ${typeBadgeCls}">第 ${q.number} 题 · ${escapeHtml(q.typeLabel || '单选题')}</span>
                <span class="badge">${escapeHtml(q.chapterName)}</span>
                <span class="knowledge-tag">考点：${escapeHtml(q.knowledgeTag || q.chapterName)}</span>
              </div>
              ${statusPill}
            </div>
            <p class="exam-q-stem">${escapeHtml(q.stem)}</p>
            ${renderQuestionInteractiveBody(q, picked, submitted, gradedItem)}
            ${expHtml}
          </article>
        `;
      })
      .join('');

    if (!submitted) {
      questionsHost.querySelectorAll('.exam-option').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qNum = Number(btn.getAttribute('data-q'));
          const optIdx = Number(btn.getAttribute('data-opt'));
          userAnswers[qNum] = optIdx;
          updateProgress();
          renderNavStrip();
          const card = document.getElementById(`exam-q-card-${qNum}`);
          if (card) {
            card.querySelectorAll('.exam-option').forEach((b) => {
              b.classList.toggle('is-selected', Number(b.getAttribute('data-opt')) === optIdx);
            });
          }
        });
      });

      questionsHost.querySelectorAll('[data-fill-q]').forEach((input) => {
        input.addEventListener('input', () => {
          const qNum = Number(input.getAttribute('data-fill-q'));
          userAnswers[qNum] = input.value;
          updateProgress();
          renderNavStrip();
        });
      });
    } else if (lastGrade) {
      questionsHost.querySelectorAll('[data-bookmark-q]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const qNum = Number(btn.getAttribute('data-bookmark-q'));
          const item = lastGrade.items.find((it) => it.number === qNum);
          if (!item) return;
          recordWrongItems([item]);
          refreshWrongBookBadge();
          btn.disabled = true;
          btn.textContent = '已收藏至错题本 ✓';
          showToast(`第 ${qNum} 题已手动收藏进错题本`, 'success');
        });
      });
    }
  }

  function renderPrintSheet() {
    if (!currentPaper) return;
    const includeAnswers = printWithAnsCheckbox.checked;

    const qListHtml = currentPaper.questions
      .map((q) => {
        let bodyHtml = '';
        if (q.questionType === 'fill') {
          bodyHtml = `<div style="padding-left:16px;font-size:10pt;color:#444">作答区：__________________________</div>`;
        } else if (q.questionType === 'judge') {
          bodyHtml = `<div class="print-q-options"><div><strong>[ ]</strong> 正确 (✓)</div><div><strong>[ ]</strong> 错误 (✕)</div></div>`;
        } else {
          const opts = q.options
            .map((opt, idx) => `<div><strong>${LETTERS[idx]}.</strong> ${escapeHtml(opt)}</div>`)
            .join('');
          bodyHtml = `<div class="print-q-options">${opts}</div>`;
        }
        return `
          <div class="print-question">
            <p class="print-q-stem"><strong>${q.number}.</strong> [${escapeHtml(q.chapterName)} · ${escapeHtml(q.typeLabel || '单选题')}] ${escapeHtml(q.stem)}</p>
            ${bodyHtml}
          </div>
        `;
      })
      .join('');

    let ansHtml = '';
    if (includeAnswers) {
      const items = currentPaper.questions
        .map((q) => {
          const ansDisplay =
            q.questionType === 'choice'
              ? `${LETTERS[q.answerIndex]}. ${q.options[q.answerIndex]}`
              : q.correctText;
          return `
            <div class="print-answer-item">
              <strong>第 ${q.number} 题（${escapeHtml(ansDisplay)}）</strong> [${escapeHtml(q.knowledgeTag || q.chapterName)}]：${escapeHtml(q.explanation)}
            </div>
          `;
        })
        .join('');
      ansHtml = `
        <section class="print-answer-section">
          <h3 class="print-answer-title">参考答案与分步解析（卷号：${escapeHtml(currentPaper.paperCode)}）</h3>
          ${items}
        </section>
      `;
    }

    printSheet.innerHTML = `
      <div class="print-paper-header">
        <h2 class="print-paper-title">全国高等教育自学考试 · 离散数学（02324）全真模拟试卷</h2>
        <p class="print-paper-subtitle">卷号：${escapeHtml(currentPaper.paperCode)} · 共 ${currentPaper.totalQuestions} 题 · 建议用时 ${currentPaper.durationMinutes} 分钟 · 满分 100 分</p>
        <div class="print-meta-row">
          <span>姓名：________________</span>
          <span>准考证号：____________________</span>
          <span>得分：__________</span>
        </div>
      </div>
      <div>${qListHtml}</div>
      ${ansHtml}
    `;
  }

  // ==========================================================================
  // LOCAL WRONG BOOK & FOCUSED PRACTICE MODE
  // ==========================================================================
  function renderWrongBook() {
    const allItems = refreshWrongBookBadge();
    const filtered =
      wbFilterChapter === 'all'
        ? allItems
        : allItems.filter((it) => it.chapter === wbFilterChapter);

    if (wbDrillMode && wbDrillItems.length > 0) {
      renderWrongBookDrill();
      return;
    }
    wbDrillMode = false;

    const chapterCounts = new Map();
    for (const it of allItems) {
      chapterCounts.set(it.chapter, (chapterCounts.get(it.chapter) || 0) + 1);
    }

    const filterBtns = [
      `<button type="button" class="node-chip ${wbFilterChapter === 'all' ? 'is-selected' : ''}" data-wb-ch="all">全部 (${allItems.length})</button>`,
      ...CHAPTERS.filter((c) => (chapterCounts.get(c.id) || 0) > 0).map(
        (c) =>
          `<button type="button" class="node-chip ${wbFilterChapter === c.id ? 'is-selected' : ''}" data-wb-ch="${c.id}">${escapeHtml(c.name)} (${chapterCounts.get(c.id)})</button>`
      ),
    ].join('');

    let bodyHtml = '';
    if (allItems.length === 0) {
      bodyHtml = `
        <div class="wb-empty-state">
          <p style="margin:0 0 0.5rem;font-size:0.98rem;font-weight:600;color:var(--text-primary)">本地错题本目前为空</p>
          <p style="margin:0 0 0.9rem;font-size:0.85rem">在「在线模考」中交卷批改后，所有答错或未作答的题目会自动收录到这里，支持碎片时间反复专练与手动移出。</p>
          <button type="button" class="btn btn-primary btn-sm" id="wb-go-exam">前往在线模考刷题</button>
        </div>
      `;
    } else if (filtered.length === 0) {
      bodyHtml = `<div class="wb-empty-state">当前章节下暂无错题。</div>`;
    } else {
      bodyHtml = filtered
        .map((item, idx) => {
          const rightDisplay =
            item.questionType === 'choice' && item.options?.[item.answerIndex]
              ? `${LETTERS[item.answerIndex]}. ${item.options[item.answerIndex]}`
              : item.correctText;
          return `
            <article class="exam-question-card is-wrong">
              <div class="exam-q-meta">
                <div class="exam-q-tags">
                  <span class="badge badge-danger">错题 #${idx + 1} · 错 ${item.wrongCount || 1} 次</span>
                  <span class="badge">${escapeHtml(item.chapterName)}</span>
                  <span class="badge badge-info">${escapeHtml(item.typeLabel || '单选题')}</span>
                  <span class="knowledge-tag">考点：${escapeHtml(item.knowledgeTag || item.chapterName)}</span>
                </div>
              </div>
              <p class="exam-q-stem">${escapeHtml(item.stem)}</p>
              <div class="callout" style="font-size:0.83rem">
                <strong>上次作答：</strong>${escapeHtml(item.userLastAnswer || '未作答')} &nbsp;|&nbsp;
                <strong style="color:var(--status-success)">正确答案：</strong><span class="mono">${escapeHtml(rightDisplay)}</span>
              </div>
              <details style="margin-top:0.55rem">
                <summary style="cursor:pointer;font-size:0.84rem;color:var(--accent-primary);font-weight:600">查看分步解析</summary>
                <div class="exam-explanation">${escapeHtml(item.explanation)}</div>
              </details>
              <div class="wb-card-actions">
                <button type="button" class="btn btn-primary btn-sm" data-wb-drill-one="${escapeHtml(item.id)}">重做此题</button>
                <button type="button" class="btn btn-sm" data-wb-remove="${escapeHtml(item.id)}">已掌握，移出错题本</button>
              </div>
            </article>
          `;
        })
        .join('');
    }

    wrongBookView.innerHTML = `
      <div class="wb-summary-bar">
        <div class="toolbar-group">
          <span class="badge badge-accent">本地自动持久化 · 共 ${allItems.length} 道错题</span>
          ${filtered.length > 0 ? `<button type="button" class="btn btn-primary btn-sm" id="wb-btn-start-drill">开始错题专练（${filtered.length} 题）</button>` : ''}
        </div>
        <div class="toolbar-group">
          <button type="button" class="btn btn-sm" id="wb-btn-export" ${allItems.length === 0 ? 'disabled' : ''}>导出错题本 MD</button>
          <button type="button" class="btn btn-danger btn-sm" id="wb-btn-clear" ${allItems.length === 0 ? 'disabled' : ''}>清空错题本</button>
        </div>
      </div>
      ${allItems.length > 0 ? `<div class="wb-chapter-filters">${filterBtns}</div>` : ''}
      <div>${bodyHtml}</div>
    `;

    wrongBookView.querySelector('#wb-go-exam')?.addEventListener('click', () => setViewMode('online'));
    wrongBookView.querySelectorAll('[data-wb-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        wbFilterChapter = btn.getAttribute('data-wb-ch');
        renderWrongBook();
      });
    });
    wrongBookView.querySelector('#wb-btn-start-drill')?.addEventListener('click', () => {
      wbDrillItems = filtered.slice();
      wbDrillIndex = 0;
      wbDrillPick = null;
      wbDrillChecked = null;
      wbDrillMode = true;
      renderWrongBook();
    });
    wrongBookView.querySelectorAll('[data-wb-drill-one]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-wb-drill-one');
        const target = allItems.find((it) => it.id === id);
        if (!target) return;
        wbDrillItems = [target];
        wbDrillIndex = 0;
        wbDrillPick = null;
        wbDrillChecked = null;
        wbDrillMode = true;
        renderWrongBook();
      });
    });
    wrongBookView.querySelectorAll('[data-wb-remove]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-wb-remove');
        removeWrongItem(id);
        showToast('已从错题本移出', 'success');
        renderWrongBook();
      });
    });
    wrongBookView.querySelector('#wb-btn-export')?.addEventListener('click', () => {
      const md = exportWrongBookMarkdown(allItems);
      downloadTextFile('wrong_notes_web.md', md);
      showToast('已导出本地错题本 wrong_notes_web.md', 'success');
    });
    wrongBookView.querySelector('#wb-btn-clear')?.addEventListener('click', async () => {
      const ok = await showConfirmModal({
        title: '清空本地错题本',
        message: `确认清空全部 ${allItems.length} 道本地错题吗？此操作不可恢复。`,
        confirmText: '确认清空',
        danger: true,
      });
      if (!ok) return;
      clearWrongBook();
      showToast('已清空本地错题本', 'info');
      renderWrongBook();
    });
  }

  function renderWrongBookDrill() {
    if (wbDrillIndex >= wbDrillItems.length) {
      wbDrillMode = false;
      renderWrongBook();
      return;
    }

    const q = wbDrillItems[wbDrillIndex];
    const qType = q.questionType || 'choice';
    const isChecked = wbDrillChecked !== null;

    let inputHtml = '';
    if (qType === 'fill') {
      const val = typeof wbDrillPick === 'string' ? wbDrillPick : '';
      const cls = ['fill-input'];
      if (isChecked) cls.push(wbDrillChecked.isCorrect ? 'is-right' : 'is-wrong');
      inputHtml = `
        <div class="fill-answer-box">
          <input type="text" class="${cls.join(' ')}" id="wb-drill-fill-input" value="${escapeHtml(val)}" placeholder="${escapeHtml(q.placeholder || '请输入答案')}" autocomplete="off" ${isChecked ? 'disabled' : ''}>
        </div>
      `;
    } else {
      const isJudge = qType === 'judge';
      const optsHtml = (q.options || [])
        .map((opt, idx) => {
          const optCls = ['exam-option'];
          if (isChecked) {
            optCls.push('is-locked');
            if (idx === q.answerIndex) optCls.push('is-right');
            else if (wbDrillPick === idx) optCls.push('is-wrong-pick');
          } else if (wbDrillPick === idx) {
            optCls.push('is-selected');
          }
          const keyPrefix = isJudge ? '' : `<span class="exam-opt-key">${LETTERS[idx]}.</span>`;
          return `
            <button type="button" class="${optCls.join(' ')}" data-wb-opt="${idx}" ${isChecked ? 'disabled' : ''}>
              ${keyPrefix}
              <span>${escapeHtml(opt)}</span>
            </button>
          `;
        })
        .join('');
      inputHtml = `<div class="exam-options ${isJudge ? 'is-judge' : ''}">${optsHtml}</div>`;
    }

    let resultHtml = '';
    if (isChecked) {
      const bannerCls = wbDrillChecked.isCorrect ? 'callout-success' : 'callout-danger';
      const bannerTitle = wbDrillChecked.isCorrect
        ? '回答正确 ✓！你已攻克此题，可以点击下方按钮移出错题本。'
        : `回答有误 ✕（你的作答：${escapeHtml(wbDrillChecked.userDisplay)}，正确答案：${escapeHtml(wbDrillChecked.rightDisplay)}），已保留在错题本中。`;
      resultHtml = `
        <div class="callout ${bannerCls}" style="margin-top:0.75rem"><strong>${bannerTitle}</strong></div>
        <div class="exam-explanation"><strong>分步解析：</strong>\n${escapeHtml(q.explanation)}</div>
      `;
    }

    wrongBookView.innerHTML = `
      <div class="wb-drill-header">
        <div>
          <strong>错题专练模式</strong> · 第 ${wbDrillIndex + 1} / ${wbDrillItems.length} 题
        </div>
        <button type="button" class="btn btn-sm" id="wb-drill-exit">返回错题列表</button>
      </div>
      <article class="exam-question-card ${isChecked ? (wbDrillChecked.isCorrect ? 'is-correct' : 'is-wrong') : ''}">
        <div class="exam-q-meta">
          <div class="exam-q-tags">
            <span class="badge badge-accent">${escapeHtml(q.typeLabel || '单选题')}</span>
            <span class="badge">${escapeHtml(q.chapterName)}</span>
            <span class="knowledge-tag">考点：${escapeHtml(q.knowledgeTag || q.chapterName)}</span>
          </div>
          <span class="badge badge-danger">历史错 ${q.wrongCount || 1} 次</span>
        </div>
        <p class="exam-q-stem">${escapeHtml(q.stem)}</p>
        ${inputHtml}
        ${resultHtml}
        <div class="wb-card-actions">
          ${!isChecked ? `<button type="button" class="btn btn-primary btn-sm" id="wb-drill-check">核对答案</button>` : ''}
          ${isChecked && wbDrillChecked.isCorrect ? `<button type="button" class="btn btn-primary btn-sm" id="wb-drill-mastered">已掌握，移出错题本</button>` : ''}
          ${isChecked ? `<button type="button" class="btn btn-sm" id="wb-drill-next">${wbDrillIndex + 1 < wbDrillItems.length ? '下一道错题 →' : '完成本轮专练'}</button>` : ''}
        </div>
      </article>
    `;

    wrongBookView.querySelector('#wb-drill-exit')?.addEventListener('click', () => {
      wbDrillMode = false;
      renderWrongBook();
    });

    wrongBookView.querySelectorAll('[data-wb-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        wbDrillPick = Number(btn.getAttribute('data-wb-opt'));
        wrongBookView.querySelectorAll('[data-wb-opt]').forEach((b) => {
          b.classList.toggle('is-selected', Number(b.getAttribute('data-wb-opt')) === wbDrillPick);
        });
      });
    });

    const fillEl = wrongBookView.querySelector('#wb-drill-fill-input');
    fillEl?.addEventListener('input', () => {
      wbDrillPick = fillEl.value;
    });
    fillEl?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !isChecked) {
        wrongBookView.querySelector('#wb-drill-check')?.click();
      }
    });

    wrongBookView.querySelector('#wb-drill-check')?.addEventListener('click', () => {
      const res = checkSingleAnswer(q, wbDrillPick);
      if (!res.answered) {
        showToast('请先选择或输入答案再核对', 'info');
        return;
      }
      wbDrillChecked = res;
      if (!res.isCorrect) {
        recordWrongItems([{ ...q, userDisplay: res.userDisplay }]);
        q.wrongCount = (q.wrongCount || 1) + 1;
        refreshWrongBookBadge();
      }
      renderWrongBookDrill();
    });

    wrongBookView.querySelector('#wb-drill-mastered')?.addEventListener('click', () => {
      removeWrongItem(q.id);
      wbDrillItems.splice(wbDrillIndex, 1);
      wbDrillPick = null;
      wbDrillChecked = null;
      refreshWrongBookBadge();
      showToast('已移出错题本！继续加油', 'success');
      if (wbDrillItems.length === 0 || wbDrillIndex >= wbDrillItems.length) {
        wbDrillMode = false;
        renderWrongBook();
      } else {
        renderWrongBookDrill();
      }
    });

    wrongBookView.querySelector('#wb-drill-next')?.addEventListener('click', () => {
      wbDrillIndex++;
      wbDrillPick = null;
      wbDrillChecked = null;
      if (wbDrillIndex >= wbDrillItems.length) {
        wbDrillMode = false;
        showToast('本轮错题专练已完成！', 'success');
        renderWrongBook();
      } else {
        renderWrongBookDrill();
      }
    });
  }

  // ==========================================================================
  // EXAM LIFECYCLE
  // ==========================================================================
  function submitExam() {
    if (!currentPaper || submitted) return;
    submitted = true;
    stopTimer();
    syncPauseUI();
    lastGrade = gradeExam(currentPaper, userAnswers);

    // Auto-capture wrong items into localStorage Wrong Book and record cumulative stats
    if (lastGrade.wrongItems.length > 0) {
      recordWrongItems(lastGrade.wrongItems);
    }
    recordExamStats(lastGrade);
    refreshWrongBookBadge();
    renderStudyStats();

    btnSubmit.disabled = true;
    btnExportMd.disabled = false;
    statusBadge.className = 'badge badge-success';
    statusBadge.textContent = '已交卷批改';

    reportPanel.style.display = 'block';
    scoreBadge.textContent = `总分 ${lastGrade.score} / 100`;
    scoreBadge.className =
      lastGrade.score >= 80
        ? 'badge badge-success'
        : lastGrade.score >= 60
        ? 'badge badge-warning'
        : 'badge badge-danger';

    const usedSec = currentPaper.durationMinutes * 60 - remainingSeconds;
    summaryMetrics.innerHTML = `
      <div class="kv-item"><div class="kv-label">模拟得分</div><div class="kv-value">${lastGrade.score} 分</div></div>
      <div class="kv-item"><div class="kv-label">答对 / 总题数</div><div class="kv-value">${lastGrade.correctCount} / ${lastGrade.totalQuestions}</div></div>
      <div class="kv-item"><div class="kv-label">已收录错题</div><div class="kv-value">${lastGrade.wrongCount} 题</div></div>
      <div class="kv-item"><div class="kv-label">实际用时</div><div class="kv-value">${formatTime(usedSec)}</div></div>
    `;

    renderChapterBarChart(chapterChartHost, lastGrade.chapterStats);
    renderNavStrip();
    renderQuestions();
    reportPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(
      lastGrade.wrongCount > 0
        ? `批改完成！得分 ${lastGrade.score} 分，${lastGrade.wrongCount} 道错题已自动收录至本地错题本`
        : `满分 100 分！全部答对，太棒了！`,
      'success'
    );
  }

  function createNewPaper() {
    const count = Number(sizeSelect.value) || 21;
    const chapterFilter = chapterFilterSelect?.value || 'all';
    const typeFilter = typeFilterSelect?.value || 'all';
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    currentPaper = generateExamPaper(count, seed, { chapterFilter, typeFilter });
    userAnswers = {};
    submitted = false;
    lastGrade = null;

    paperCodeBadge.textContent = `卷号：${currentPaper.paperCode}`;
    btnSubmit.disabled = currentPaper.totalQuestions === 0;
    btnExportMd.disabled = true;
    statusBadge.className = 'badge';
    statusBadge.textContent = '作答中';
    reportPanel.style.display = 'none';

    updateProgress();
    renderNavStrip();
    renderQuestions();
    renderPrintSheet();
    startTimer(currentPaper.durationMinutes);
  }

  function setViewMode(mode) {
    viewMode = mode;
    btnModeOnline.classList.toggle('is-active', mode === 'online');
    btnModeWrongBook.classList.toggle('is-active', mode === 'wrongbook');
    btnModePrint.classList.toggle('is-active', mode === 'print');

    onlineView.style.display = mode === 'online' ? 'block' : 'none';
    wrongBookView.style.display = mode === 'wrongbook' ? 'block' : 'none';
    printSheet.classList.toggle('is-preview', mode === 'print');
    printAnsWrap.style.display = mode === 'print' ? 'inline-flex' : 'none';
    btnDoPrint.style.display = mode === 'print' ? 'inline-flex' : 'none';

    syncPauseUI();
    if (mode === 'print') renderPrintSheet();
    if (mode === 'wrongbook') renderWrongBook();
  }

  btnGenerate.addEventListener('click', () => {
    createNewPaper();
    if (viewMode === 'wrongbook') setViewMode('online');
    const requested = Number(sizeSelect.value) || 21;
    const note =
      currentPaper.totalQuestions < requested
        ? `（当前筛选条件下共匹配 ${currentPaper.totalQuestions} 道不重复题目）`
        : '';
    showToast(`已生成全新 ${currentPaper.totalQuestions} 题模拟试卷${note}`, 'success');
  });

  sizeSelect.addEventListener('change', createNewPaper);
  chapterFilterSelect?.addEventListener('change', createNewPaper);
  typeFilterSelect?.addEventListener('change', createNewPaper);

  btnPause?.addEventListener('click', () => {
    if (submitted) return;
    timerPaused = !timerPaused;
    syncPauseUI();
    showToast(timerPaused ? '已暂停模考倒计时' : '已恢复模考倒计时', 'info');
  });

  btnSubmit.addEventListener('click', async () => {
    const answered = currentPaper.questions.filter(isQuestionAnswered).length;
    const unanswered = currentPaper.totalQuestions - answered;
    if (unanswered > 0) {
      const ok = await showConfirmModal({
        title: '确认提前交卷',
        message: `还有 ${unanswered} 道题尚未作答，确认现在交卷并自动批改吗？`,
        confirmText: '确认交卷',
        cancelText: '继续作答',
      });
      if (!ok) return;
    }
    submitExam();
  });

  btnExportMd.addEventListener('click', () => {
    if (!lastGrade) return;
    const md = buildWrongNotesMarkdown(lastGrade);
    downloadTextFile('wrong_notes_web.md', md);
    showToast('已导出本次错题 wrong_notes_web.md', 'success');
  });

  btnModeOnline.addEventListener('click', () => setViewMode('online'));
  btnModeWrongBook.addEventListener('click', () => setViewMode('wrongbook'));
  btnModePrint.addEventListener('click', () => setViewMode('print'));
  printWithAnsCheckbox.addEventListener('change', renderPrintSheet);
  btnDoPrint.addEventListener('click', () => {
    renderPrintSheet();
    window.print();
  });

  refreshWrongBookBadge();
  renderStudyStats();
  createNewPaper();

  return {
    onShow() {
      tabActive = true;
      refreshWrongBookBadge();
      renderStudyStats();
      syncPauseUI();
    },
    onHide() {
      tabActive = false;
      syncPauseUI();
    },
    onThemeChange() {},
  };
}
