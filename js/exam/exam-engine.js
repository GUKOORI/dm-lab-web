/**
 * @fileoverview Mock Exam Grading (Choice / Judge / Fill-in-Blank),
 * Chapter Analytics, and Wrong-Notes Markdown Exporter.
 * Zero DOM dependencies.
 */

import { CHAPTERS, generateExamPaper } from './templates.js';
import { normalizeFillAnswer } from './extra-templates.js';

export { CHAPTERS, generateExamPaper, normalizeFillAnswer };

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Evaluate a single question against a raw user answer (option index for choice/judge, string for fill).
 * @param {object} q
 * @param {number|string|null|undefined} rawAnswer
 * @returns {{ answered: boolean, isCorrect: boolean, userDisplay: string, rightDisplay: string }}
 */
export function checkSingleAnswer(q, rawAnswer) {
  const qType = q.questionType || 'choice';

  if (qType === 'fill') {
    const str = rawAnswer !== undefined && rawAnswer !== null ? String(rawAnswer).trim() : '';
    const answered = str.length > 0;
    const norm = normalizeFillAnswer(str);
    const accepted = q.acceptedAnswers || [normalizeFillAnswer(q.correctText)];
    const isCorrect = answered && accepted.includes(norm);
    return {
      answered,
      isCorrect,
      userDisplay: answered ? str : '未作答',
      rightDisplay: String(q.correctText),
    };
  }

  // choice or judge
  const answered = rawAnswer !== undefined && rawAnswer !== null && rawAnswer !== '';
  const idx = answered ? Number(rawAnswer) : null;
  const isCorrect = answered && idx === q.answerIndex;

  let userDisplay = '未作答';
  if (answered && q.options && q.options[idx] !== undefined) {
    userDisplay = qType === 'judge' ? q.options[idx] : `${LETTERS[idx]}. ${q.options[idx]}`;
  }
  const rightDisplay =
    qType === 'judge'
      ? q.options[q.answerIndex]
      : `${LETTERS[q.answerIndex]}. ${q.options[q.answerIndex]}`;

  return { answered, isCorrect, userDisplay, rightDisplay };
}

/**
 * Grade a submitted paper against user answers (mapping question.number -> optionIndex | text).
 * @param {object} paper
 * @param {Record<number, number|string>} userAnswers
 */
export function gradeExam(paper, userAnswers) {
  let correctCount = 0;
  const chapterStatsMap = new Map(
    CHAPTERS.map((c) => [c.id, { id: c.id, name: c.name, total: 0, correct: 0, accuracy: 0 }])
  );

  const items = paper.questions.map((q) => {
    const raw = userAnswers[q.number];
    const check = checkSingleAnswer(q, raw);
    if (check.isCorrect) correctCount++;

    const st = chapterStatsMap.get(q.chapter);
    if (st) {
      st.total++;
      if (check.isCorrect) st.correct++;
    }

    return {
      ...q,
      userPick: q.questionType === 'fill' ? (check.answered ? String(raw).trim() : '') : check.answered ? Number(raw) : null,
      userDisplay: check.userDisplay,
      rightDisplay: check.rightDisplay,
      isCorrect: check.isCorrect,
    };
  });

  // Only include chapters present in this paper for focused single-chapter practice, or all 7 for full mock
  const chapterStats = [...chapterStatsMap.values()]
    .filter((st) => st.total > 0 || paper.chapterFilter === 'all' || !paper.chapterFilter)
    .map((st) => ({
      ...st,
      accuracy: st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0,
    }));

  const score = paper.totalQuestions > 0 ? Math.round((correctCount / paper.totalQuestions) * 100) : 0;
  const wrongItems = items.filter((it) => !it.isCorrect);

  return {
    paperCode: paper.paperCode,
    totalQuestions: paper.totalQuestions,
    correctCount,
    wrongCount: wrongItems.length,
    score,
    chapterStats,
    items,
    wrongItems,
  };
}

/**
 * Format a single question item into Markdown lines (shared by exam report & wrong-book export).
 * @param {object} item
 * @param {number} indexNum
 * @returns {string[]}
 */
export function formatQuestionMarkdown(item, indexNum) {
  const lines = [];
  const typeTag = item.typeLabel || '单选题';
  const kTag = item.knowledgeTag ? ` · 考点：${item.knowledgeTag}` : '';
  lines.push(`### 第 ${indexNum} 题 [${item.chapterName} · ${typeTag}${kTag}]`);
  lines.push('');
  lines.push(`**题干**：${item.stem.replace(/\n/g, '  \n')}`);
  lines.push('');

  if (item.questionType === 'choice' && Array.isArray(item.options)) {
    item.options.forEach((opt, idx) => {
      lines.push(`- ${LETTERS[idx]}. ${opt}`);
    });
    lines.push('');
  } else if (item.questionType === 'judge' && Array.isArray(item.options)) {
    lines.push(`- 选项：${item.options.join(' / ')}`);
    lines.push('');
  }

  const userLabel = item.userDisplay || item.userLastAnswer || '未作答';
  const rightLabel =
    item.rightDisplay ||
    (item.questionType === 'choice' && item.options?.[item.answerIndex]
      ? `${LETTERS[item.answerIndex]}. ${item.options[item.answerIndex]}`
      : item.correctText);

  lines.push(`- **你的作答**：${userLabel}`);
  lines.push(`- **正确答案**：**${rightLabel}**`);
  if (item.wrongCount && item.wrongCount > 1) {
    lines.push(`- **累计答错次数**：${item.wrongCount} 次`);
  }
  lines.push('');
  lines.push(`> **分步解析**：${item.explanation.replace(/\n/g, '\n> ')}`);
  lines.push('');
  lines.push('---');
  lines.push('');
  return lines;
}

/**
 * Generate a clean, structured Markdown wrong-notes file (`wrong_notes_web.md`) from a graded exam.
 * @param {object} gradeResult - output of gradeExam
 * @returns {string}
 */
export function buildWrongNotesMarkdown(gradeResult) {
  const lines = [];
  lines.push(`# 离散数学 (02324) 模拟考错题本`);
  lines.push('');
  lines.push(`- **试卷编号**：\`${gradeResult.paperCode}\``);
  lines.push(`- **综合得分**：**${gradeResult.score} 分**（答对 ${gradeResult.correctCount} / ${gradeResult.totalQuestions} 题）`);
  lines.push(`- **导出时间**：${new Date().toLocaleString('zh-CN')}`);
  lines.push('');
  lines.push(`## 各章节正确率诊断`);
  lines.push('');
  lines.push(`| 章节模块 | 正确 / 总数 | 正确率 |`);
  lines.push(`| --- | :---: | :---: |`);
  for (const st of gradeResult.chapterStats) {
    lines.push(`| ${st.name} | ${st.correct} / ${st.total} | ${st.accuracy}% |`);
  }
  lines.push('');

  if (gradeResult.wrongItems.length === 0) {
    lines.push(`## 错题清单`);
    lines.push('');
    lines.push(`本次模拟考试全部答对（100 分），暂无错题！继续保持。`);
    return lines.join('\n');
  }

  lines.push(`## 错题精析（共 ${gradeResult.wrongItems.length} 题）`);
  lines.push('');

  gradeResult.wrongItems.forEach((item) => {
    lines.push(...formatQuestionMarkdown(item, item.number));
  });

  return lines.join('\n');
}
