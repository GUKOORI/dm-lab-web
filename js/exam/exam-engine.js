/**
 * @fileoverview Mock Exam Grading, Chapter Analytics, and Wrong-Notes Markdown Exporter
 * Zero DOM dependencies.
 */

import { CHAPTERS, generateExamPaper } from './templates.js';

export { CHAPTERS, generateExamPaper };

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Grade a submitted paper against user answers (Map or plain object mapping question.number -> optionIndex).
 * @param {object} paper
 * @param {Record<number, number>} userAnswers
 */
export function gradeExam(paper, userAnswers) {
  let correctCount = 0;
  const chapterStatsMap = new Map(
    CHAPTERS.map((c) => [c.id, { id: c.id, name: c.name, total: 0, correct: 0, accuracy: 0 }])
  );

  const items = paper.questions.map((q) => {
    const picked = userAnswers[q.number];
    const answered = picked !== undefined && picked !== null;
    const isCorrect = answered && Number(picked) === q.answerIndex;
    if (isCorrect) correctCount++;

    const st = chapterStatsMap.get(q.chapter);
    if (st) {
      st.total++;
      if (isCorrect) st.correct++;
    }

    return {
      ...q,
      userPick: answered ? Number(picked) : null,
      isCorrect,
    };
  });

  const chapterStats = [...chapterStatsMap.values()].map((st) => ({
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
 * Generate a clean, structured Markdown wrong-notes file (`wrong_notes_web.md`).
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

  for (const item of gradeResult.wrongItems) {
    const userLabel =
      item.userPick !== null
        ? `${LETTERS[item.userPick]}. ${item.options[item.userPick]}`
        : '未作答';
    const rightLabel = `${LETTERS[item.answerIndex]}. ${item.options[item.answerIndex]}`;

    lines.push(`### 第 ${item.number} 题 [${item.chapterName}]`);
    lines.push('');
    lines.push(`**题干**：${item.stem.replace(/\n/g, '  \n')}`);
    lines.push('');
    item.options.forEach((opt, idx) => {
      lines.push(`- ${LETTERS[idx]}. ${opt}`);
    });
    lines.push('');
    lines.push(`- **你的作答**：${userLabel}`);
    lines.push(`- **正确答案**：**${rightLabel}**`);
    lines.push('');
    lines.push(`> **严谨解析**：${item.explanation.replace(/\n/g, '\n> ')}`);
    lines.push('');
    lines.push('---');
    lines.push('');
  }

  return lines.join('\n');
}
