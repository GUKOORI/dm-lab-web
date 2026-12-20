/**
 * @fileoverview Module 5 UI Controller: Self-Study Discrete Math (02324) Mock Exam Engine
 * Supports online timed exam, auto-grading, chapter accuracy bar chart, wrong-notes
 * Markdown download (wrong_notes_web.md), and A4 print preview/printing.
 */

import { buildWrongNotesMarkdown, generateExamPaper, gradeExam } from '../exam/exam-engine.js';
import { downloadTextFile, escapeHtml, renderChapterBarChart, showToast } from './common.js';

const LETTERS = ['A', 'B', 'C', 'D'];

export function initExamModule() {
  const sizeSelect = document.getElementById('exam-preset-size');
  const btnGenerate = document.getElementById('exam-btn-generate');
  const btnModeOnline = document.getElementById('exam-mode-online');
  const btnModePrint = document.getElementById('exam-mode-print');
  const printAnsWrap = document.getElementById('exam-print-ans-wrap');
  const printWithAnsCheckbox = document.getElementById('exam-print-with-answers');
  const btnDoPrint = document.getElementById('exam-btn-do-print');

  const onlineView = document.getElementById('exam-online-view');
  const printSheet = document.getElementById('exam-print-sheet');

  const paperCodeBadge = document.getElementById('exam-paper-code');
  const progressBadge = document.getElementById('exam-progress-badge');
  const timerDisplay = document.getElementById('exam-timer-display');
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
  let viewMode = 'online'; // 'online' | 'print'

  let remainingSeconds = 0;
  let timerHandle = null;

  function formatTime(sec) {
    const s = Math.max(0, sec);
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function startTimer(minutes) {
    stopTimer();
    remainingSeconds = minutes * 60;
    timerDisplay.textContent = formatTime(remainingSeconds);
    timerDisplay.classList.remove('is-urgent');

    timerHandle = setInterval(() => {
      if (submitted) {
        stopTimer();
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

  function updateProgress() {
    if (!currentPaper) return;
    const answeredCount = Object.keys(userAnswers).length;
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
        } else if (userAnswers[q.number] !== undefined) {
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

  function renderQuestions() {
    if (!currentPaper) return;
    questionsHost.innerHTML = currentPaper.questions
      .map((q) => {
        const picked = userAnswers[q.number];
        const gradedItem = submitted && lastGrade ? lastGrade.items[q.number - 1] : null;
        const cardCls = ['exam-question-card'];
        if (gradedItem) cardCls.push(gradedItem.isCorrect ? 'is-correct' : 'is-wrong');

        const optsHtml = q.options
          .map((opt, idx) => {
            const optCls = ['exam-option'];
            if (submitted) {
              optCls.push('is-locked');
              if (idx === q.answerIndex) optCls.push('is-right');
              else if (picked === idx) optCls.push('is-wrong-pick');
            } else if (picked === idx) {
              optCls.push('is-selected');
            }
            return `
              <button type="button" class="${optCls.join(' ')}" data-q="${q.number}" data-opt="${idx}" ${submitted ? 'disabled' : ''}>
                <span class="exam-opt-key">${LETTERS[idx]}.</span>
                <span>${escapeHtml(opt)}</span>
              </button>
            `;
          })
          .join('');

        const statusPill = gradedItem
          ? gradedItem.isCorrect
            ? '<span class="badge badge-success">回答正确 ✓</span>'
            : `<span class="badge badge-danger">回答错误 · 正确答案 ${LETTERS[q.answerIndex]}</span>`
          : `<span class="badge">${escapeHtml(q.chapterName)}</span>`;

        const expHtml = submitted
          ? `<div class="exam-explanation"><strong>严谨解析：</strong>\n${escapeHtml(q.explanation)}</div>`
          : '';

        return `
          <article class="${cardCls.join(' ')}" id="exam-q-card-${q.number}">
            <div class="exam-q-meta">
              <span class="badge badge-accent">第 ${q.number} 题 · ${escapeHtml(q.chapterName)}</span>
              ${statusPill}
            </div>
            <p class="exam-q-stem">${escapeHtml(q.stem)}</p>
            <div class="exam-options">${optsHtml}</div>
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
          // Update active option styling locally without full scroll jump
          const card = document.getElementById(`exam-q-card-${qNum}`);
          if (card) {
            card.querySelectorAll('.exam-option').forEach((b) => {
              b.classList.toggle('is-selected', Number(b.getAttribute('data-opt')) === optIdx);
            });
          }
        });
      });
    }
  }

  function renderPrintSheet() {
    if (!currentPaper) return;
    const includeAnswers = printWithAnsCheckbox.checked;

    const qListHtml = currentPaper.questions
      .map((q) => {
        const opts = q.options
          .map((opt, idx) => `<div><strong>${LETTERS[idx]}.</strong> ${escapeHtml(opt)}</div>`)
          .join('');
        return `
          <div class="print-question">
            <p class="print-q-stem"><strong>${q.number}.</strong> [${escapeHtml(q.chapterName)}] ${escapeHtml(q.stem)}</p>
            <div class="print-q-options">${opts}</div>
          </div>
        `;
      })
      .join('');

    let ansHtml = '';
    if (includeAnswers) {
      const items = currentPaper.questions
        .map(
          (q) => `
          <div class="print-answer-item">
            <strong>第 ${q.number} 题（${LETTERS[q.answerIndex]}）</strong>：${escapeHtml(q.explanation)}
          </div>
        `
        )
        .join('');
      ansHtml = `
        <section class="print-answer-section">
          <h3 class="print-answer-title">参考答案与严谨解析（卷号：${escapeHtml(currentPaper.paperCode)}）</h3>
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

  function submitExam() {
    if (!currentPaper || submitted) return;
    submitted = true;
    stopTimer();
    lastGrade = gradeExam(currentPaper, userAnswers);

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
      <div class="kv-item"><div class="kv-label">错题（含未答）</div><div class="kv-value">${lastGrade.wrongCount} 题</div></div>
      <div class="kv-item"><div class="kv-label">实际用时</div><div class="kv-value">${formatTime(usedSec)}</div></div>
    `;

    renderChapterBarChart(chapterChartHost, lastGrade.chapterStats);
    renderNavStrip();
    renderQuestions();
    reportPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast(`批改完成！本次得分 ${lastGrade.score} 分，可一键导出错题 Markdown`, 'success');
  }

  function createNewPaper() {
    const count = Number(sizeSelect.value) || 18;
    // Combine timestamp & random entropy so every click yields a fresh paper
    const seed = (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
    currentPaper = generateExamPaper(count, seed);
    userAnswers = {};
    submitted = false;
    lastGrade = null;

    paperCodeBadge.textContent = `卷号：${currentPaper.paperCode}`;
    btnSubmit.disabled = false;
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
    btnModePrint.classList.toggle('is-active', mode === 'print');
    onlineView.style.display = mode === 'online' ? 'block' : 'none';
    printSheet.classList.toggle('is-preview', mode === 'print');
    printAnsWrap.style.display = mode === 'print' ? 'inline-flex' : 'none';
    btnDoPrint.style.display = mode === 'print' ? 'inline-flex' : 'none';
    if (mode === 'print') renderPrintSheet();
  }

  btnGenerate.addEventListener('click', () => {
    createNewPaper();
    showToast(`已生成全新 ${currentPaper.totalQuestions} 题模拟试卷（卷号 ${currentPaper.paperCode}）`, 'success');
  });

  sizeSelect.addEventListener('change', createNewPaper);

  btnSubmit.addEventListener('click', () => {
    const unanswered = currentPaper.totalQuestions - Object.keys(userAnswers).length;
    if (unanswered > 0) {
      const ok = window.confirm(`还有 ${unanswered} 道题尚未作答，确认现在交卷并自动批改吗？`);
      if (!ok) return;
    }
    submitExam();
  });

  btnExportMd.addEventListener('click', () => {
    if (!lastGrade) return;
    const md = buildWrongNotesMarkdown(lastGrade);
    downloadTextFile('wrong_notes_web.md', md);
    showToast('已导出错题本 wrong_notes_web.md', 'success');
  });

  btnModeOnline.addEventListener('click', () => setViewMode('online'));
  btnModePrint.addEventListener('click', () => setViewMode('print'));
  printWithAnsCheckbox.addEventListener('change', renderPrintSheet);
  btnDoPrint.addEventListener('click', () => {
    renderPrintSheet();
    window.print();
  });

  createNewPaper();

  return {
    onShow() {},
    onThemeChange() {},
  };
}
