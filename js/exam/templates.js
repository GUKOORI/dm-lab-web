/**
 * @fileoverview Parameterized Question Generator for Self-Study Discrete Mathematics (02324)
 * Covers all 6 exam chapters with algorithmic solving, guaranteed distinct 4 options,
 * and structured metadata for independent automated mathematical verification.
 * Zero DOM dependencies.
 */

import { analyzeFormula, checkEquivalence, evaluateAST, parseFormula } from '../core/logic.js';
import { analyzeRelationProperties, computeWarshallSteps } from '../core/relation.js';
import { analyzeSubset, buildHasseDiagram, checkLattice } from '../core/poset.js';
import { computeHandshaking, runKruskal } from '../core/graph.js';
import { EXTRA_GENERATORS_BY_CHAPTER } from './extra-templates.js';

export const CHAPTERS = [
  { id: 'logic', name: '命题逻辑' },
  { id: 'predicate', name: '谓词逻辑' },
  { id: 'set_relation', name: '集合与二元关系' },
  { id: 'function', name: '函数性质' },
  { id: 'poset', name: '偏序集与哈斯图' },
  { id: 'graph', name: '图论基础' },
  { id: 'algebra', name: '代数系统' },
];

/**
 * Seeded Mulberry32 PRNG for reproducible tests and varied random papers.
 * @param {number} seed
 */
export function createRng(seed) {
  let a = seed >>> 0;
  return {
    next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    pick(arr) {
      return arr[Math.floor(this.next() * arr.length)];
    },
    shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(this.next() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    },
  };
}

const BASE_KNOWLEDGE_TAGS = {
  logic_truth_eval: '真值表 · 复合命题求值',
  logic_normal_form: '主范式 · PDNF/PCNF 编码',
  logic_classification: '公式类型 · 重言/矛盾/可满足',
  logic_equivalence: '等值演算 · 逻辑等价判定',
  pred_finite_domain: '谓词逻辑 · 有限域量词求值',
  pred_mixed_quantifier: '谓词逻辑 · 混合量词次序',
  pred_negation: '谓词等值 · 量词否定移入',
  pred_bound_vars: '谓词语法 · 自由与约束变元',
  set_sym_diff: '集合运算 · 对称差 A⊕B',
  set_cardinality_rel_count: '集合基数 · 幂集与关系计数',
  rel_special_counts: '二元关系 · 自反/对称关系计数',
  rel_properties: '二元关系 · 五大性质综合判定',
  rel_warshall_count: '关系闭包 · Warshall 传递闭包',
  rel_equiv_mod: '等价关系 · 模同余等价类划分',
  func_classify: '函数性质 · 有限域单满双射',
  func_counting: '函数计数 · 总函数与单射数',
  func_composition: '函数运算 · 复合函数 (g∘f)(x)',
  func_inverse: '函数运算 · 逆函数求值',
  poset_hasse_edges: '偏序集 · 哈斯图覆盖边数',
  poset_lub_glb: '偏序集 · 最小上界 LUB 与最大下界 GLB',
  poset_extremals: '偏序集 · 极大/极小/最大/最小元',
  poset_lattice: '格论基础 · 格 (Lattice) 判定',
  graph_handshaking: '图论基础 · 握手定理 ∑deg(v)=2|E|',
  graph_planar_euler: '平面图 · 欧拉公式 v-e+r=2',
  graph_tree_leaves: '树论基础 · 度序列与树叶个数',
  graph_kmn: '欧拉图与二分图 · 完全二分图 K_{m,n}',
  graph_kruskal_mst: '最小生成树 · Kruskal 权值计算',
};

/**
 * Helper to package 1 correct option + 3 distinct distractors, shuffled cleanly.
 */
function buildMCQuestion(rng, { chapter, chapterName, templateId, knowledgeTag, stem, correct, distractors, explanation, meta }) {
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
  // Safety fallback if numeric distractors collided
  let pad = 1;
  while (uniqueDistractors.length < 3) {
    const fallback = `${correct} (变体${pad++})`;
    if (!seen.has(fallback)) {
      seen.add(fallback);
      uniqueDistractors.push(fallback);
    }
  }

  const options = rng.shuffle([String(correct), ...uniqueDistractors]);
  const answerIndex = options.indexOf(String(correct));

  return {
    questionType: 'choice',
    typeLabel: '单选题',
    chapter,
    chapterName,
    templateId,
    knowledgeTag: knowledgeTag || BASE_KNOWLEDGE_TAGS[templateId] || chapterName,
    stem,
    options,
    answerIndex,
    correctText: String(correct),
    explanation,
    meta,
  };
}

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

function lcm(a, b) {
  return (a / gcd(a, b)) * b;
}

function factorial(n) {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function permutation(n, k) {
  if (k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r *= n - i;
  return r;
}

function formatSet(arr) {
  return arr.length === 0 ? '∅' : `{${arr.join(', ')}}`;
}

// ============================================================================
// CHAPTER 1: 命题逻辑 (Propositional Logic)
// ============================================================================

function genLogicTruthEval(rng) {
  const formulas = [
    '(P -> Q) /\\ (!Q \\/ R)',
    '(P \\/ Q) -> (P /\\ !R)',
    '!(P /\\ Q) <-> (Q -> R)',
    '(P <-> Q) /\\ (Q -> !R)',
    '(!P -> Q) \\/ (Q /\\ R)',
    '(P /\\ !Q) -> (R <-> P)',
  ];
  const raw = rng.pick(formulas);
  const p = rng.int(0, 1);
  const q = rng.int(0, 1);
  const r = rng.int(0, 1);
  const env = { P: Boolean(p), Q: Boolean(q), R: Boolean(r) };
  const ast = parseFormula(raw);
  const val = evaluateAST(ast, env) ? 1 : 0;
  const analysis = analyzeFormula(raw);

  // Ask for the exact pair (value, number of true rows in 3-var truth table) or direct value & minterm
  const trueCount = analysis.pdnf.indices.length;
  const correct = `公式真值为 ${val}，该公式在真值表中共有 ${trueCount} 个成真赋值`;
  const distractors = [
    `公式真值为 ${1 - val}，该公式在真值表中共有 ${trueCount} 个成真赋值`,
    `公式真值为 ${val}，该公式在真值表中共有 ${8 - trueCount === trueCount ? (trueCount + 1) % 8 : 8 - trueCount} 个成真赋值`,
    `公式真值为 ${1 - val}，该公式在真值表中共有 ${Math.max(1, (trueCount + 2) % 8)} 个成真赋值`,
  ];

  return buildMCQuestion(rng, {
    chapter: 'logic',
    chapterName: '命题逻辑',
    templateId: 'logic_truth_eval',
    stem: `设命题公式 A = ${analysis.formatted}。在赋值 P=${p}, Q=${q}, R=${r} 下，下列结论正确的是（ ）。`,
    correct,
    distractors,
    explanation: `将 P=${p}, Q=${q}, R=${r} 代入 ${analysis.formatted} 逐步求值，得真值为 ${val}；枚举全部 2³=8 组赋值，共有 ${trueCount} 组使公式为真（对应极小项索引 ${analysis.pdnf.indices.join(', ')}）。`,
    meta: { raw, env, expectedVal: val, expectedTrueCount: trueCount },
  });
}

function genLogicNormalForm(rng) {
  const candidates = [
    'P -> Q',
    '!P \\/ !Q',
    'P <-> Q',
    '(P \\/ Q) /\\ !(P /\\ Q)',
    '!(P -> Q)',
    'P /\\ (P -> Q)',
    'Q -> P',
    '!P /\\ Q',
  ];
  const raw = rng.pick(candidates);
  const askPDNF = rng.int(0, 1) === 1;
  const res = analyzeFormula(raw);
  const targetIndices = askPDNF ? res.pdnf.indices : res.pcnf.indices;
  const prefix = askPDNF ? '∑m' : '∏M';
  const correct = `${prefix}(${targetIndices.join(', ')})`;

  // Generate 3 distinct plausible index subsets from {0,1,2,3}
  const allSubsets = [];
  for (let mask = 1; mask < 15; mask++) {
    const arr = [];
    for (let i = 0; i < 4; i++) {
      if (mask & (1 << i)) arr.push(i);
    }
    const label = `${prefix}(${arr.join(', ')})`;
    if (label !== correct) allSubsets.push(label);
  }
  // Put the dual (complement) indices first as a classic trap distractor
  const compIndices = [0, 1, 2, 3].filter((i) => !targetIndices.includes(i));
  const compLabel = compIndices.length ? `${prefix}(${compIndices.join(', ')})` : null;
  const distractors = [];
  if (compLabel && compLabel !== correct) distractors.push(compLabel);
  for (const s of rng.shuffle(allSubsets)) {
    if (!distractors.includes(s)) distractors.push(s);
    if (distractors.length === 3) break;
  }

  return buildMCQuestion(rng, {
    chapter: 'logic',
    chapterName: '命题逻辑',
    templateId: 'logic_normal_form',
    stem: `关于变元顺序 (P, Q)，命题公式 ${res.formatted} 的${askPDNF ? '主析取范式 (PDNF)' : '主合取范式 (PCNF)'} 简记形式为（ ）。`,
    correct,
    distractors,
    explanation: `列出 (P, Q) 按 00, 01, 10, 11 排列的真值表，公式真值依次为 [${res.rows.map((r) => r.value).join(', ')}]。\n` +
      `成真赋值索引为 [${res.pdnf.indices.join(', ')}]（主析取范式 ∑m(${res.pdnf.indices.join(', ')})），成假赋值索引为 [${res.pcnf.indices.join(', ')}]（主合取范式 ∏M(${res.pcnf.indices.join(', ')})）。`,
    meta: { raw, askPDNF, expectedIndices: targetIndices },
  });
}

function genLogicClassification(rng) {
  const pool = [
    { raw: '(P -> Q) /\\ (Q -> R) -> (P -> R)', type: '重言式（永真式）' },
    { raw: '(P -> Q) <-> (!Q -> !P)', type: '重言式（永真式）' },
    { raw: '(P /\\ (P -> Q)) -> Q', type: '重言式（永真式）' },
    { raw: '(P -> Q) /\\ P /\\ !Q', type: '矛盾式（永假式）' },
    { raw: '(P \\/ Q) /\\ !P /\\ !Q', type: '矛盾式（永假式）' },
    { raw: '(P <-> Q) /\\ (P /\\ !Q)', type: '矛盾式（永假式）' },
    { raw: '(P -> Q) /\\ (Q -> P)', type: '可满足式（非重言）' },
    { raw: '(P \\/ Q) -> (P /\\ Q)', type: '可满足式（非重言）' },
    { raw: 'P -> (Q /\\ R)', type: '可满足式（非重言）' },
  ];
  const item = rng.pick(pool);
  const res = analyzeFormula(item.raw);

  return buildMCQuestion(rng, {
    chapter: 'logic',
    chapterName: '命题逻辑',
    templateId: 'logic_classification',
    stem: `命题公式 ${res.formatted} 的逻辑类型属于（ ）。`,
    correct: res.classificationLabel,
    distractors: ['重言式（永真式）', '矛盾式（永假式）', '可满足式（非重言）', '既非重言也非可满足式'],
    explanation: `通过真值表检验全部 ${res.rows.length} 组赋值，共有 ${res.pdnf.indices.length} 组成真赋值、${res.pcnf.indices.length} 组成假赋值，因此该公式为【${res.classificationLabel}】。`,
    meta: { raw: item.raw, expectedClassification: res.classification },
  });
}

function genLogicEquivalence(rng) {
  const families = [
    {
      base: 'P -> (Q -> R)',
      eq: '(P /\\ Q) -> R',
      nonEq: ['(P -> Q) -> R', '(P \\/ Q) -> R', 'R -> (P /\\ Q)'],
    },
    {
      base: '!(P -> Q)',
      eq: 'P /\\ !Q',
      nonEq: ['!P /\\ Q', '!P -> !Q', 'Q -> P'],
    },
    {
      base: '(P -> Q) /\\ (P -> R)',
      eq: 'P -> (Q /\\ R)',
      nonEq: ['P -> (Q \\/ R)', '(P /\\ Q) -> R', '(Q /\\ R) -> P'],
    },
    {
      base: '(P -> R) /\\ (Q -> R)',
      eq: '(P \\/ Q) -> R',
      nonEq: ['(P /\\ Q) -> R', 'R -> (P \\/ Q)', '(P -> Q) -> R'],
    },
    {
      base: 'P <-> Q',
      eq: '(P /\\ Q) \\/ (!P /\\ !Q)',
      nonEq: ['(P \\/ Q) /\\ (!P \\/ !Q)', '(P -> Q) \\/ (Q -> P)', '(!P /\\ Q) \\/ (P /\\ !Q)'],
    },
  ];
  const fam = rng.pick(families);
  const baseFmt = analyzeFormula(fam.base).formatted;
  const eqFmt = analyzeFormula(fam.eq).formatted;
  const nonEqFmts = fam.nonEq.map((f) => analyzeFormula(f).formatted);

  return buildMCQuestion(rng, {
    chapter: 'logic',
    chapterName: '命题逻辑',
    templateId: 'logic_equivalence',
    stem: `下列命题公式中，与 ${baseFmt} 逻辑等价（⇔）的是（ ）。`,
    correct: eqFmt,
    distractors: nonEqFmts,
    explanation: `构造真值表或使用等值演算法验证：${baseFmt} ⇔ ${eqFmt} 在所有赋值下真值完全一致，其余选项均存在反例赋值。`,
    meta: { base: fam.base, eq: fam.eq, nonEq: fam.nonEq },
  });
}

// ============================================================================
// CHAPTER 2: 谓词逻辑 (Predicate Logic)
// ============================================================================

function genPredicateFiniteDomain(rng) {
  const dStart = rng.int(1, 3);
  const dSize = rng.int(3, 4);
  const domain = Array.from({ length: dSize }, (_, i) => dStart + i);
  const threshold = rng.int(dStart + 1, dStart + dSize - 1);
  const modK = rng.int(2, 3);

  const P = (x) => x > threshold;
  const Q = (x) => x % modK === 0;

  const stmtList = [
    {
      label: `∀x (P(x) → Q(x))`,
      val: domain.every((x) => !P(x) || Q(x)),
    },
    {
      label: `∃x (P(x) ∧ Q(x))`,
      val: domain.some((x) => P(x) && Q(x)),
    },
    {
      label: `∀x (P(x) ∨ Q(x))`,
      val: domain.every((x) => P(x) || Q(x)),
    },
    {
      label: `∃x (¬P(x) ∧ Q(x))`,
      val: domain.some((x) => !P(x) && Q(x)),
    },
  ];

  const picked = rng.shuffle(stmtList).slice(0, 2);
  const v1 = picked[0].val ? 1 : 0;
  const v2 = picked[1].val ? 1 : 0;

  const correct = `(1) 为 ${v1}，(2) 为 ${v2}`;
  const distractors = [
    `(1) 为 ${1 - v1}，(2) 为 ${v2}`,
    `(1) 为 ${v1}，(2) 为 ${1 - v2}`,
    `(1) 为 ${1 - v1}，(2) 为 ${1 - v2}`,
  ];

  return buildMCQuestion(rng, {
    chapter: 'predicate',
    chapterName: '谓词逻辑',
    templateId: 'pred_finite_domain',
    stem: `设个体域 D = ${formatSet(domain)}，谓词 P(x): x > ${threshold}，Q(x): x 能被 ${modK} 整除。\n则谓词公式 (1) ${picked[0].label} 与 (2) ${picked[1].label} 的真值分别为（ ）。`,
    correct,
    distractors,
    explanation: `在个体域 D = ${formatSet(domain)} 上：\n` +
      `P(x) 为真的元素：${formatSet(domain.filter(P))}；Q(x) 为真的元素：${formatSet(domain.filter(Q))}。\n` +
      `逐一消去量词检验得：(1) ${picked[0].label} 真值为 ${v1}；(2) ${picked[1].label} 真值为 ${v2}。`,
    meta: { domain, threshold, modK, pickedLabels: picked.map((p) => p.label), expected: [v1, v2] },
  });
}

function genPredicateMixedQuantifier(rng) {
  const start = rng.int(0, 2);
  const domain = [start, start + 1, start + 2];
  const targetSum = start * 2 + rng.int(1, 3);
  const mode = rng.pick(['eq_sum', 'leq', 'lt']);

  let predText;
  let predFn;
  if (mode === 'eq_sum') {
    predText = `x + y = ${targetSum}`;
    predFn = (x, y) => x + y === targetSum;
  } else if (mode === 'leq') {
    predText = `x ≤ y`;
    predFn = (x, y) => x <= y;
  } else {
    predText = `x < y`;
    predFn = (x, y) => x < y;
  }

  const f1 = domain.every((x) => domain.some((y) => predFn(x, y))) ? 1 : 0; // ∀x∃y
  const f2 = domain.some((y) => domain.every((x) => predFn(x, y))) ? 1 : 0; // ∃y∀x

  const correct = `∀x∃y(${predText}) 为 ${f1}，∃y∀x(${predText}) 为 ${f2}`;
  const distractors = [
    `∀x∃y(${predText}) 为 ${1 - f1}，∃y∀x(${predText}) 为 ${f2}`,
    `∀x∃y(${predText}) 为 ${f1}，∃y∀x(${predText}) 为 ${1 - f2}`,
    `∀x∃y(${predText}) 为 ${1 - f1}，∃y∀x(${predText}) 为 ${1 - f2}`,
  ];

  return buildMCQuestion(rng, {
    chapter: 'predicate',
    chapterName: '谓词逻辑',
    templateId: 'pred_mixed_quantifier',
    stem: `设个体域 D = ${formatSet(domain)}，下列关于二元谓词 (${predText}) 的量词次序真值判断正确的是（ ）。`,
    correct,
    distractors,
    explanation: `∀x∃y(${predText}) 要求对每个 x∈D 都能找到至少一个 y∈D 满足条件，经检验真值为 ${f1}；\n` +
      `∃y∀x(${predText}) 要求存在同一个 y∈D 对所有 x∈D 均满足条件，经检验真值为 ${f2}。`,
    meta: { domain, mode, targetSum, expected: [f1, f2] },
  });
}

function genPredicateNegation(rng) {
  const cases = [
    {
      orig: '¬∀x (P(x) → Q(x))',
      eq: '∃x (P(x) ∧ ¬Q(x))',
      wrong: ['∃x (¬P(x) → ¬Q(x))', '∀x (P(x) ∧ ¬Q(x))', '∃x (¬P(x) ∨ Q(x))'],
      exp: '量词否定等值式：¬∀x A(x) ⇔ ∃x ¬A(x)，再由 ¬(P→Q) ⇔ P∧¬Q 得 ∃x (P(x) ∧ ¬Q(x))。',
    },
    {
      orig: '¬∃x (P(x) ∧ Q(x))',
      eq: '∀x (P(x) → ¬Q(x))',
      wrong: ['∀x (¬P(x) ∧ ¬Q(x))', '∃x (¬P(x) ∨ ¬Q(x))', '∀x (P(x) ∧ ¬Q(x))'],
      exp: '¬∃x (P(x)∧Q(x)) ⇔ ∀x ¬(P(x)∧Q(x)) ⇔ ∀x (¬P(x)∨¬Q(x)) ⇔ ∀x (P(x)→¬Q(x))。',
    },
    {
      orig: '¬∀x ∃y (P(x, y) ∨ Q(y))',
      eq: '∃x ∀y (¬P(x, y) ∧ ¬Q(y))',
      wrong: ['∃x ∃y (¬P(x, y) ∧ ¬Q(y))', '∀x ∀y (¬P(x, y) ∧ ¬Q(y))', '∃x ∀y (¬P(x, y) ∨ ¬Q(y))'],
      exp: '否定符号依次内移：¬∀x 变为 ∃x¬，¬∃y 变为 ∀y¬，再由德摩根律 ¬(A∨B) ⇔ ¬A∧¬B 即得。',
    },
    {
      orig: '¬∃x ∀y (P(x) → Q(y))',
      eq: '∀x ∃y (P(x) ∧ ¬Q(y))',
      wrong: ['∀x ∀y (P(x) ∧ ¬Q(y))', '∃x ∃y (P(x) ∧ ¬Q(y))', '∀x ∃y (¬P(x) ∨ Q(y))'],
      exp: '¬∃x∀y (P(x)→Q(y)) ⇔ ∀x∃y ¬(P(x)→Q(y)) ⇔ ∀x∃y (P(x) ∧ ¬Q(y))。',
    },
  ];
  const c = rng.pick(cases);
  return buildMCQuestion(rng, {
    chapter: 'predicate',
    chapterName: '谓词逻辑',
    templateId: 'pred_negation',
    stem: `与谓词公式 ${c.orig} 逻辑等价的前束否定移入形式为（ ）。`,
    correct: c.eq,
    distractors: c.wrong,
    explanation: c.exp,
    meta: { orig: c.orig, expected: c.eq },
  });
}

function genPredicateBoundVars(rng) {
  const cases = [
    {
      formula: '∀x (P(x, y) → ∃z Q(y, z)) ∧ R(x, z)',
      correct: 'x 既约束又自由，y 仅自由，z 既约束又自由',
      wrong: [
        'x 仅约束，y 仅自由，z 仅约束',
        'x 既约束又自由，y 既约束又自由，z 仅自由',
        'x、y、z 全部为约束变元',
      ],
      exp: '前半部分 ∀x 辖域内 x 约束、∃z 辖域内 z 约束、y 未受量词约束（自由）；后半部分 R(x, z) 不在任何量词辖域内，故其中的 x 和 z 为自由出现。',
    },
    {
      formula: '∃y (P(x, y) ∧ ∀z Q(y, z)) → ∀x R(x, z)',
      correct: 'x 既自由又约束，y 仅约束，z 既约束又自由',
      wrong: [
        'x 仅约束，y 仅约束，z 仅约束',
        'x 仅自由，y 仅约束，z 既约束又自由',
        'x 既自由又约束，y 既约束又自由，z 仅自由',
      ],
      exp: '前件中 x 自由、y 受 ∃y 约束、z 受 ∀z 约束；后件 ∀x R(x, z) 中 x 受 ∀x 约束、z 自由。故 x、z 均既约束又自由，y 仅约束。',
    },
    {
      formula: '∀x ∀y (P(x, y) → Q(x, z))',
      correct: 'x、y 仅约束，z 仅自由',
      wrong: [
        'x 仅约束，y、z 仅自由',
        'x、y、z 全部为约束变元',
        'x、y 既约束又自由，z 仅自由',
      ],
      exp: '整个公式位于 ∀x ∀y 辖域内，x 与 y 全部受量词约束；z 没有对应量词，仅自由出现。',
    },
  ];
  const c = rng.pick(cases);
  return buildMCQuestion(rng, {
    chapter: 'predicate',
    chapterName: '谓词逻辑',
    templateId: 'pred_bound_vars',
    stem: `在谓词公式 ${c.formula} 中，关于个体变元 x、y、z 的自由出现与约束出现情况，判断正确的是（ ）。`,
    correct: c.correct,
    distractors: c.wrong,
    explanation: c.exp,
    meta: { formula: c.formula, expected: c.correct },
  });
}

// ============================================================================
// CHAPTER 3: 集合与二元关系 (Sets & Binary Relations)
// ============================================================================

function genSetOperations(rng) {
  const universe = [1, 2, 3, 4, 5, 6, 7];
  const shuffled = rng.shuffle(universe);
  const commonCount = rng.int(1, 2);
  const onlyACount = rng.int(1, 2);
  const onlyBCount = rng.int(1, 2);
  const common = shuffled.slice(0, commonCount);
  const onlyA = shuffled.slice(commonCount, commonCount + onlyACount);
  const onlyB = shuffled.slice(commonCount + onlyACount, commonCount + onlyACount + onlyBCount);

  const A = [...common, ...onlyA].sort((x, y) => x - y);
  const B = [...common, ...onlyB].sort((x, y) => x - y);
  const setA = new Set(A);
  const setB = new Set(B);

  const symDiff = universe.filter((x) => setA.has(x) !== setB.has(x));
  const union = universe.filter((x) => setA.has(x) || setB.has(x));
  const inter = universe.filter((x) => setA.has(x) && setB.has(x));
  const diffAB = A.filter((x) => !setB.has(x));
  const diffBA = B.filter((x) => !setA.has(x));

  const correct = formatSet(symDiff);
  const distractors = [formatSet(union), formatSet(inter), formatSet(diffAB), formatSet(diffBA)];

  return buildMCQuestion(rng, {
    chapter: 'set_relation',
    chapterName: '集合与二元关系',
    templateId: 'set_sym_diff',
    stem: `设集合 A = ${formatSet(A)}，B = ${formatSet(B)}，则对称差 A ⊕ B = (A - B) ∪ (B - A) 等于（ ）。`,
    correct,
    distractors,
    explanation: `A - B = ${formatSet(diffAB)}，B - A = ${formatSet(diffBA)}，取并集得 A ⊕ B = ${correct}。`,
    meta: { A, B, expected: symDiff },
  });
}

function genPowerSetRelationsCount(rng) {
  const a = rng.int(2, 4);
  const b = rng.int(2, 3);
  const askPower = rng.int(0, 1) === 1;
  if (askPower) {
    const pSize = 1 << a;
    const ppSize = 1 << pSize;
    // Keep exponent clean: ask |P(A)| and |A × B|
    const prod = a * b;
    const relCount = 1 << prod;
    const correct = `|P(A)| = ${pSize}，A 到 B 的二元关系共有 ${relCount} 个`;
    const distractors = [
      `|P(A)| = ${pSize * 2}，A 到 B 的二元关系共有 ${relCount} 个`,
      `|P(A)| = ${pSize}，A 到 B 的二元关系共有 ${relCount * 2} 个`,
      `|P(A)| = ${pSize}，A 到 B 的二元关系共有 ${prod * 2} 个`,
      `|P(A)| = ${a * b}，A 到 B 的二元关系共有 ${1 << (a + b)} 个`,
      `|P(A)| = ${pSize - 1}，A 到 B 的二元关系共有 ${relCount} 个`,
    ];
    return buildMCQuestion(rng, {
      chapter: 'set_relation',
      chapterName: '集合与二元关系',
      templateId: 'set_cardinality_rel_count',
      stem: `设有限集 |A| = ${a}，|B| = ${b}，则幂集基数 |P(A)| 以及从 A 到 B 的不同二元关系总数分别为（ ）。`,
      correct,
      distractors,
      explanation: `幂集基数 |P(A)| = 2^|A| = 2^${a} = ${pSize}；笛卡尔积基数 |A×B| = ${a}×${b} = ${prod}，故 A 到 B 的二元关系总数 = |P(A×B)| = 2^${prod} = ${relCount}（注：|P(P(A))| = ${ppSize}）。`,
      meta: { a, b, expectedPower: pSize, expectedRelCount: relCount },
    });
  } else {
    const n = rng.int(2, 4);
    // Reflexive relations on n elements: 2^(n^2 - n)
    const reflCount = 1 << (n * n - n);
    const symCount = 1 << ((n * (n + 1)) / 2);
    const correct = `自反关系有 ${reflCount} 个，对称关系有 ${symCount} 个`;
    const distractors = [
      `自反关系有 ${1 << (n * n)} 个，对称关系有 ${symCount} 个`,
      `自反关系有 ${reflCount} 个，对称关系有 ${1 << ((n * (n - 1)) / 2)} 个`,
      `自反关系有 ${reflCount} 个，对称关系有 ${1 << (n * n)} 个`,
      `自反关系有 ${1 << (n * n - 1)} 个，对称关系有 ${symCount} 个`,
      `自反关系有 ${1 << n} 个，对称关系有 ${1 << ((n * (n - 1)) / 2)} 个`,
    ];
    return buildMCQuestion(rng, {
      chapter: 'set_relation',
      chapterName: '集合与二元关系',
      templateId: 'rel_special_counts',
      stem: `在含有 n = ${n} 个元素的集合 A 上，自反关系和对称关系的个数分别为（ ）。`,
      correct,
      distractors,
      explanation: `n×n 关系矩阵共 n²=${n * n} 位：\n` +
        `• 自反关系主对角线 ${n} 位固定为 1，其余 ${n * n - n} 位任选，共 2^${n * n - n} = ${reflCount} 个；\n` +
        `• 对称关系由主对角线 ${n} 位及上三角 ${n * (n - 1) / 2} 位决定，共 2^${(n * (n + 1)) / 2} = ${symCount} 个。`,
      meta: { n, expectedRefl: reflCount, expectedSym: symCount },
    });
  }
}

function genRelationPropertiesQ(rng) {
  const n = 3;
  const labels = ['1', '2', '3'];
  const matrix = Array.from({ length: n }, () => new Array(n).fill(0));
  const mode = rng.pick(['equiv', 'poset', 'sym_non_trans', 'irrefl_trans']);

  if (mode === 'equiv') {
    for (let i = 0; i < n; i++) matrix[i][i] = 1;
    const p = rng.pick([[0, 1], [1, 2], [0, 2]]);
    matrix[p[0]][p[1]] = 1;
    matrix[p[1]][p[0]] = 1;
  } else if (mode === 'poset') {
    for (let i = 0; i < n; i++) matrix[i][i] = 1;
    matrix[0][1] = 1;
    matrix[1][2] = 1;
    matrix[0][2] = 1;
  } else if (mode === 'sym_non_trans') {
    matrix[0][1] = 1;
    matrix[1][0] = 1;
    matrix[1][2] = 1;
    matrix[2][1] = 1;
  } else {
    matrix[0][1] = 1;
    matrix[1][2] = 1;
    matrix[0][2] = 1;
  }

  const props = analyzeRelationProperties(matrix, labels);
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (matrix[i][j]) pairs.push(`<${labels[i]},${labels[j]}>`);
    }
  }

  const summary = (p) =>
    `${p.reflexive.holds ? '自反' : p.irreflexive.holds ? '反自反' : '非自反非反自反'}、` +
    `${p.symmetric.holds ? '对称' : ''}${p.symmetric.holds && p.antisymmetric.holds ? '且' : ''}${p.antisymmetric.holds ? '反对称' : !p.symmetric.holds ? '非对称非反对称' : ''}、` +
    `${p.transitive.holds ? '传递' : '非传递'}`;

  const correct = summary(props);
  const allSummaries = [
    '自反、对称、传递',
    '自反、反对称、传递',
    '反自反、对称、非传递',
    '反自反、反对称、传递',
    '自反、对称、非传递',
    '反自反、对称、传递',
  ];
  const distractors = allSummaries.filter((s) => s !== correct);

  return buildMCQuestion(rng, {
    chapter: 'set_relation',
    chapterName: '集合与二元关系',
    templateId: 'rel_properties',
    stem: `设集合 A = {1, 2, 3} 上的二元关系 R = {${pairs.join(', ')}}，则 R 满足的性质组合为（ ）。`,
    correct,
    distractors,
    explanation: `逐项检验关系 R：\n` +
      `• 自反/反自反：${props.reflexive.holds ? '主对角线全在 R 中（自反）' : props.irreflexive.holds ? '主对角线均不在 R 中（反自反）' : '部分在 R 中'}\n` +
      `• 对称/反对称：${props.symmetric.holds ? '对称' : '非对称'}，${props.antisymmetric.holds ? '反对称' : '非反对称'}\n` +
      `• 传递性：${props.transitive.holds ? '满足传递性' : props.transitive.counterexamples[0]?.text}`,
    meta: { matrix, expectedSummary: correct },
  });
}

function genRelationTransitiveClosureQ(rng) {
  const n = 4;
  const labels = ['a', 'b', 'c', 'd'];
  const matrix = Array.from({ length: n }, () => new Array(n).fill(0));
  // Create a random chain of length 3 or cycle of length 3 + extra edge
  const perm = rng.shuffle([0, 1, 2, 3]);
  const pattern = rng.pick(['chain3', 'cycle3', 'branch']);
  if (pattern === 'chain3') {
    matrix[perm[0]][perm[1]] = 1;
    matrix[perm[1]][perm[2]] = 1;
    matrix[perm[2]][perm[3]] = 1;
  } else if (pattern === 'cycle3') {
    matrix[perm[0]][perm[1]] = 1;
    matrix[perm[1]][perm[2]] = 1;
    matrix[perm[2]][perm[0]] = 1;
  } else {
    matrix[perm[0]][perm[1]] = 1;
    matrix[perm[1]][perm[2]] = 1;
    matrix[perm[1]][perm[3]] = 1;
  }

  const warshall = computeWarshallSteps(matrix, labels);
  const origCount = matrix.flat().reduce((s, v) => s + v, 0);
  const finalCount = warshall.finalMatrix.flat().reduce((s, v) => s + v, 0);
  const addedCount = finalCount - origCount;

  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (matrix[i][j]) pairs.push(`<${labels[i]},${labels[j]}>`);
    }
  }

  const correct = `|t(R)| = ${finalCount}（新增 ${addedCount} 个有序对）`;
  const distractors = [
    `|t(R)| = ${finalCount + 1}（新增 ${addedCount + 1} 个有序对）`,
    `|t(R)| = ${Math.max(origCount, finalCount - 1)}（新增 ${Math.max(0, addedCount - 1)} 个有序对）`,
    `|t(R)| = ${finalCount + 2}（新增 ${addedCount + 2} 个有序对）`,
  ];

  return buildMCQuestion(rng, {
    chapter: 'set_relation',
    chapterName: '集合与二元关系',
    templateId: 'rel_warshall_count',
    stem: `设集合 A = {a, b, c, d} 上的关系 R = {${pairs.join(', ')}}，则其传递闭包 t(R) 中所含有序对个数及相比 R 新增的个数为（ ）。`,
    correct,
    distractors,
    explanation: `使用 Warshall 算法逐次以 a, b, c, d 为中间点扩展传递边：\n` +
      `原关系 |R| = ${origCount}，传递闭包 |t(R)| = ${finalCount}，共新增 ${addedCount} 个有序对。`,
    meta: { matrix, expectedFinalCount: finalCount, expectedAddedCount: addedCount },
  });
}

function genEquivalenceModQ(rng) {
  const m = rng.int(3, 5);
  const n = rng.int(m + 4, m + 9);
  const target = rng.int(1, m);
  const equivClass = [];
  for (let x = 1; x <= n; x++) {
    if ((x - target) % m === 0) equivClass.push(x);
  }
  const wrong1 = equivClass.map((x) => (x + 1 <= n ? x + 1 : 1)).sort((a, b) => a - b);
  const wrong2 = equivClass.slice(0, Math.max(1, equivClass.length - 1));
  const wrong3 = [...equivClass, target + 1 <= n && !equivClass.includes(target + 1) ? target + 1 : 1].sort((a, b) => a - b);

  return buildMCQuestion(rng, {
    chapter: 'set_relation',
    chapterName: '集合与二元关系',
    templateId: 'rel_equiv_mod',
    stem: `在集合 A = {1, 2, ..., ${n}} 上定义模 ${m} 同余等价关系 R = {<x,y> | x ≡ y (mod ${m})}，则元素 ${target} 的等价类 [${target}]_R 为（ ）。`,
    correct: formatSet(equivClass),
    distractors: [formatSet(wrong1), formatSet(wrong2), formatSet(wrong3)],
    explanation: `等价类 [${target}]_R 包含 A 中所有与 ${target} 除以 ${m} 同余（余数为 ${target % m}）的元素，即 ${formatSet(equivClass)}。商集 A/R 共有 ${m} 个等价类。`,
    meta: { m, n, target, expectedClass: equivClass },
  });
}

// ============================================================================
// CHAPTER 4: 函数性质 (Functions)
// ============================================================================

function genFunctionClassification(rng) {
  const kind = rng.pick(['bijective', 'injective_only', 'surjective_only', 'neither']);
  let A;
  let B;
  let mapping;
  let correct;

  if (kind === 'bijective') {
    A = [1, 2, 3];
    B = ['a', 'b', 'c'];
    const perm = rng.shuffle(B);
    mapping = A.map((x, i) => [x, perm[i]]);
    correct = '双射（既单射又满射）';
  } else if (kind === 'injective_only') {
    A = [1, 2, 3];
    B = ['a', 'b', 'c', 'd'];
    const perm = rng.shuffle(B).slice(0, 3);
    mapping = A.map((x, i) => [x, perm[i]]);
    correct = '单射但非满射';
  } else if (kind === 'surjective_only') {
    A = [1, 2, 3, 4];
    B = ['a', 'b', 'c'];
    const imgs = rng.shuffle([...B, rng.pick(B)]);
    mapping = A.map((x, i) => [x, imgs[i]]);
    correct = '满射但非单射';
  } else {
    A = [1, 2, 3];
    B = ['a', 'b', 'c'];
    const chosen = rng.shuffle(B).slice(0, 2);
    mapping = [[1, chosen[0]], [2, chosen[0]], [3, chosen[1]]];
    correct = '既非单射也非满射';
  }

  const mapStr = mapping.map(([x, y]) => `<${x}, ${y}>`).join(', ');
  const range = [...new Set(mapping.map(([, y]) => y))];

  return buildMCQuestion(rng, {
    chapter: 'function',
    chapterName: '函数性质',
    templateId: 'func_classify',
    stem: `设集合 A = ${formatSet(A)}，B = ${formatSet(B)}，函数 f: A → B 定义为 f = {${mapStr}}，则 f 是（ ）。`,
    correct,
    distractors: ['双射（既单射又满射）', '单射但非满射', '满射但非单射', '既非单射也非满射'],
    explanation: `值域 ran(f) = ${formatSet(range)}。\n` +
      `• 单射性：不同自变量像是否互异？${range.length === A.length ? '是（单射）' : '否（存在多对一，非单射）'}。\n` +
      `• 满射性：ran(f) 是否等于 B？${range.length === B.length ? '是（满射）' : '否（B 中有元素无原像，非满射）'}。\n故 f 为【${correct}】。`,
    meta: { A, B, mapping, expected: correct },
  });
}

function genFunctionCounting(rng) {
  const a = rng.int(2, 3);
  const b = rng.int(a + 1, a + 2);
  const total = Math.pow(b, a);
  const inj = permutation(b, a);
  const correct = `函数总数 ${total} 个，其中单射 ${inj} 个`;
  const comb = Math.round(inj / factorial(a));
  const distractors = [
    `函数总数 ${Math.pow(a, b)} 个，其中单射 ${inj} 个`,
    `函数总数 ${total} 个，其中单射 ${comb} 个`,
    `函数总数 ${a * b} 个，其中单射 ${factorial(a)} 个`,
    `函数总数 ${total} 个，其中单射 ${factorial(a)} 个`,
    `函数总数 ${total} 个，其中单射 ${inj + a} 个`,
  ];

  return buildMCQuestion(rng, {
    chapter: 'function',
    chapterName: '函数性质',
    templateId: 'func_counting',
    stem: `设有限集合 |A| = ${a}，|B| = ${b}，则从 A 到 B 的函数总数以及单射（一对一函数）个数分别为（ ）。`,
    correct,
    distractors,
    explanation: `• 每个 A 中元素有 |B|=${b} 种独立取值，故总函数数 = |B|^|A| = ${b}^${a} = ${total}；\n` +
      `• 单射要求像互不相同，故单射数 = P(${b}, ${a}) = ${inj}。`,
    meta: { a, b, expectedTotal: total, expectedInj: inj },
  });
}

function genFunctionComposition(rng) {
  const k1 = rng.int(2, 4);
  const b1 = rng.int(-3, 5);
  const k2 = rng.int(1, 3);
  const b2 = rng.int(-2, 4);
  const x0 = rng.int(-2, 4);
  // Convention in 02324: (g ∘ f)(x) = g(f(x))
  const fx = k1 * x0 + b1;
  const gfx = k2 * fx * fx + b2;
  const fgx = k1 * (k2 * x0 * x0 + b2) + b1;

  const fmtLinear = (k, b) => `${k}x${b >= 0 ? ` + ${b}` : ` - ${-b}`}`;
  const fmtQuad = (k, b) => `${k === 1 ? '' : k}x²${b >= 0 ? ` + ${b}` : ` - ${-b}`}`;

  const distractors = [fgx, gfx + k1, gfx - 2, gfx + 3].filter((v) => v !== gfx);

  return buildMCQuestion(rng, {
    chapter: 'function',
    chapterName: '函数性质',
    templateId: 'func_composition',
    stem: `设实数集 R 上的函数 f(x) = ${fmtLinear(k1, b1)}，g(x) = ${fmtQuad(k2, b2)}，则复合函数 (g ∘ f)(${x0}) = g(f(${x0})) 的值为（ ）。`,
    correct: String(gfx),
    distractors: distractors.map(String),
    explanation: `先算内层 f(${x0}) = ${k1}×(${x0}) + (${b1}) = ${fx}；\n再代入外层 g(${fx}) = ${k2}×(${fx})² + (${b2}) = ${gfx}。`,
    meta: { k1, b1, k2, b2, x0, expected: gfx },
  });
}

function genFunctionInverse(rng) {
  const k = rng.pick([2, 3, 4, 5]);
  const b = rng.int(-7, 7);
  const xAns = rng.int(-4, 6);
  const yVal = k * xAns + b;

  const fmtLinear = `${k}x${b >= 0 ? ` + ${b}` : ` - ${-b}`}`;
  const distractors = [xAns + 1, xAns - 1, -xAns !== xAns ? -xAns : xAns + 2, xAns + 3];

  return buildMCQuestion(rng, {
    chapter: 'function',
    chapterName: '函数性质',
    templateId: 'func_inverse',
    stem: `设双射函数 f: R → R 定义为 f(x) = ${fmtLinear}，则其逆函数在 y = ${yVal} 处的函数值 f⁻¹(${yVal}) 为（ ）。`,
    correct: String(xAns),
    distractors: distractors.map(String),
    explanation: `由 y = ${fmtLinear} 解出反函数 x = f⁻¹(y) = (y - (${b})) / ${k}，代入 y = ${yVal} 得 f⁻¹(${yVal}) = ${xAns}。`,
    meta: { k, b, yVal, expected: xAns },
  });
}

// ============================================================================
// CHAPTER 5: 偏序集与哈斯图 (Posets & Hasse Diagrams)
// ============================================================================

function buildDivisibilityPoset(n) {
  const divs = [];
  for (let d = 1; d <= n; d++) {
    if (n % d === 0) divs.push(d);
  }
  const nodes = divs.map((d) => ({ id: `n${d}`, label: String(d) }));
  const edges = [];
  for (const a of divs) {
    for (const b of divs) {
      if (b % a === 0) edges.push({ from: `n${a}`, to: `n${b}` });
    }
  }
  return { divs, nodes, edges };
}

function genPosetHasseEdges(rng) {
  const n = rng.pick([12, 18, 20, 24, 30, 36]);
  const { divs, nodes, edges } = buildDivisibilityPoset(n);
  const hasse = buildHasseDiagram(nodes, edges);
  const edgeCount = hasse.coverEdges.length;

  const distractors = [edgeCount - 1, edgeCount + 1, edgeCount + 2, divs.length];

  return buildMCQuestion(rng, {
    chapter: 'poset',
    chapterName: '偏序集与哈斯图',
    templateId: 'poset_hasse_edges',
    stem: `整除偏序集 (D_${n}, |) 中（D_${n} 为 ${n} 的全部正因子集合，共 ${divs.length} 个元素），其标准哈斯图共有多少条覆盖边？（ ）`,
    correct: `${edgeCount} 条`,
    distractors: distractors.filter((d) => d > 0 && d !== edgeCount).map((d) => `${d} 条`),
    explanation: `D_${n} = ${formatSet(divs)}。在整除哈斯图中，a 覆盖 b 当且仅当 b/a 为质数。去除自反边和传递边后，覆盖边共 ${edgeCount} 条。`,
    meta: { n, expectedCoverEdges: edgeCount },
  });
}

function genPosetLubGlb(rng) {
  const n = rng.pick([24, 36, 48, 60]);
  const { divs, nodes, edges } = buildDivisibilityPoset(n);
  const hasse = buildHasseDiagram(nodes, edges);
  // Pick 2 non-trivial incomparable divisors
  const nonTrivial = divs.filter((d) => d !== 1 && d !== n);
  let pair = [nonTrivial[0], nonTrivial[1]];
  for (let tries = 0; tries < 25; tries++) {
    const a = rng.pick(nonTrivial);
    const b = rng.pick(nonTrivial);
    if (a !== b && a % b !== 0 && b % a !== 0) {
      pair = [a, b].sort((x, y) => x - y);
      break;
    }
  }

  const sub = analyzeSubset(nodes, hasse.closureMatrix, [`n${pair[0]}`, `n${pair[1]}`]);
  const lubVal = Number(nodes.find((nd) => nd.id === sub.lub).label);
  const glbVal = Number(nodes.find((nd) => nd.id === sub.glb).label);

  const correct = `LUB = ${lubVal}，GLB = ${glbVal}`;
  const altLub = divs.find((d) => d !== lubVal && d > pair[0]) || n;
  const altGlb = divs.find((d) => d !== glbVal && d <= pair[1]) || 1;
  const distractors = [
    `LUB = ${glbVal}，GLB = ${lubVal}`,
    `LUB = ${n}，GLB = 1`,
    `LUB = ${lubVal}，GLB = ${altGlb}`,
    `LUB = ${altLub}，GLB = ${glbVal}`,
    `LUB = ${pair[1]}，GLB = ${pair[0]}`,
    `LUB = ${altLub}，GLB = ${altGlb}`,
  ];

  return buildMCQuestion(rng, {
    chapter: 'poset',
    chapterName: '偏序集与哈斯图',
    templateId: 'poset_lub_glb',
    stem: `在整除偏序集 (D_${n}, |) 中，子集 B = {${pair[0]}, ${pair[1]}} 的最小上界 (LUB) 和最大下界 (GLB) 分别为（ ）。`,
    correct,
    distractors,
    explanation: `在整除偏序集 (D_${n}, |) 中：\n` +
      `• 最小上界 LUB({${pair[0]}, ${pair[1]}}) = lcm(${pair[0]}, ${pair[1]}) = ${lcm(pair[0], pair[1])}；\n` +
      `• 最大下界 GLB({${pair[0]}, ${pair[1]}}) = gcd(${pair[0]}, ${pair[1]}) = ${gcd(pair[0], pair[1])}。`,
    meta: { n, pair, expectedLub: lubVal, expectedGlb: glbVal },
  });
}

function genPosetExtremals(rng) {
  const sets = [
    { elems: [2, 3, 4, 6, 12], label: '{2, 3, 4, 6, 12}' },
    { elems: [2, 3, 6, 8, 12], label: '{2, 3, 6, 8, 12}' },
    { elems: [2, 4, 6, 12, 24], label: '{2, 4, 6, 12, 24}' },
    { elems: [3, 6, 9, 18, 27], label: '{3, 6, 9, 18, 27}' },
    { elems: [2, 3, 5, 6, 10, 15], label: '{2, 3, 5, 6, 10, 15}' },
  ];
  const s = rng.pick(sets);
  const nodes = s.elems.map((v) => ({ id: `n${v}`, label: String(v) }));
  const edges = [];
  for (const a of s.elems) {
    for (const b of s.elems) {
      if (b % a === 0) edges.push({ from: `n${a}`, to: `n${b}` });
    }
  }
  const hasse = buildHasseDiagram(nodes, edges);
  const sub = analyzeSubset(nodes, hasse.closureMatrix, nodes.map((nd) => nd.id));

  const idToLabel = (id) => nodes.find((nd) => nd.id === id)?.label;
  const mins = sub.minimal.map(idToLabel);
  const maxs = sub.maximal.map(idToLabel);
  const greatest = sub.greatest ? idToLabel(sub.greatest) : '无';
  const least = sub.least ? idToLabel(sub.least) : '无';

  const correct = `极小元 ${formatSet(mins)}，极大元 ${formatSet(maxs)}，最大元：${greatest}，最小元：${least}`;
  const distractors = [
    `极小元 ${formatSet(mins)}，极大元 ${formatSet(maxs)}，最大元：${maxs[0]}，最小元：${mins[0]}`,
    `极小元 ${formatSet(mins)}，极大元 ${formatSet(maxs)}，最大元：无，最小元：无`,
    `极小元 ${formatSet(mins)}，极大元 ${formatSet(maxs)}，最大元：${maxs[0]}，最小元：无`,
    `极小元 ${formatSet(mins)}，极大元 ${formatSet(maxs)}，最大元：无，最小元：${mins[0]}`,
    `极小元 ${formatSet(maxs)}，极大元 ${formatSet(mins)}，最大元：${greatest}，最小元：${least}`,
  ];

  return buildMCQuestion(rng, {
    chapter: 'poset',
    chapterName: '偏序集与哈斯图',
    templateId: 'poset_extremals',
    stem: `考虑整除偏序集 (${s.label}, |)，关于其极小元、极大元、最大元和最小元，说法正确的是（ ）。`,
    correct,
    distractors,
    explanation: `依据整除关系检验：\n` +
      `• 极小元（无真因子在集内）：${formatSet(mins)}\n` +
      `• 极大元（无真倍数在集内）：${formatSet(maxs)}\n` +
      `• 最小元需能整除集内所有元素：${least}；最大元需能被集内所有元素整除：${greatest}。`,
    meta: { elems: s.elems, expectedMins: mins, expectedMaxs: maxs, expectedGreatest: greatest, expectedLeast: least },
  });
}

function genPosetLatticeQ(rng) {
  const specs = [
    {
      desc: 'A = {1, 2, 3, 6} 上的整除关系 (D_6, |)',
      nodes: [1, 2, 3, 6].map((v) => ({ id: `${v}`, label: `${v}` })),
      pairs: [[1, 2], [1, 3], [2, 6], [3, 6]],
    },
    {
      desc: 'A = {a, b, c, d}，覆盖关系为 a<c, a<d, b<c, b<d（蝴蝶结图）',
      nodes: ['a', 'b', 'c', 'd'].map((v) => ({ id: v, label: v })),
      pairs: [['a', 'c'], ['a', 'd'], ['b', 'c'], ['b', 'd']],
    },
    {
      desc: 'A = {0, a, b, c, 1}，覆盖关系为 0<a<b<1 且 0<c<1（五角图 N5）',
      nodes: ['0', 'a', 'b', 'c', '1'].map((v) => ({ id: v, label: v })),
      pairs: [['0', 'a'], ['a', 'b'], ['b', '1'], ['0', 'c'], ['c', '1']],
    },
    {
      desc: 'A = {1, 2, 3, 4, 6} 上的整除关系',
      nodes: [1, 2, 3, 4, 6].map((v) => ({ id: `${v}`, label: `${v}` })),
      pairs: [[1, 2], [1, 3], [2, 4], [2, 6], [3, 6]],
    },
  ];
  const sp = rng.pick(specs);
  const edges = sp.pairs.map(([from, to]) => ({ from: String(from), to: String(to) }));
  const hasse = buildHasseDiagram(sp.nodes, edges);
  const lat = checkLattice(sp.nodes, hasse.closureMatrix);

  const correct = lat.isLattice
    ? '是格，因为任意两元素均存在唯一的最小上界和最大下界'
    : `不是格，反例：${lat.counterexample.reason}`;

  const distractors = lat.isLattice
    ? [
        '不是格，因为存在不可比元素',
        '不是格，因为没有全序关系',
        '不是格，因为节点数为偶数/奇数不满足布尔格条件',
      ]
    : [
        '是格，因为该偏序集连通且无环',
        '是格，因为存在极小元和极大元',
        '不是格，因为它不满足偏序关系的反对称性',
      ];

  return buildMCQuestion(rng, {
    chapter: 'poset',
    chapterName: '偏序集与哈斯图',
    templateId: 'poset_lattice',
    stem: `考察偏序集：${sp.desc}。关于该偏序集是否为「格 (Lattice)」，判断正确的是（ ）。`,
    correct,
    distractors,
    explanation: lat.isLattice
      ? `对所有无序节点对验证 LUB 与 GLB，均存在且唯一，因此该偏序集是格。`
      : `格要求任意两元素均同时存在最小上界与最大下界。经检验，${lat.counterexample.reason}，故不是格。`,
    meta: { desc: sp.desc, nodes: sp.nodes, edges, expectedIsLattice: lat.isLattice },
  });
}

// ============================================================================
// CHAPTER 6: 图论基础 (Graph Theory)
// ============================================================================

function genGraphHandshakingQ(rng) {
  // Generate a random valid simple graph degree scenario: find number of edges or unknown degree
  const n3 = rng.int(2, 5);
  const n2 = rng.int(1, 4);
  const n4 = rng.int(1, 3);
  // Make sure sum of degrees is even by adjusting n3 to be even
  const evenN3 = n3 % 2 === 0 ? n3 : n3 + 1;
  const totalV = evenN3 + n2 + n4;
  const sumDeg = evenN3 * 3 + n2 * 2 + n4 * 4;
  const edgesCount = sumDeg / 2;

  const distractors = [edgesCount + 1, edgesCount - 1, sumDeg, edgesCount + 2];

  return buildMCQuestion(rng, {
    chapter: 'graph',
    chapterName: '图论基础',
    templateId: 'graph_handshaking',
    stem: `设无向图 G 共有 ${totalV} 个顶点，其中有 ${evenN3} 个 3 度顶点、${n2} 个 2 度顶点和 ${n4} 个 4 度顶点，则 G 的边数 |E| 为（ ）。`,
    correct: `${edgesCount}`,
    distractors: distractors.filter((x) => x > 0 && x !== edgesCount).map(String),
    explanation: `由握手定理 ∑deg(v) = 2|E|：\n总度数 = ${evenN3}×3 + ${n2}×2 + ${n4}×4 = ${sumDeg}，因此边数 |E| = ${sumDeg} / 2 = ${edgesCount}。`,
    meta: { evenN3, n2, n4, expectedEdges: edgesCount },
  });
}

function genGraphEulerPlanarQ(rng) {
  // Connected simple planar graph: v - e + r = 2
  const v = rng.int(5, 10);
  const e = rng.int(v, Math.min(3 * v - 6, v + 8));
  const r = 2 - v + e;

  const distractors = [r + 1, r - 1, r + 2, Math.max(1, r - 2)];

  return buildMCQuestion(rng, {
    chapter: 'graph',
    chapterName: '图论基础',
    templateId: 'graph_planar_euler',
    stem: `已知某连通平面图 G 有 v = ${v} 个顶点、e = ${e} 条边，根据欧拉公式，该平面图共有多少个面（包含外部无限面）？（ ）`,
    correct: `${r} 个面`,
    distractors: distractors.filter((x) => x > 0 && x !== r).map((x) => `${x} 个面`),
    explanation: `由连通平面图欧拉公式 v - e + r = 2，得面数 r = 2 - v + e = 2 - ${v} + ${e} = ${r}。`,
    meta: { v, e, expectedFaces: r },
  });
}

function genGraphTreeLeavesQ(rng) {
  // Tree with n3 degree-3 vertices, n4 degree-4 vertices, n2 degree-2 vertices -> leaf count n1 = 2 + n3*(3-2) + n4*(4-2)
  const n3 = rng.int(1, 4);
  const n4 = rng.int(1, 3);
  const n2 = rng.int(0, 3);
  const leaves = 2 + n3 * 1 + n4 * 2;
  const totalV = leaves + n2 + n3 + n4;
  const totalE = totalV - 1;

  const distractors = [leaves + 1, leaves - 1, leaves + 2, Math.max(2, leaves - 2)];

  return buildMCQuestion(rng, {
    chapter: 'graph',
    chapterName: '图论基础',
    templateId: 'graph_tree_leaves',
    stem: `设无向树 T 中有 ${n4} 个 4 度顶点、${n3} 个 3 度顶点、${n2} 个 2 度顶点，其余均为 1 度树叶，则树 T 中树叶的个数为（ ）。`,
    correct: `${leaves} 个`,
    distractors: distractors.filter((x) => x > 0 && x !== leaves).map((x) => `${x} 个`),
    explanation: `设树叶数为 x，则顶点数 |V| = x + ${n2 + n3 + n4}，树的边数 |E| = |V| - 1。\n` +
      `由握手定理：1·x + 2×${n2} + 3×${n3} + 4×${n4} = 2(|V| - 1) = 2(x + ${n2 + n3 + n4 - 1})，解得 x = 2 + ${n3} + 2×${n4} = ${leaves}（此时 |V|=${totalV}, |E|=${totalE}）。`,
    meta: { n2, n3, n4, expectedLeaves: leaves },
  });
}

function genGraphCompleteBipartiteQ(rng) {
  const m = rng.int(2, 6);
  const n = rng.int(2, 6);
  const edges = m * n;
  const isEulerian = m % 2 === 0 && n % 2 === 0;
  const isSemiEulerian = !isEulerian && ((m === 2 && n % 2 === 1) || (n === 2 && m % 2 === 1));
  const eulerDesc = isEulerian ? '存在欧拉回路' : isSemiEulerian ? '仅存在欧拉通路' : '既无欧拉回路也无欧拉通路';

  const correct = `边数 |E| = ${edges}，${eulerDesc}`;
  const otherDescs = ['存在欧拉回路', '仅存在欧拉通路', '既无欧拉回路也无欧拉通路'].filter((d) => d !== eulerDesc);
  const distractors = [
    `边数 |E| = ${edges}，${otherDescs[0]}`,
    `边数 |E| = ${m + n}，${eulerDesc}`,
    `边数 |E| = ${edges}，${otherDescs[1]}`,
  ];

  return buildMCQuestion(rng, {
    chapter: 'graph',
    chapterName: '图论基础',
    templateId: 'graph_kmn',
    stem: `关于完全二分图 K_{${m},${n}}，下列关于其边数及欧拉性的结论正确的是（ ）。`,
    correct,
    distractors,
    explanation: `完全二分图 K_{${m},${n}} 中左侧 ${m} 个顶点度数均为 ${n}，右侧 ${n} 个顶点度数均为 ${m}，边数 |E| = ${m}×${n} = ${edges}。\n` +
      `奇度顶点个数决定了欧拉性：${eulerDesc}。`,
    meta: { m, n, expectedEdges: edges, expectedEuler: eulerDesc },
  });
}

function genGraphKruskalMstQ(rng) {
  const nodes = ['A', 'B', 'C', 'D'].map((id) => ({ id, label: id, x: 0, y: 0 }));
  const weights = [
    ['A', 'B', rng.int(1, 9)],
    ['A', 'C', rng.int(1, 9)],
    ['A', 'D', rng.int(1, 9)],
    ['B', 'C', rng.int(1, 9)],
    ['B', 'D', rng.int(1, 9)],
    ['C', 'D', rng.int(1, 9)],
  ];
  const edges = weights.map(([from, to, weight], idx) => ({ id: `e${idx + 1}`, from, to, weight }));
  const graph = { directed: false, nodes, edges };
  const mst = runKruskal(graph);
  const hs = computeHandshaking(graph);

  const edgeDesc = weights.map(([u, v, w]) => `(${u},${v})=${w}`).join('，');
  const distractors = [mst.totalWeight + 1, mst.totalWeight + 2, Math.max(3, mst.totalWeight - 1), mst.totalWeight + 3];

  return buildMCQuestion(rng, {
    chapter: 'graph',
    chapterName: '图论基础',
    templateId: 'graph_kruskal_mst',
    stem: `设无向完全加权图 K₄（顶点 A, B, C, D）各边权值为：${edgeDesc}。则该图的最小生成树 (MST) 总权值为（ ）。`,
    correct: `${mst.totalWeight}`,
    distractors: distractors.filter((x) => x !== mst.totalWeight).map(String),
    explanation: `使用 Kruskal 算法按边权升序选取 3 条不成环的边（总顶点数 ${hs.vertexCount}，生成树含 3 条边），最终最小生成树总权值为 ${mst.totalWeight}。`,
    meta: { weights, expectedMstWeight: mst.totalWeight },
  });
}

const GENERATORS_BY_CHAPTER = {
  logic: [genLogicTruthEval, genLogicNormalForm, genLogicClassification, genLogicEquivalence, ...EXTRA_GENERATORS_BY_CHAPTER.logic],
  predicate: [genPredicateFiniteDomain, genPredicateMixedQuantifier, genPredicateNegation, genPredicateBoundVars, ...EXTRA_GENERATORS_BY_CHAPTER.predicate],
  set_relation: [genSetOperations, genPowerSetRelationsCount, genRelationPropertiesQ, genRelationTransitiveClosureQ, genEquivalenceModQ, ...EXTRA_GENERATORS_BY_CHAPTER.set_relation],
  function: [genFunctionClassification, genFunctionCounting, genFunctionComposition, genFunctionInverse, ...EXTRA_GENERATORS_BY_CHAPTER.function],
  poset: [genPosetHasseEdges, genPosetLubGlb, genPosetExtremals, genPosetLatticeQ, ...EXTRA_GENERATORS_BY_CHAPTER.poset],
  graph: [genGraphHandshakingQ, genGraphEulerPlanarQ, genGraphTreeLeavesQ, genGraphCompleteBipartiteQ, genGraphKruskalMstQ, ...EXTRA_GENERATORS_BY_CHAPTER.graph],
  algebra: [...EXTRA_GENERATORS_BY_CHAPTER.algebra],
};

/**
 * Generate a single question for a given chapter ID using the supplied RNG.
 * @param {string} chapterId
 * @param {object} rng
 */
export function generateQuestionForChapter(chapterId, rng) {
  const list = GENERATORS_BY_CHAPTER[chapterId];
  if (!list || list.length === 0) throw new Error(`Unknown chapter: ${chapterId}`);
  const fn = rng.pick(list);
  return fn(rng);
}

/**
 * Generate a balanced, stem-deduplicated mock exam paper across all 7 chapters
 * (or a single focused chapter / specific question type mode).
 *
 * @param {number} [totalQuestions=21]
 * @param {number} [seed=Date.now()]
 * @param {{ chapterFilter?: string, typeFilter?: 'all'|'choice'|'judge'|'fill' }} [options]
 */
export function generateExamPaper(totalQuestions = 21, seed = Date.now(), options = {}) {
  const rng = createRng(seed);
  const { chapterFilter = 'all', typeFilter = 'all' } = options;

  const targetChapters =
    chapterFilter && chapterFilter !== 'all'
      ? CHAPTERS.filter((c) => c.id === chapterFilter)
      : CHAPTERS;

  const questions = [];
  const seenStems = new Set();
  const perChapterBase = Math.floor(totalQuestions / targetChapters.length);
  const remainder = totalQuestions % targetChapters.length;

  for (let cIdx = 0; cIdx < targetChapters.length; cIdx++) {
    const chapter = targetChapters[cIdx];
    const targetCount = perChapterBase + (cIdx < remainder ? 1 : 0);
    const generators = rng.shuffle(GENERATORS_BY_CHAPTER[chapter.id]);

    let produced = 0;
    let attempts = 0;
    let rot = 0;
    while (produced < targetCount && attempts < 180) {
      attempts++;
      const gen = rot < generators.length ? generators[rot++] : rng.pick(generators);
      const q = gen(rng);
      if (typeFilter !== 'all' && q.questionType !== typeFilter) continue;
      if (!seenStems.has(q.stem)) {
        seenStems.add(q.stem);
        questions.push(q);
        produced++;
      }
    }
  }

  const numbered = questions.map((q, idx) => ({
    ...q,
    number: idx + 1,
  }));

  const code = `DM02324-${String(seed).slice(-6)}`;
  const durationMinutes =
    numbered.length <= 8
      ? Math.max(5, numbered.length * 2)
      : numbered.length <= 14
      ? 20
      : numbered.length <= 21
      ? 35
      : 50;

  return {
    paperCode: code,
    seed,
    chapterFilter,
    typeFilter,
    totalQuestions: numbered.length,
    durationMinutes,
    generatedAt: new Date().toISOString(),
    questions: numbered,
  };
}
