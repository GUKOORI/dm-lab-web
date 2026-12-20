/**
 * @fileoverview Local Wrong-Question Book Manager (localStorage backed)
 * Auto-records wrong questions from mock exams or practice sessions, deduplicates
 * by stem fingerprint, tracks wrong counts, supports manual removal once mastered,
 * and exports the entire local wrong book to Markdown.
 * Accepts optional storage injection for Node.js unit testing.
 */

import { formatQuestionMarkdown } from './exam-engine.js';

export const WRONG_BOOK_STORAGE_KEY = 'dmlab_02324_wrong_book_v1';

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/**
 * Deterministic lightweight hash of a question stem for deduplication.
 * @param {string} str
 * @returns {string}
 */
export function hashStem(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `wb_${(h >>> 0).toString(36)}`;
}

/**
 * Load all saved wrong-book items sorted by most recently missed first.
 * @param {Storage} [customStorage]
 * @returns {object[]}
 */
export function loadWrongBook(customStorage) {
  const store = getStorage(customStorage);
  if (!store) return [];
  try {
    const raw = store.getItem(WRONG_BOOK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.sort((a, b) => (b.lastWrongAt || 0) - (a.lastWrongAt || 0));
  } catch {
    return [];
  }
}

function saveWrongBook(items, customStorage) {
  const store = getStorage(customStorage);
  if (!store) return false;
  try {
    // Cap at 300 entries to stay well within localStorage quota
    const trimmed = items.slice(0, 300);
    store.setItem(WRONG_BOOK_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

/**
 * Add or update wrong items in the local wrong book.
 * @param {object[]} wrongItems
 * @param {Storage} [customStorage]
 * @returns {{ total: number, added: number, updated: number, items: object[] }}
 */
export function recordWrongItems(wrongItems, customStorage) {
  const current = loadWrongBook(customStorage);
  const byId = new Map(current.map((item) => [item.id, item]));
  let added = 0;
  let updated = 0;
  const now = Date.now();

  for (const q of wrongItems || []) {
    const id = q.id || hashStem(q.stem);
    const existing = byId.get(id);
    if (existing) {
      existing.wrongCount = (existing.wrongCount || 1) + 1;
      existing.lastWrongAt = now;
      existing.userLastAnswer = q.userDisplay || q.userLastAnswer || '未作答';
      updated++;
    } else {
      byId.set(id, {
        id,
        questionType: q.questionType || 'choice',
        typeLabel: q.typeLabel || '单选题',
        chapter: q.chapter,
        chapterName: q.chapterName,
        templateId: q.templateId || '',
        knowledgeTag: q.knowledgeTag || q.chapterName,
        stem: q.stem,
        options: Array.isArray(q.options) ? q.options.slice() : [],
        answerIndex: typeof q.answerIndex === 'number' ? q.answerIndex : -1,
        acceptedAnswers: Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers.slice() : [],
        correctText: q.correctText,
        placeholder: q.placeholder || '',
        explanation: q.explanation,
        wrongCount: 1,
        lastWrongAt: now,
        userLastAnswer: q.userDisplay || q.userLastAnswer || '未作答',
      });
      added++;
    }
  }

  const next = [...byId.values()].sort((a, b) => (b.lastWrongAt || 0) - (a.lastWrongAt || 0));
  saveWrongBook(next, customStorage);
  return { total: next.length, added, updated, items: next };
}

/**
 * Manually remove a mastered question from the wrong book by id.
 * @param {string} id
 * @param {Storage} [customStorage]
 * @returns {object[]} updated wrong book list
 */
export function removeWrongItem(id, customStorage) {
  const next = loadWrongBook(customStorage).filter((item) => item.id !== id);
  saveWrongBook(next, customStorage);
  return next;
}

/**
 * Clear the entire wrong book.
 * @param {Storage} [customStorage]
 */
export function clearWrongBook(customStorage) {
  saveWrongBook([], customStorage);
  return [];
}

/**
 * Export the local wrong book to a clean Markdown study guide (`wrong_book_02324.md`).
 * @param {object[]} items
 * @returns {string}
 */
export function exportWrongBookMarkdown(items) {
  const lines = [];
  lines.push(`# 自考 02324《离散数学》个人错题本`);
  lines.push('');
  lines.push(`- **收录错题总数**：${items.length} 题`);
  lines.push(`- **导出时间**：${new Date().toLocaleString('zh-CN')}`);
  lines.push('');

  if (items.length === 0) {
    lines.push('当前错题本为空，太棒了！');
    return lines.join('\n');
  }

  items.forEach((item, idx) => {
    lines.push(...formatQuestionMarkdown(item, idx + 1));
  });

  return lines.join('\n');
}

export const EXAM_STATS_STORAGE_KEY = 'dmlab_02324_exam_stats_v1';

/**
 * Load cumulative local self-study exam statistics.
 * @param {Storage} [customStorage]
 * @returns {{ examsTaken: number, totalAnswered: number, totalCorrect: number, bestScore: number, accuracy: number }}
 */
export function loadExamStats(customStorage) {
  const store = getStorage(customStorage);
  const empty = { examsTaken: 0, totalAnswered: 0, totalCorrect: 0, bestScore: 0, accuracy: 0 };
  if (!store) return empty;
  try {
    const raw = store.getItem(EXAM_STATS_STORAGE_KEY);
    if (!raw) return empty;
    const d = JSON.parse(raw);
    const totalAnswered = Number(d.totalAnswered) || 0;
    const totalCorrect = Number(d.totalCorrect) || 0;
    return {
      examsTaken: Number(d.examsTaken) || 0,
      totalAnswered,
      totalCorrect,
      bestScore: Number(d.bestScore) || 0,
      accuracy: totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0,
    };
  } catch {
    return empty;
  }
}

/**
 * Record a completed mock exam into local study statistics.
 * @param {{ totalQuestions: number, correctCount: number, score: number }} gradeResult
 * @param {Storage} [customStorage]
 */
export function recordExamStats(gradeResult, customStorage) {
  const cur = loadExamStats(customStorage);
  const next = {
    examsTaken: cur.examsTaken + 1,
    totalAnswered: cur.totalAnswered + (Number(gradeResult.totalQuestions) || 0),
    totalCorrect: cur.totalCorrect + (Number(gradeResult.correctCount) || 0),
    bestScore: Math.max(cur.bestScore, Number(gradeResult.score) || 0),
  };
  next.accuracy = next.totalAnswered > 0 ? Math.round((next.totalCorrect / next.totalAnswered) * 100) : 0;
  const store = getStorage(customStorage);
  if (store) {
    try {
      store.setItem(EXAM_STATS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

/**
 * Reset local study statistics.
 * @param {Storage} [customStorage]
 */
export function resetExamStats(customStorage) {
  const store = getStorage(customStorage);
  if (store) {
    try {
      store.removeItem(EXAM_STATS_STORAGE_KEY);
    } catch {
      // Ignore
    }
  }
  return loadExamStats(customStorage);
}
