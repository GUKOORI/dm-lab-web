/**
 * @fileoverview Expanded Parameterized Templates for Self-Study Discrete Math (02324)
 * Adds Algebra chapter (群/半群/独异点/幺元/零元/逆元/循环群), Inference Rules,
 * Quantifier Elimination, Relation Composition & Bell/Stirling Partitions,
 * Surjection Inclusion-Exclusion, Boolean Lattice Complements, Hamilton Graphs,
 * Huffman Optimal Binary Tree WPL, plus Interactive Judge (判断) and Fill-in-Blank (填空计算) types.
 * Zero DOM dependencies.
 */

import { analyzeFormula, checkEquivalence } from '../core/logic.js';
import { computeReflexiveClosureSteps, computeSymmetricClosureSteps } from '../core/relation.js';

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

function eulerPhi(n) {
  let count = 0;
  for (let k = 1; k <= n; k++) {
    if (gcd(k, n) === 1) count++;
  }
  return count;
}

function formatSet(arr) {
  return arr.length === 0 ? '∅' : `{${arr.join(', ')}}`;
}

/**
 * Normalize fill-in-the-blank answers for fair grading (case-insensitive, full-width tolerant).
 * @param {string|number} val
 * @returns {string}
 */
export function normalizeFillAnswer(val) {
  return String(val ?? '')
    .trim()
    .toLowerCase()
    .replace(/，/g, ',')
    .replace(/－|−/g, '-')
    .replace(/\s+/g, '');
}

/**
 * Build a 4-option multiple-choice question with考点标签.
 */
function buildMC(rng, { chapter, chapterName, templateId, knowledgeTag, stem, correct, distractors, explanation, meta }) {
  const uniqueDistractors = [];
  const seen = new Set([String(correct)]);
  for (const d of distractors) {
    const s = String(d);
    if (!seen.has(s)) {
      seen.add(s);
      uniqueDistractors.push(s);
    }
    if (uniqueDistractors.length === 3) break;
  }
  const options = rng.shuffle([String(correct), ...uniqueDistractors]);
  const answerIndex = options.indexOf(String(correct));
  return {
    questionType: 'choice',
    typeLabel: '单选题',
    chapter,
    chapterName,
    templateId,
    knowledgeTag,
    stem,
    options,
    answerIndex,
    correctText: String(correct),
    explanation,
    meta,
  };
}

/**
 * Build an interactive True/False (判断题) question.
 */
function buildJudge({ chapter, chapterName, templateId, knowledgeTag, stem, isTrue, explanation, meta }) {
  const options = ['正确 (✓)', '错误 (✕)'];
  const answerIndex = isTrue ? 0 : 1;
  return {
    questionType: 'judge',
    typeLabel: '判断题',
    chapter,
    chapterName,
    templateId,
    knowledgeTag,
    stem,
    options,
    answerIndex,
    correctText: options[answerIndex],
    explanation,
    meta,
  };
}

/**
 * Build an interactive Fill-in-Blank / Calculation (填空计算题) question.
 */
function buildFill({ chapter, chapterName, templateId, knowledgeTag, stem, answer, acceptedAnswers, placeholder, explanation, meta }) {
  const accepted = [answer, ...(acceptedAnswers || [])].map(normalizeFillAnswer);
  return {
    questionType: 'fill',
    typeLabel: '填空计算题',
    chapter,
    chapterName,
    templateId,
    knowledgeTag,
    stem,
    options: [],
    answerIndex: -1,
    correctText: String(answer),
    acceptedAnswers: [...new Set(accepted)],
    placeholder: placeholder || '请输入数值或简明答案',
    explanation,
    meta,
  };
}

/**
 * Exact Huffman Optimal Binary Tree WPL computation using greedy min-pair merging.
 * @param {number[]} weights
 * @returns {{wpl: number, merges: {a:number,b:number,sum:number}[]}}
 */
export function computeHuffmanWPL(weights) {
  const pool = weights.slice();
  const merges = [];
  let wpl = 0;
  while (pool.length > 1) {
    pool.sort((x, y) => x - y);
    const a = pool.shift();
    const b = pool.shift();
    const sum = a + b;
    wpl += sum;
    merges.push({ a, b, sum });
    pool.push(sum);
  }
  return { wpl, merges };
}

// ============================================================================
// CHAPTER 1 EXTRAS: 命题逻辑 (Inference Rules, Judge, Fill)
// ============================================================================

function genLogicInferenceRule(rng) {
  const cases = [
    {
      premises: ['P → Q', 'Q → R', '¬R'],
      premisesAscii: '(P -> Q) /\\ (Q -> R) /\\ !R',
      validConclusion: '¬P',
      validAscii: '!P',
      wrong: ['P', 'Q', 'P ∨ R'],
      ruleTag: '假言三段论 (HS) + 拒取式 (MT)',
      steps:
        '步骤 1：由前提 P → Q 与 Q → R，应用假言三段论 (HS) 得 P → R；\n' +
        '步骤 2：由 P → R 与前提 ¬R，应用拒取式 (MT) 得结论 ¬P。',
    },
    {
      premises: ['P ∨ Q', 'P → R', '¬R'],
      premisesAscii: '(P \\/ Q) /\\ (P -> R) /\\ !R',
      validConclusion: 'Q',
      validAscii: 'Q',
      wrong: ['¬Q', 'P', 'R'],
      ruleTag: '拒取式 (MT) + 析取三段论 (DS)',
      steps:
        '步骤 1：由 P → R 与 ¬R，应用拒取式 (MT) 得 ¬P；\n' +
        '步骤 2：由 P ∨ Q 与 ¬P，应用析取三段论 (DS) 得结论 Q。',
    },
    {
      premises: ['¬P → Q', 'Q → ¬R', 'R'],
      premisesAscii: '(!P -> Q) /\\ (Q -> !R) /\\ R',
      validConclusion: 'P',
      validAscii: 'P',
      wrong: ['¬P', 'Q', '¬Q ∧ ¬P'],
      ruleTag: '拒取式 (MT) + 双重否定',
      steps:
        '步骤 1：由 Q → ¬R 与 R，应用拒取式 (MT) 得 ¬Q；\n' +
        '步骤 2：由 ¬P → Q 与 ¬Q，再应用拒取式得 ¬¬P，由双重否定律得 P。',
    },
    {
      premises: ['P → (Q ∧ R)', 'P', 'R → S'],
      premisesAscii: '(P -> (Q /\\ R)) /\\ P /\\ (R -> S)',
      validConclusion: 'S',
      validAscii: 'S',
      wrong: ['¬S', '¬Q', '¬R'],
      ruleTag: '假言推理 (MP) + 化简律',
      steps:
        '步骤 1：由 P → (Q ∧ R) 与 P，应用假言推理 (MP) 得 Q ∧ R；\n' +
        '步骤 2：由化简律得 R，再与 R → S 应用假言推理 (MP) 得结论 S。',
    },
    {
      premises: ['P ∨ Q', '¬P ∨ R'],
      premisesAscii: '(P \\/ Q) /\\ (!P \\/ R)',
      validConclusion: 'Q ∨ R',
      validAscii: 'Q \\/ R',
      wrong: ['Q ∧ R', 'P ∧ R', '¬Q ∧ ¬R'],
      ruleTag: '归结推理规则 (Resolution)',
      steps:
        '步骤 1：前提 P ∨ Q 等价于 ¬P → Q，前提 ¬P ∨ R 等价于 P → R；\n' +
        '步骤 2：对互补文字 P 与 ¬P 应用归结律，直接推出有效结论 Q ∨ R。',
    },
  ];
  const c = rng.pick(cases);
  return buildMC(rng, {
    chapter: 'logic',
    chapterName: '命题逻辑',
    templateId: 'logic_inference_rule',
    knowledgeTag: `推理规则 · ${c.ruleTag}`,
    stem: `在命题逻辑自然推理系统中，已知前提集合 Γ = { ${c.premises.join(' , ')} }，则可有效推出的结论是（ ）。`,
    correct: c.validConclusion,
    distractors: c.wrong,
    explanation: `${c.steps}\n验证：前提合取式蕴含结论为重言式。`,
    meta: { premisesAscii: c.premisesAscii, validAscii: c.validAscii },
  });
}

function genLogicFillTrueRows(rng) {
  const pool = [
    '(P -> Q) /\\ (Q -> R)',
    '(P \\/ Q) -> R',
    'P -> (Q \\/ R)',
    '(P /\\ Q) \\/ (!P /\\ R)',
    '(P <-> Q) -> R',
    '!(P /\\ Q) /\\ R',
  ];
  const raw = rng.pick(pool);
  const res = analyzeFormula(raw);
  const askTrue = rng.int(0, 1) === 1;
  const count = askTrue ? res.pdnf.indices.length : res.pcnf.indices.length;

  return buildFill({
    chapter: 'logic',
    chapterName: '命题逻辑',
    templateId: 'logic_fill_truth_rows',
    knowledgeTag: '真值表与主范式 · 极小项/极大项个数',
    stem: `设三变元命题公式 A = ${res.formatted}（变元 P, Q, R），其主${askTrue ? '析取范式 (PDNF) 中包含的极小项' : '合取范式 (PCNF) 中包含的极大项'}个数为 ______ 个。（请填写整数）`,
    answer: String(count),
    placeholder: '输入 0~8 之间的整数',
    explanation:
      `步骤 1：三变元公式共有 2³ = 8 组真值赋值；\n` +
      `步骤 2：逐行求值，成真赋值索引为 [${res.pdnf.indices.join(', ')}]（共 ${res.pdnf.indices.length} 个极小项），成假赋值索引为 [${res.pcnf.indices.join(', ')}]（共 ${res.pcnf.indices.length} 个极大项）；\n` +
      `结论：答案为 ${count}。`,
    meta: { raw, askTrue, expected: count },
  });
}

function genLogicJudgeTautology(rng) {
  const statements = [
    {
      formula: '(P -> Q) <-> (!Q -> !P)',
      text: '命题公式 (P → Q) ↔ (¬Q → ¬P)（逆否等值式）是一个重言式。',
      isTrue: true,
      exp: '蕴含式与其逆否命题逻辑等价：P → Q ⇔ ¬P ∨ Q ⇔ Q ∨ ¬P ⇔ ¬Q → ¬P，故双向等价式恒为真（重言式）。',
    },
    {
      formula: '(P -> Q) <-> (Q -> P)',
      text: '原命题 (P → Q) 与其逆命题 (Q → P) 逻辑等价。',
      isTrue: false,
      exp: '反例：取 P = 0, Q = 1，则 P → Q = 1 而 Q → P = 0，二者不等价。与 P → Q 等价的是逆否命题 ¬Q → ¬P。',
    },
    {
      formula: '!(P -> Q) <-> (P /\\ !Q)',
      text: '蕴含式的否定满足 ¬(P → Q) ⇔ P ∧ ¬Q。',
      isTrue: true,
      exp: '步骤 1：P → Q ⇔ ¬P ∨ Q；\n步骤 2：由德摩根律 ¬(¬P ∨ Q) ⇔ P ∧ ¬Q，命题正确。',
    },
    {
      formula: '(P -> (Q -> R)) <-> ((P -> Q) -> R)',
      text: '蕴含联结词 "→" 满足结合律，即 P → (Q → R) ⇔ (P → Q) → R。',
      isTrue: false,
      exp: '蕴含不满足结合律！反例：取 P=0, Q=0, R=0，则 P→(Q→R) = 0→1 = 1，而 (P→Q)→R = 1→0 = 0。正确输出律为 P→(Q→R) ⇔ (P∧Q)→R。',
    },
  ];
  const s = rng.pick(statements);
  return buildJudge({
    chapter: 'logic',
    chapterName: '命题逻辑',
    templateId: 'logic_judge_tautology',
    knowledgeTag: '等值演算 · 常见命题定律辨析',
    stem: `判断正误：${s.text}`,
    isTrue: s.isTrue,
    explanation: s.exp,
    meta: { formula: s.formula, expected: s.isTrue },
  });
}

// ============================================================================
// CHAPTER 2 EXTRAS: 谓词逻辑 (Quantifier Elimination & Distribution Judge)
// ============================================================================

function genPredicateElimination(rng) {
  const cases = [
    {
      formula: '∀x P(x) → ∃x Q(x)',
      correct: '(P(a) ∧ P(b)) → (Q(a) ∨ Q(b))',
      wrong: [
        '(P(a) ∨ P(b)) → (Q(a) ∧ Q(b))',
        '(P(a) → Q(a)) ∧ (P(b) → Q(b))',
        '(P(a) → Q(a)) ∨ (P(b) → Q(b))',
      ],
      exp: '在有限个体域 D = {a, b} 中：\n步骤 1：全称量词消去为合取 ∀x P(x) ⇔ P(a) ∧ P(b)；\n步骤 2：存在量词消去为析取 ∃x Q(x) ⇔ Q(a) ∨ Q(b)；\n结论：原式等价于 (P(a) ∧ P(b)) → (Q(a) ∨ Q(b))。',
    },
    {
      formula: '∀x (P(x) → Q(x))',
      correct: '(P(a) → Q(a)) ∧ (P(b) → Q(b))',
      wrong: [
        '(P(a) ∧ P(b)) → (Q(a) ∧ Q(b))',
        '(P(a) → Q(a)) ∨ (P(b) → Q(b))',
        '(P(a) ∨ P(b)) → (Q(a) ∨ Q(b))',
      ],
      exp: '全称量词辖域覆盖整个蕴含式，按有限域 D = {a, b} 消去全称量词得合取式 (P(a) → Q(a)) ∧ (P(b) → Q(b))。',
    },
    {
      formula: '∃x (P(x) ∧ Q(x))',
      correct: '(P(a) ∧ Q(a)) ∨ (P(b) ∧ Q(b))',
      wrong: [
        '(P(a) ∨ P(b)) ∧ (Q(a) ∨ Q(b))',
        '(P(a) ∧ Q(a)) ∧ (P(b) ∧ Q(b))',
        '(P(a) ∨ Q(a)) ∧ (P(b) ∨ Q(b))',
      ],
      exp: '注意 ∃ 对 ∧ 不能直接分配！在 D = {a, b} 上消去存在量词得 (P(a) ∧ Q(a)) ∨ (P(b) ∧ Q(b))。',
    },
  ];
  const c = rng.pick(cases);
  return buildMC(rng, {
    chapter: 'predicate',
    chapterName: '谓词逻辑',
    templateId: 'pred_domain_eliminate',
    knowledgeTag: '量词消去 · 有限个体域展开',
    stem: `设有限个体域 D = {a, b}，消去谓词公式 ${c.formula} 中的全部量词后，等价的命题公式为（ ）。`,
    correct: c.correct,
    distractors: c.wrong,
    explanation: c.exp,
    meta: { formula: c.formula, expected: c.correct },
  });
}

function genPredicateJudgeDistribution(rng) {
  const pool = [
    {
      text: '量词分配律 ∀x (P(x) ∧ Q(x)) ⇔ ∀x P(x) ∧ ∀x Q(x) 恒成立。',
      isTrue: true,
      exp: '正确！全称量词 ∀ 对合取 ∧ 可分配，存在量词 ∃ 对析取 ∨ 可分配。',
    },
    {
      text: '量词分配律 ∀x (P(x) ∨ Q(x)) ⇔ ∀x P(x) ∨ ∀x Q(x) 恒成立。',
      isTrue: false,
      exp: '错误！全称量词 ∀ 对析取 ∨ 不可分配（仅单向蕴含 ∀x P(x) ∨ ∀x Q(x) ⇒ ∀x (P(x) ∨ Q(x))）。反例：整数域上 P(x)=偶数, Q(x)=奇数，左边为真而右边为假。',
    },
    {
      text: '量词分配律 ∃x (P(x) ∧ Q(x)) ⇔ ∃x P(x) ∧ ∃x Q(x) 恒成立。',
      isTrue: false,
      exp: '错误！存在量词 ∃ 对合取 ∧ 不可分配。反例：整数域上存在偶数且存在奇数（右边真），但不存在既是偶数又是奇数的整数（左边假）。',
    },
    {
      text: '若个体变元 x 不在公式 B 中自由出现，则 ∀x (A(x) ∨ B) ⇔ (∀x A(x)) ∨ B 成立。',
      isTrue: true,
      exp: '正确！这是量词辖域收缩与扩张等值式，当 B 不含自由变元 x 时，∀x 与 ∃x 均可将 B 移出辖域。',
    },
  ];
  const item = rng.pick(pool);
  return buildJudge({
    chapter: 'predicate',
    chapterName: '谓词逻辑',
    templateId: 'pred_judge_equiv',
    knowledgeTag: '谓词等值 · 量词分配与辖域扩张',
    stem: `判断正误：${item.text}`,
    isTrue: item.isTrue,
    explanation: item.exp,
    meta: { text: item.text, expected: item.isTrue },
  });
}

// ============================================================================
// CHAPTER 3 EXTRAS: 集合与二元关系 (Composition, Bell Partition, Closure Fill, Judge)
// ============================================================================

function genRelationComposition(rng) {
  const A = [1, 2, 3];
  const rPairs = [];
  const sPairs = [];
  for (const x of A) {
    for (const y of A) {
      if (rng.next() < 0.38) rPairs.push([x, y]);
      if (rng.next() < 0.38) sPairs.push([x, y]);
    }
  }
  if (rPairs.length < 2) rPairs.push([1, 2], [2, 3]);
  if (sPairs.length < 2) sPairs.push([2, 1], [3, 2]);

  // R ∘ S = { <x, z> | ∃y (<x,y> ∈ R ∧ <y,z> ∈ S) }
  const compSet = new Set();
  for (const [x, y1] of rPairs) {
    for (const [y2, z] of sPairs) {
      if (y1 === y2) compSet.add(`${x},${z}`);
    }
  }
  const compPairs = [...compSet]
    .map((s) => s.split(',').map(Number))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  // Also compute reverse S ∘ R as a realistic distractor
  const revSet = new Set();
  for (const [x, y1] of sPairs) {
    for (const [y2, z] of rPairs) {
      if (y1 === y2) revSet.add(`${x},${z}`);
    }
  }
  const revPairs = [...revSet]
    .map((s) => s.split(',').map(Number))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  const fmtPairs = (ps) => (ps.length === 0 ? '∅' : `{${ps.map(([a, b]) => `<${a},${b}>`).join(', ')}}`);
  const correct = fmtPairs(compPairs);

  // Build plausible distractors
  const extra1 = compPairs.length > 0 ? compPairs.slice(0, compPairs.length - 1) : [[1, 1]];
  const missingPair = A.flatMap((x) => A.map((z) => [x, z])).find(([x, z]) => !compSet.has(`${x},${z}`)) || [1, 3];
  const extra2 = [...compPairs, missingPair].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const extra3 = [[1, 1], [2, 2], [3, 3]];
  const extra4 = rPairs.slice(0, 2);

  return buildMC(rng, {
    chapter: 'set_relation',
    chapterName: '集合与二元关系',
    templateId: 'rel_composition',
    knowledgeTag: '二元关系 · 关系复合运算 R∘S',
    stem: `设 A = {1, 2, 3} 上的关系 R = ${fmtPairs(rPairs)}，S = ${fmtPairs(sPairs)}。按复合定义 R∘S = {<x,z> | ∃y(<x,y>∈R ∧ <y,z>∈S)}，则 R∘S 等于（ ）。`,
    correct,
    distractors: [fmtPairs(revPairs), fmtPairs(extra1), fmtPairs(extra2), fmtPairs(extra3), fmtPairs(extra4)],
    explanation:
      `步骤 1：逐一配对 R 中的 <x, y> 与 S 中的 <y, z>（要求前者的第二分量等于后者的第一分量）；\n` +
      `步骤 2：合并去重后得到 R∘S = ${correct}（共 ${compPairs.length} 个有序对）。`,
    meta: { rPairs, sPairs, expectedPairs: compPairs },
  });
}

function genRelationPartitionBell(rng) {
  const cases = [
    {
      n: 3,
      ask: 'bell',
      stem: '含有 3 个元素的集合 A = {a, b, c} 上，不同等价关系（即集合划分）的总数为 ______ 个。（填写整数）',
      answer: 5,
      exp: '集合上等价关系总数等于该集合的划分数（Bell 数 B_n）。对 n=3：1 块有 1 种，2 块有 C(3,2)=3 种，3 块有 1 种，合计 B_3 = 1 + 3 + 1 = 5 种。',
    },
    {
      n: 4,
      ask: 'bell',
      stem: '含有 4 个元素的集合 A = {1, 2, 3, 4} 上，不同等价关系（即集合划分）的总数为 ______ 个。（填写整数）',
      answer: 15,
      exp: '按等价类块数 k=1,2,3,4 统计第二类 Stirling 数 S(4,k)：\nS(4,1)=1，S(4,2)=7（1+3 型 4 种 + 2+2 型 3 种），S(4,3)=6，S(4,4)=1；\n合计 Bell 数 B_4 = 1 + 7 + 6 + 1 = 15。',
    },
    {
      n: 4,
      k: 2,
      ask: 'stirling',
      stem: '将 4 元集合 A = {1, 2, 3, 4} 划分为恰好 2 个非空等价类，不同的划分方案（即第二类 Stirling 数 S(4,2)）共有 ______ 种。（填写整数）',
      answer: 7,
      exp: '分两种形态：\n• 1+3 型：选 1 个元素单独成类，共 C(4,1) = 4 种；\n• 2+2 型：平均分成 2 组，共 C(4,2)/2 = 3 种；\n合计 S(4,2) = 4 + 3 = 7 种。',
    },
  ];
  const c = rng.pick(cases);
  return buildFill({
    chapter: 'set_relation',
    chapterName: '集合与二元关系',
    templateId: 'rel_partition_bell',
    knowledgeTag: '等价关系与划分 · Bell数与Stirling数',
    stem: c.stem,
    answer: String(c.answer),
    placeholder: '输入整数',
    explanation: c.exp,
    meta: { n: c.n, k: c.k || null, ask: c.ask, expected: c.answer },
  });
}

function genRelationClosureFill(rng) {
  const n = 3;
  const labels = ['a', 'b', 'c'];
  const matrix = Array.from({ length: n }, () => new Array(n).fill(0));
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (rng.next() < 0.35) {
        matrix[i][j] = 1;
        pairs.push(`<${labels[i]},${labels[j]}>`);
      }
    }
  }
  if (pairs.length === 0) {
    matrix[0][1] = 1;
    pairs.push('<a,b>');
  }

  const askSymRefl = rng.int(0, 1) === 1;
  const rMat = computeReflexiveClosureSteps(matrix, labels).finalMatrix;
  const targetMat = askSymRefl
    ? computeSymmetricClosureSteps(rMat, labels).finalMatrix
    : computeSymmetricClosureSteps(matrix, labels).finalMatrix;
  const count = targetMat.flat().reduce((s, v) => s + v, 0);

  return buildFill({
    chapter: 'set_relation',
    chapterName: '集合与二元关系',
    templateId: 'rel_closure_fill',
    knowledgeTag: '关系闭包 · 自反与对称闭包计数',
    stem: `设集合 A = {a, b, c} 上的关系 R = {${pairs.join(', ')}}，则${askSymRefl ? '自反对称闭包 s(r(R))' : '对称闭包 s(R)'} 中包含的有序对总数为 ______ 个。（填写整数）`,
    answer: String(count),
    placeholder: '输入 0~9 之间的整数',
    explanation:
      `步骤 1：原关系 |R| = ${pairs.length}；\n` +
      `步骤 2：${askSymRefl ? '先补全 3 个自环得 r(R)，再补全所有缺失逆向边得 s(r(R))' : '对每条非自环边 <x,y>∈R 补全逆向边 <y,x> 得 s(R)'}；\n` +
      `结论：最终共有 ${count} 个有序对。`,
    meta: { matrix, askSymRefl, expected: count },
  });
}

function genRelationJudgeProperty(rng) {
  const pool = [
    {
      text: '非空集合 A 上的空关系 ∅ 同时满足反自反性、对称性、反对称性和传递性。',
      isTrue: true,
      exp: '正确！空关系没有任何有序对，故主对角线全为 0（反自反），且对称、反对称、传递的前件均为假（空真），因此全部满足！仅不满足自反性（因 A 非空）。',
    },
    {
      text: '集合 A 上的恒等关系 I_A = {<x,x> | x∈A} 既是等价关系，又是偏序关系。',
      isTrue: true,
      exp: '正确！恒等关系同时满足自反、对称、反对称、传递四种性质，故既满足等价关系（自反+对称+传递）又满足偏序关系（自反+反对称+传递）。',
    },
    {
      text: '若关系 R1 和 R2 都是传递关系，则它们的并集 R1 ∪ R2 一定也是传递关系。',
      isTrue: false,
      exp: '错误！传递关系对交集封闭，但对并集不封闭。反例：R1={<1,2>}, R2={<2,3>} 均传递，但 R1∪R2={<1,2>,<2,3>} 缺少 <1,3> 不传递。',
    },
    {
      text: '一个关系不可能同时既是对称关系又是反对称关系。',
      isTrue: false,
      exp: '错误！恒等关系 I_A 与空关系 ∅ 均同时满足对称性和反对称性（任何仅含自环的关系都同时对称且反对称）。',
    },
  ];
  const item = rng.pick(pool);
  return buildJudge({
    chapter: 'set_relation',
    chapterName: '集合与二元关系',
    templateId: 'rel_judge_property',
    knowledgeTag: '二元关系 · 特殊关系性质辨析',
    stem: `判断正误：${item.text}`,
    isTrue: item.isTrue,
    explanation: item.exp,
    meta: { text: item.text, expected: item.isTrue },
  });
}

// ============================================================================
// CHAPTER 4 EXTRAS: 函数性质 (Surjection Count, Real Functions, Judge)
// ============================================================================

function genFunctionSurjectionFill(rng) {
  const m = rng.int(3, 5);
  const n = rng.pick([2, 3]);
  // Inclusion-exclusion for surjections from m to n
  const count =
    n === 2
      ? Math.pow(2, m) - 2
      : Math.pow(3, m) - 3 * Math.pow(2, m) + 3;

  const formulaExplain =
    n === 2
      ? `总函数数 2^${m} = ${Math.pow(2, m)}，减去只映到单个元素的 2 个常函数，得满射数 = ${Math.pow(2, m)} - 2 = ${count}。`
      : `由容斥原理：3^${m} - C(3,1)·2^${m} + C(3,2)·1^${m} = ${Math.pow(3, m)} - ${3 * Math.pow(2, m)} + 3 = ${count}。`;

  return buildFill({
    chapter: 'function',
    chapterName: '函数性质',
    templateId: 'func_surjection_count',
    knowledgeTag: '函数计数 · 容斥原理求满射数',
    stem: `设有限集合 |A| = ${m}，|B| = ${n}，则从 A 到 B 的满射函数共有 ______ 个。（填写整数）`,
    answer: String(count),
    placeholder: '输入整数',
    explanation: `步骤 1：满射要求 B 中每个元素至少有一个原像；\n步骤 2：${formulaExplain}`,
    meta: { m, n, expected: count },
  });
}

function genFunctionRealClassify(rng) {
  const pool = [
    {
      desc: 'f: Z → Z，f(x) = 2x + 1',
      correct: '单射但非满射',
      exp: '单射：2x₁+1 = 2x₂+1 ⇒ x₁=x₂；非满射：函数值恒为奇数，整数域中的偶数（如 2）无原像。',
    },
    {
      desc: 'f: R → R，f(x) = x³ - 1',
      correct: '双射（既单射又满射）',
      exp: '在实数集 R 上 f(x)=x³-1 严格单调递增且值域为 (-∞, +∞) = R，存在唯一反函数 f⁻¹(y)=∛(y+1)，故为双射。',
    },
    {
      desc: 'f: R → [0, +∞)，f(x) = x²',
      correct: '满射但非单射',
      exp: '满射：对任意 y ≥ 0 均可取 x = √y 使 f(x)=y；非单射：f(1) = f(-1) = 1。',
    },
    {
      desc: 'f: R → R，f(x) = |x|',
      correct: '既非单射也非满射',
      exp: '非单射：f(2)=f(-2)=2；非满射：负数（如 -1）在 R 中无原像。',
    },
    {
      desc: 'f: R → R，f(x) = eˣ',
      correct: '单射但非满射',
      exp: '单射：指数函数严格递增；非满射：值域仅为 (0, +∞)，0 及负数无原像。',
    },
  ];
  const item = rng.pick(pool);
  return buildMC(rng, {
    chapter: 'function',
    chapterName: '函数性质',
    templateId: 'func_real_classify',
    knowledgeTag: '函数性质 · 无限域单满双射判定',
    stem: `考察函数 ${item.desc}，该函数的映射性质为（ ）。`,
    correct: item.correct,
    distractors: ['双射（既单射又满射）', '单射但非满射', '满射但非单射', '既非单射也非满射'],
    explanation: item.exp,
    meta: { desc: item.desc, expected: item.correct },
  });
}

function genFunctionJudgeComposition(rng) {
  const pool = [
    {
      text: '若复合函数 g ∘ f 是单射，则内层函数 f 必定是单射。',
      isTrue: true,
      exp: '正确！设 f(x₁)=f(x₂)，则 g(f(x₁))=g(f(x₂))，因 g∘f 单射故 x₁=x₂，所以 f 必为单射（但外层 g 未必单射）。',
    },
    {
      text: '若复合函数 g ∘ f 是满射，则外层函数 g 必定是满射。',
      isTrue: true,
      exp: '正确！对任意 z∈C，存在 x∈A 使 g(f(x))=z，令 y=f(x)∈B 即有 g(y)=z，故 g 必为满射（但内层 f 未必满射）。',
    },
    {
      text: '若复合函数 g ∘ f 是双射，则 f 和 g 都必定是双射。',
      isTrue: false,
      exp: '错误！只能推出 f 是单射、g 是满射，但 f 未必满射且 g 未必单射（如 A={1}, B={a,b}, C={x}，f(1)=a, g(a)=g(b)=x）。',
    },
  ];
  const item = rng.pick(pool);
  return buildJudge({
    chapter: 'function',
    chapterName: '函数性质',
    templateId: 'func_judge_composition',
    knowledgeTag: '函数复合 · 单满双射传导定理',
    stem: `判断正误：${item.text}`,
    isTrue: item.isTrue,
    explanation: item.exp,
    meta: { text: item.text, expected: item.isTrue },
  });
}

// ============================================================================
// CHAPTER 5 EXTRAS: 偏序集与哈斯图 (Boolean Lattice Complement & Judge)
// ============================================================================

function genPosetComplementFill(rng) {
  // Square-free integers form Boolean lattices (D_n, |) where complement of a is n / a
  const specs = [
    { n: 30, elems: [2, 3, 5, 6, 10, 15] },
    { n: 42, elems: [2, 3, 7, 6, 14, 21] },
    { n: 70, elems: [2, 5, 7, 10, 14, 35] },
    { n: 105, elems: [3, 5, 7, 15, 21, 35] },
  ];
  const sp = rng.pick(specs);
  const a = rng.pick(sp.elems);
  const comp = sp.n / a;

  return buildFill({
    chapter: 'poset',
    chapterName: '偏序集与哈斯图',
    templateId: 'poset_complement_fill',
    knowledgeTag: '有补格与布尔格 · 补元计算',
    stem: `整除格 (D_${sp.n}, |) 是一个有补分配格（布尔格），其中最小元 0 = 1，最大元 1 = ${sp.n}。则元素 a = ${a} 在该格中的唯一补元 a' = ______。（填写整数）`,
    answer: String(comp),
    placeholder: '输入正整数',
    explanation:
      `步骤 1：补元 b 需同时满足 a ∧ b = gcd(a, b) = 1 且 a ∨ b = lcm(a, b) = ${sp.n}；\n` +
      `步骤 2：因 ${sp.n} 无平方因子，b = ${sp.n} / ${a} = ${comp}，验证 gcd(${a}, ${comp}) = 1 且 lcm(${a}, ${comp}) = ${sp.n}。`,
    meta: { n: sp.n, a, expected: comp },
  });
}

function genPosetJudgeLattice(rng) {
  const pool = [
    {
      text: '任意一个有限格必定是有界格（即同时存在最大元 1 和最小元 0）。',
      isTrue: true,
      exp: '正确！对有限格中全部元素反复求并（LUB）即得最大元，反复求交（GLB）即得最小元；但无限格（如整数链 (Z, ≤)）未必有界。',
    },
    {
      text: '钻石格 M₃ 和五角格 N₅ 都不是分配格。',
      isTrue: true,
      exp: '正确！Birkhoff 判定定理指出：一个格是分配格，当且仅当它不包含与 M₃ 或 N₅ 同构的子格。',
    },
    {
      text: '在一个偏序集中，极大元如果唯一，则它必定是最大元。',
      isTrue: false,
      exp: '错误！该结论仅对【有限偏序集】成立；在无限偏序集中可能存在唯一极大元但不是最大元（例如 Z⁻ ∪ {a} 中 a 与负整数不可比）。在自考判断题中需警惕“有限”前提！',
    },
    {
      text: '任意全序集（链）都是分配格。',
      isTrue: true,
      exp: '正确！链中任意两元素可比，a∧b = min(a,b), a∨b = max(a,b)，容易验证 min/max 互相满足分配律。',
    },
  ];
  const item = rng.pick(pool);
  return buildJudge({
    chapter: 'poset',
    chapterName: '偏序集与哈斯图',
    templateId: 'poset_judge_lattice',
    knowledgeTag: '格与布尔代数 · 分配格与有界格定理',
    stem: `判断正误：${item.text}`,
    isTrue: item.isTrue,
    explanation: item.exp,
    meta: { text: item.text, expected: item.isTrue },
  });
}

// ============================================================================
// CHAPTER 6 EXTRAS: 图论 (Huffman WPL, Hamilton Graph, Graph Theorem Judge)
// ============================================================================

function genGraphHuffmanWPL(rng) {
  const count = rng.int(4, 6);
  const weights = [];
  for (let i = 0; i < count; i++) {
    weights.push(rng.int(2, 15));
  }
  weights.sort((a, b) => a - b);
  const { wpl, merges } = computeHuffmanWPL(weights);
  const stepsStr = merges.map((m, i) => `第 ${i + 1} 步合并 (${m.a}, ${m.b}) → ${m.sum}`).join('；\n');

  return buildFill({
    chapter: 'graph',
    chapterName: '图论基础',
    templateId: 'graph_huffman_wpl',
    knowledgeTag: '最优二叉树 · 哈夫曼编码 WPL 计算',
    stem: `已知一组叶节点权值为 {${weights.join(', ')}}，构造对应的最优二叉树（哈夫曼树），其最小带权路径长度 WPL = ______。（填写整数）`,
    answer: String(wpl),
    placeholder: '输入 WPL 整数值',
    explanation:
      `哈夫曼贪心合并过程（WPL 等于所有非叶分支节点权值之和）：\n${stepsStr}。\n` +
      `累加所有合并新节点权值：${merges.map((m) => m.sum).join(' + ')} = ${wpl}。`,
    meta: { weights, expectedWpl: wpl },
  });
}

function genGraphHamiltonCond(rng) {
  const cases = [
    {
      stem: '关于无向完全二分图 K_{m,n}（m, n ≥ 1）存在哈密顿回路的充要条件是（ ）。',
      correct: 'm = n 且 m ≥ 2',
      wrong: ['m 与 n 均为偶数', 'm + n 为偶数', 'm ≥ 2 且 n ≥ 2'],
      exp: '二分图每走一步都在 U 与 V 间交替，回路必须等次数访问 U 与 V，故 |U|=|V| 即 m=n；且简单回路至少含 3 个顶点，故 m=n≥2。',
    },
    {
      stem: '由 Dirac 定理，若 n (n ≥ 3) 阶无向简单图 G 中每个顶点的度数均满足（ ），则 G 必为哈密顿图。',
      correct: 'deg(v) ≥ n / 2',
      wrong: ['deg(v) ≥ n - 1', 'deg(v) 为偶数', 'deg(v) ≥ 2'],
      exp: 'Dirac 充分条件：n ≥ 3 阶简单图中若 ∀v∈V, deg(v) ≥ n/2，则必存在哈密顿回路（Ore 定理为任意不相邻两点度数和 ≥ n）。',
    },
    {
      stem: '关于经典的 10 阶 3-正则彼得森图 (Petersen Graph)，下列说法正确的是（ ）。',
      correct: '存在哈密顿通路，但不存在哈密顿回路（半哈密顿图）',
      wrong: [
        '既是欧拉图又是哈密顿图',
        '是平面图且存在哈密顿回路',
        '既无哈密顿通路也无哈密顿回路',
      ],
      exp: '彼得森图是自考 02324 经典反例：每个顶点度数均为 3（非欧拉图）、含 K_{3,3} 细分（非平面图）、存在哈密顿通路但不存在哈密顿回路。',
    },
  ];
  const c = rng.pick(cases);
  return buildMC(rng, {
    chapter: 'graph',
    chapterName: '图论基础',
    templateId: 'graph_hamilton_cond',
    knowledgeTag: '哈密顿图 · Dirac定理与经典图例',
    stem: c.stem,
    correct: c.correct,
    distractors: c.wrong,
    explanation: c.exp,
    meta: { stem: c.stem, expected: c.correct },
  });
}

function genGraphJudgeTheorem(rng) {
  const pool = [
    {
      text: '任何一个欧拉图必定是哈密顿图。',
      isTrue: false,
      exp: '错误！欧拉图（遍历每条边）与哈密顿图（遍历每个顶点）没有必然包含关系。例如两个三角形共用一个顶点的“沙漏图”是欧拉图，但因存在割点故不是哈密顿图。',
    },
    {
      text: '若简单连通平面图 G 有 v ≥ 3 个顶点、e 条边，则必满足不等式 e ≤ 3v - 6。',
      isTrue: true,
      exp: '正确！由每个面边界至少 3 条边得 3r ≤ 2e，代入欧拉公式 r = 2 - v + e 即得 e ≤ 3v - 6（这是证明 K₅ 非平面的核心工具）。',
    },
    {
      text: '在任意无向树 T 的两个不相邻顶点之间添加一条新边，所得到的图中恰包含唯一一个基本回路。',
      isTrue: true,
      exp: '正确！树中任意两顶点间存在唯一一条简单路径，添加该边恰好闭合形成唯一回路。',
    },
    {
      text: '完全图 K₅ 和完全二分图 K_{3,3} 都是非平面图。',
      isTrue: true,
      exp: '正确！根据库拉托夫斯基 (Kuratowski) 定理，图是平面图当且仅当不含与 K₅ 或 K_{3,3} 同胚的子图。',
    },
  ];
  const item = rng.pick(pool);
  return buildJudge({
    chapter: 'graph',
    chapterName: '图论基础',
    templateId: 'graph_judge_theorem',
    knowledgeTag: '图论定理 · 欧拉/哈密顿/平面图辨析',
    stem: `判断正误：${item.text}`,
    isTrue: item.isTrue,
    explanation: item.exp,
    meta: { text: item.text, expected: item.isTrue },
  });
}

// ============================================================================
// CHAPTER 7 (NEW): 代数系统 (Semigroup, Monoid, Group, Identity/Zero/Inverse, Cyclic)
// ============================================================================

function genAlgebraIdentityInverseFill(rng) {
  // Operation on R: a * b = a + b + k (k != 0) => identity e = -k, inverse of x is -2k - x
  const k = rng.pick([-5, -4, -3, -2, 2, 3, 4, 5]);
  const x = rng.int(-3, 6);
  const askIdentity = rng.int(0, 1) === 1;
  const identity = -k;
  const inverse = -2 * k - x;
  const opStr = k > 0 ? `a + b + ${k}` : `a + b - ${-k}`;

  if (askIdentity) {
    return buildFill({
      chapter: 'algebra',
      chapterName: '代数系统',
      templateId: 'alg_identity_fill',
      knowledgeTag: '代数系统 · 幺元（单位元）计算',
      stem: `在实数集 R 上定义二元运算 a * b = ${opStr}，则代数系统 (R, *) 的幺元（单位元）e = ______。（填写整数）`,
      answer: String(identity),
      placeholder: '输入整数（可含负号）',
      explanation:
        `步骤 1：设幺元为 e，按定义需满足 ∀a∈R, a * e = a；\n` +
        `步骤 2：代入运算式得 a + e + (${k}) = a，消去 a 得 e = ${identity}；\n` +
        `步骤 3：因运算可交换，e * a = a 同样成立，故幺元 e = ${identity}。`,
      meta: { k, expectedIdentity: identity },
    });
  }

  return buildFill({
    chapter: 'algebra',
    chapterName: '代数系统',
    templateId: 'alg_inverse_fill',
    knowledgeTag: '代数系统 · 逆元计算',
    stem: `在群 (R, *) 中定义二元运算 a * b = ${opStr}（幺元 e = ${identity}），则元素 x = ${x} 的逆元 x⁻¹ = ______。（填写整数）`,
    answer: String(inverse),
    placeholder: '输入整数（可含负号）',
    explanation:
      `步骤 1：由 a * e = a 得幺元 e = ${identity}；\n` +
      `步骤 2：设 ${x} 的逆元为 y，由 ${x} * y = e 得 ${x} + y + (${k}) = ${identity}；\n` +
      `步骤 3：解得 y = ${identity} - (${k}) - (${x}) = ${inverse}。`,
    meta: { k, x, expectedInverse: inverse },
  });
}

function genAlgebraStructureClassify(rng) {
  const pool = [
    {
      sys: '(Z⁺, +)（正整数集与普通加法）',
      correct: '是半群，但不是独异点（无幺元）',
      exp: '加法封闭且满足结合律（半群），但正整数集 Z⁺={1,2,3,...} 不含 0，无幺元，故不是独异点。',
    },
    {
      sys: '(N, +)（自然数集 {0,1,2,...} 与普通加法）',
      correct: '是独异点（含幺半群），但不是群',
      exp: '封闭、结合、且含幺元 0（独异点）；但除 0 外其余正整数在 N 中无加法逆元，故不是群。',
    },
    {
      sys: '(Z, +)（整数集与普通加法）',
      correct: '是阿贝尔群（交换群）',
      exp: '封闭、满足结合律、幺元为 0、任意 x 有逆元 -x，且满足交换律，故为阿贝尔群。',
    },
    {
      sys: '(P(A), ⊕)（非空集合 A 的幂集与对称差运算）',
      correct: '是阿贝尔群（交换群）',
      exp: '对称差满足封闭、结合与交换律，幺元为空集 ∅，且每个子集 B 的逆元就是 B 自身（B ⊕ B = ∅），故为阿贝尔群！',
    },
    {
      sys: '(P(A), ∪)（非空集合 A 的幂集与并运算）',
      correct: '是独异点（含幺半群），但不是群',
      exp: '并运算封闭且结合，幺元为 ∅（且 A 为零元），但非空子集没有逆元，故为独异点而非群。',
    },
    {
      sys: '(Z, -)（整数集与普通减法）',
      correct: '仅为广群（不满足结合律，非半群）',
      exp: '减法封闭，但不满足结合律，如 (5-3)-2 = 0 ≠ 5-(3-2) = 4，故甚至不是半群。',
    },
  ];
  const item = rng.pick(pool);
  return buildMC(rng, {
    chapter: 'algebra',
    chapterName: '代数系统',
    templateId: 'alg_structure_classify',
    knowledgeTag: '代数结构 · 半群/独异点/群判定',
    stem: `下列关于代数系统 ${item.sys} 的最高代数结构层级判定，正确的是（ ）。`,
    correct: item.correct,
    distractors: [
      '仅为广群（不满足结合律，非半群）',
      '是半群，但不是独异点（无幺元）',
      '是独异点（含幺半群），但不是群',
      '是阿贝尔群（交换群）',
    ],
    explanation: item.exp,
    meta: { sys: item.sys, expected: item.correct },
  });
}

function genAlgebraZnOrderFill(rng) {
  const n = rng.pick([6, 8, 9, 10, 12, 15]);
  const askGenerators = rng.int(0, 1) === 1;

  if (askGenerators) {
    const genCount = eulerPhi(n);
    const gens = [];
    for (let k = 1; k < n; k++) if (gcd(k, n) === 1) gens.push(k);
    return buildFill({
      chapter: 'algebra',
      chapterName: '代数系统',
      templateId: 'alg_zn_generators_fill',
      knowledgeTag: '循环群 · 生成元个数 φ(n)',
      stem: `在模 ${n} 加法循环群 (Z_${n}, +_${n}) 中，生成元共有 ______ 个。（填写整数）`,
      answer: String(genCount),
      placeholder: '输入正整数',
      explanation:
        `步骤 1：循环群 (Z_n, +_n) 中元素 k 是生成元 ⇔ gcd(k, n) = 1；\n` +
        `步骤 2：与 ${n} 互素的生成元为 {${gens.join(', ')}}，共 φ(${n}) = ${genCount} 个。`,
      meta: { n, expected: genCount },
    });
  }

  const a = rng.int(1, n - 1);
  const order = n / gcd(a, n);
  return buildFill({
    chapter: 'algebra',
    chapterName: '代数系统',
    templateId: 'alg_zn_element_order',
    knowledgeTag: '循环群 · 元素的阶计算',
    stem: `在模 ${n} 加法群 (Z_${n}, +_${n}) 中，元素 ${a} 的阶（满足 k·${a} ≡ 0 (mod ${n}) 的最小正整数 k）为 ______。（填写整数）`,
    answer: String(order),
    placeholder: '输入正整数',
    explanation:
      `步骤 1：在循环群 (Z_n, +_n) 中，元素 a 的阶公式为 |a| = n / gcd(a, n)；\n` +
      `步骤 2：gcd(${a}, ${n}) = ${gcd(a, n)}，故 |${a}| = ${n} / ${gcd(a, n)} = ${order}。`,
    meta: { n, a, expectedOrder: order },
  });
}

function genAlgebraModInverseMC(rng) {
  const p = rng.pick([5, 7, 11]);
  const a = rng.int(2, p - 1);
  let inv = 1;
  for (let x = 1; x < p; x++) {
    if ((a * x) % p === 1) {
      inv = x;
      break;
    }
  }
  const distractors = [];
  for (let x = 1; x < p; x++) {
    if (x !== inv) distractors.push(String(x));
  }
  return buildMC(rng, {
    chapter: 'algebra',
    chapterName: '代数系统',
    templateId: 'alg_mod_mult_inverse',
    knowledgeTag: '有限群 · 模乘群逆元求解',
    stem: `在模 ${p} 乘法群 (Z_${p}*, ×_${p})（元素 {1, 2, ..., ${p - 1}}，幺元为 1）中，元素 ${a} 的逆元为（ ）。`,
    correct: String(inv),
    distractors: rng.shuffle(distractors),
    explanation:
      `步骤 1：逆元 x 需满足 ${a} × x ≡ 1 (mod ${p})；\n` +
      `步骤 2：检验得 ${a} × ${inv} = ${a * inv} = ${Math.floor((a * inv) / p)}×${p} + 1 ≡ 1 (mod ${p})，故 ${a}⁻¹ = ${inv}。`,
    meta: { p, a, expectedInv: inv },
  });
}

function genAlgebraJudgeLagrange(rng) {
  const pool = [
    {
      text: '由拉格朗日 (Lagrange) 定理，有限群 G 的任意子群 H 的阶 |H| 必能整除群 G 的阶 |G|。',
      isTrue: true,
      exp: '正确！拉格朗日定理是群论核心定理：|H| 整除 |G|，推论包括：任意元素的阶整除 |G|，以及素数阶群必为循环群且无非平凡真子群。',
    },
    {
      text: '若代数系统 (S, *) 存在左幺元 e_l 和右幺元 e_r，则必有 e_l = e_r，且幺元唯一。',
      isTrue: true,
      exp: '正确！证明：e_l = e_l * e_r = e_r（左幺元与右幺元相乘即得二者相等），由此立即推出幺元若存在则必唯一。',
    },
    {
      text: '在阶数 |G| ≥ 2 的群 (G, *) 中，可以同时存在幺元和零元。',
      isTrue: false,
      exp: '错误！若群中存在零元 θ 且 |G| ≥ 2，则 θ ≠ e，对任意 x 有 θ * x = θ ≠ e，说明零元 θ 不存在逆元，与群定义矛盾！故阶数 ≥ 2 的群必无零元。',
    },
    {
      text: '任意素数阶群必定是循环群（从而必是阿贝尔群）。',
      isTrue: true,
      exp: '正确！由拉格朗日定理，素数 p 阶群中任取非幺元 a，其生成的循环子群 <a> 的阶整除 p 且 > 1，故 |<a>| = p，即 G = <a> 为循环群。',
    },
  ];
  const item = rng.pick(pool);
  return buildJudge({
    chapter: 'algebra',
    chapterName: '代数系统',
    templateId: 'alg_judge_lagrange',
    knowledgeTag: '群论定理 · 拉格朗日定理与幺/零元性质',
    stem: `判断正误：${item.text}`,
    isTrue: item.isTrue,
    explanation: item.exp,
    meta: { text: item.text, expected: item.isTrue },
  });
}

export const EXTRA_GENERATORS_BY_CHAPTER = {
  logic: [genLogicInferenceRule, genLogicFillTrueRows, genLogicJudgeTautology],
  predicate: [genPredicateElimination, genPredicateJudgeDistribution],
  set_relation: [genRelationComposition, genRelationPartitionBell, genRelationClosureFill, genRelationJudgeProperty],
  function: [genFunctionSurjectionFill, genFunctionRealClassify, genFunctionJudgeComposition],
  poset: [genPosetComplementFill, genPosetJudgeLattice],
  graph: [genGraphHuffmanWPL, genGraphHamiltonCond, genGraphJudgeTheorem],
  algebra: [
    genAlgebraIdentityInverseFill,
    genAlgebraStructureClassify,
    genAlgebraZnOrderFill,
    genAlgebraModInverseMC,
    genAlgebraJudgeLagrange,
  ],
};
