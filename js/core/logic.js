/**
 * @fileoverview Pure Mathematical Engine for Propositional Logic
 * Hand-written Lexer & Recursive-Descent Parser, AST, Subformula extraction,
 * Full Truth Table evaluation, PDNF (∑m_i) / PCNF (∏M_i) derivation,
 * Formula Classification, and Dual-Formula Equivalence Checker.
 * Zero DOM dependencies.
 */

export class LogicSyntaxError extends Error {
  /**
   * @param {string} message
   * @param {number} pos - 0-based character offset in input string
   */
  constructor(message, pos) {
    super(message);
    this.name = 'LogicSyntaxError';
    this.pos = pos;
  }
}

/**
 * Tokenize a propositional formula string.
 * Supports ASCII operators (!, /\, \/, ->, <->) and Unicode aliases (¬, ~, ∧, &, ∨, |, →, ↔).
 * Constants: 0, 1. Variables: [A-Za-z][A-Za-z0-9_]*.
 *
 * @param {string} input
 * @returns {{type: string, value: string, pos: number}[]}
 */
export function tokenize(input) {
  if (typeof input !== 'string') {
    throw new LogicSyntaxError('公式必须是字符串', 0);
  }
  const tokens = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];

    // Skip whitespace
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    // Multi-character operators first
    if (input.startsWith('<->', i)) {
      tokens.push({ type: 'IFF', value: '<->', pos: i });
      i += 3;
      continue;
    }
    if (input.startsWith('->', i)) {
      tokens.push({ type: 'IMP', value: '->', pos: i });
      i += 2;
      continue;
    }
    if (input.startsWith('/\\', i)) {
      tokens.push({ type: 'AND', value: '/\\', pos: i });
      i += 2;
      continue;
    }
    if (input.startsWith('\\/', i)) {
      tokens.push({ type: 'OR', value: '\\/', pos: i });
      i += 2;
      continue;
    }

    // Single-character operators & Unicode aliases
    if (ch === '!' || ch === '¬' || ch === '~') {
      tokens.push({ type: 'NOT', value: '!', pos: i });
      i++;
      continue;
    }
    if (ch === '∧' || ch === '&') {
      tokens.push({ type: 'AND', value: '/\\', pos: i });
      i++;
      continue;
    }
    if (ch === '∨' || ch === '|') {
      tokens.push({ type: 'OR', value: '\\/', pos: i });
      i++;
      continue;
    }
    if (ch === '→') {
      tokens.push({ type: 'IMP', value: '->', pos: i });
      i++;
      continue;
    }
    if (ch === '↔') {
      tokens.push({ type: 'IFF', value: '<->', pos: i });
      i++;
      continue;
    }
    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', pos: i });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', pos: i });
      i++;
      continue;
    }
    if (ch === '0' || ch === '1') {
      tokens.push({ type: 'CONST', value: ch, pos: i });
      i++;
      continue;
    }

    // Propositional variable
    if (/[A-Za-z]/.test(ch)) {
      const start = i;
      i++;
      while (i < len && /[A-Za-z0-9_]/.test(input[i])) {
        i++;
      }
      tokens.push({ type: 'VAR', value: input.slice(start, i), pos: start });
      continue;
    }

    throw new LogicSyntaxError(`第 ${i + 1} 列出现无法识别的字符 "${ch}"`, i);
  }

  tokens.push({ type: 'EOF', value: '', pos: len });
  return tokens;
}

/**
 * Recursive-Descent Parser for Propositional Logic.
 * Grammar (lowest to highest precedence):
 *   iff   := imp ( '<->' imp )*
 *   imp   := or  ( '->' imp )?          // right-associative
 *   or    := and ( '\/' and )*
 *   and   := unary ( '/\' unary )*
 *   unary := '!' unary | primary
 *   primary := VAR | CONST | '(' iff ')'
 *
 * @param {string} input
 * @returns {object} AST node
 */
export function parseFormula(input) {
  const trimmed = (input || '').trim();
  if (!trimmed) {
    throw new LogicSyntaxError('请输入命题公式（不能为空）', 0);
  }

  const tokens = tokenize(trimmed);
  let cursor = 0;

  const peek = () => tokens[cursor];
  const consume = () => tokens[cursor++];

  function parseIff() {
    let left = parseImp();
    while (peek().type === 'IFF') {
      consume();
      const right = parseImp();
      left = { type: 'IFF', left, right };
    }
    return left;
  }

  function parseImp() {
    const left = parseOr();
    if (peek().type === 'IMP') {
      consume();
      const right = parseImp(); // right-associative: P -> Q -> R === P -> (Q -> R)
      return { type: 'IMP', left, right };
    }
    return left;
  }

  function parseOr() {
    let left = parseAnd();
    while (peek().type === 'OR') {
      consume();
      const right = parseAnd();
      left = { type: 'OR', left, right };
    }
    return left;
  }

  function parseAnd() {
    let left = parseUnary();
    while (peek().type === 'AND') {
      consume();
      const right = parseUnary();
      left = { type: 'AND', left, right };
    }
    return left;
  }

  function parseUnary() {
    if (peek().type === 'NOT') {
      consume();
      return { type: 'NOT', operand: parseUnary() };
    }
    return parsePrimary();
  }

  function parsePrimary() {
    const tok = peek();
    if (tok.type === 'VAR') {
      consume();
      return { type: 'VAR', name: tok.value };
    }
    if (tok.type === 'CONST') {
      consume();
      return { type: 'CONST', value: tok.value === '1' };
    }
    if (tok.type === 'LPAREN') {
      const openTok = consume();
      const expr = parseIff();
      if (peek().type !== 'RPAREN') {
        throw new LogicSyntaxError(
          `第 ${openTok.pos + 1} 列的左括号 "(" 缺少匹配的右括号 ")"`,
          peek().pos
        );
      }
      consume();
      return expr;
    }
    if (tok.type === 'EOF') {
      throw new LogicSyntaxError(`第 ${tok.pos + 1} 列公式不完整，缺少命题变元或子公式`, tok.pos);
    }
    throw new LogicSyntaxError(
      `第 ${tok.pos + 1} 列出现意外符号 "${tok.value}"，此处应为命题变元、"!" 或 "("`,
      tok.pos
    );
  }

  const ast = parseIff();
  if (peek().type !== 'EOF') {
    const extra = peek();
    throw new LogicSyntaxError(
      `第 ${extra.pos + 1} 列存在多余符号 "${extra.value}"（可能缺少二元联结词或右括号多余）`,
      extra.pos
    );
  }
  return ast;
}

const PRECEDENCE = {
  IFF: 1,
  IMP: 2,
  OR: 3,
  AND: 4,
  NOT: 5,
  VAR: 6,
  CONST: 6,
};

const UNICODE_OPS = {
  NOT: '¬',
  AND: '∧',
  OR: '∨',
  IMP: '→',
  IFF: '↔',
};

const ASCII_OPS = {
  NOT: '!',
  AND: '/\\',
  OR: '\\/',
  IMP: '->',
  IFF: '<->',
};

/**
 * Format an AST back into minimal-parentheses readable string.
 * @param {object} node
 * @param {'unicode'|'ascii'} [style='unicode']
 * @returns {string}
 */
export function formatAST(node, style = 'unicode') {
  const ops = style === 'ascii' ? ASCII_OPS : UNICODE_OPS;

  function render(n, parentPrec = 0, isRightChildOfSamePrec = false) {
    if (n.type === 'VAR') return n.name;
    if (n.type === 'CONST') return n.value ? '1' : '0';

    const myPrec = PRECEDENCE[n.type];
    if (n.type === 'NOT') {
      const inner = render(n.operand, myPrec, false);
      return `${ops.NOT}${inner}`;
    }

    // For right-associative IMP, left child of same precedence needs parens; right child does not.
    const leftNeedParen =
      n.type === 'IMP'
        ? PRECEDENCE[n.left.type] <= myPrec
        : PRECEDENCE[n.left.type] < myPrec;
    const rightNeedParen =
      n.type === 'IMP'
        ? PRECEDENCE[n.right.type] < myPrec
        : PRECEDENCE[n.right.type] <= myPrec;

    const lStr = leftNeedParen ? `(${render(n.left, 0)})` : render(n.left, myPrec, false);
    const rStr = rightNeedParen ? `(${render(n.right, 0)})` : render(n.right, myPrec, true);
    const body = `${lStr} ${ops[n.type]} ${rStr}`;

    if (myPrec < parentPrec || (isRightChildOfSamePrec && myPrec === parentPrec)) {
      return `(${body})`;
    }
    return body;
  }

  return render(node, 0, false);
}

/**
 * Evaluate an AST under a variable truth assignment environment.
 * @param {object} node
 * @param {Record<string, boolean>} env
 * @returns {boolean}
 */
export function evaluateAST(node, env) {
  switch (node.type) {
    case 'VAR':
      return Boolean(env[node.name]);
    case 'CONST':
      return node.value;
    case 'NOT':
      return !evaluateAST(node.operand, env);
    case 'AND':
      return evaluateAST(node.left, env) && evaluateAST(node.right, env);
    case 'OR':
      return evaluateAST(node.left, env) || evaluateAST(node.right, env);
    case 'IMP':
      return !evaluateAST(node.left, env) || evaluateAST(node.right, env);
    case 'IFF':
      return evaluateAST(node.left, env) === evaluateAST(node.right, env);
    default:
      throw new Error(`Unknown AST node type: ${node.type}`);
  }
}

/**
 * Collect distinct sorted propositional variables in an AST.
 * @param {object} node
 * @returns {string[]}
 */
export function extractVariables(node) {
  const vars = new Set();
  function walk(n) {
    if (!n) return;
    if (n.type === 'VAR') vars.add(n.name);
    else if (n.type === 'NOT') walk(n.operand);
    else if (n.left && n.right) {
      walk(n.left);
      walk(n.right);
    }
  }
  walk(node);
  return [...vars].sort((a, b) => a.localeCompare(b));
}

/**
 * Extract unique non-atomic subformulas in post-order (evaluation order).
 * Always ends with the root formula if the root is compound (or includes the root if atomic).
 * @param {object} ast
 * @returns {{label: string, ast: object}[]}
 */
export function extractSubformulas(ast) {
  const seen = new Set();
  const list = [];

  function walk(n) {
    if (n.type === 'VAR' || n.type === 'CONST') return;
    if (n.type === 'NOT') {
      walk(n.operand);
    } else {
      walk(n.left);
      walk(n.right);
    }
    const label = formatAST(n, 'unicode');
    if (!seen.has(label)) {
      seen.add(label);
      list.push({ label, ast: n });
    }
  }

  walk(ast);
  if (list.length === 0) {
    list.push({ label: formatAST(ast, 'unicode'), ast });
  }
  return list;
}

/**
 * Format minterm m_i ("1 肯定, 0 否定", literals joined by ∧).
 * @param {string[]} vars
 * @param {number} index
 * @returns {string}
 */
export function formatMinterm(vars, index) {
  if (vars.length === 0) return '1';
  const n = vars.length;
  const parts = vars.map((v, pos) => {
    const bit = (index >> (n - 1 - pos)) & 1;
    return bit === 1 ? v : `¬${v}`;
  });
  return `(${parts.join(' ∧ ')})`;
}

/**
 * Format maxterm M_i ("0 肯定, 1 否定", literals joined by ∨).
 * @param {string[]} vars
 * @param {number} index
 * @returns {string}
 */
export function formatMaxterm(vars, index) {
  if (vars.length === 0) return '0';
  const n = vars.length;
  const parts = vars.map((v, pos) => {
    const bit = (index >> (n - 1 - pos)) & 1;
    return bit === 0 ? v : `¬${v}`;
  });
  return `(${parts.join(' ∨ ')})`;
}

/**
 * Full analysis of a propositional formula:
 * AST, variables, subformulas, 2^n truth table, formula type, PDNF & PCNF.
 *
 * @param {string} formulaText
 * @param {number} [maxVars=8]
 * @returns {object}
 */
export function analyzeFormula(formulaText, maxVars = 8) {
  const ast = parseFormula(formulaText);
  const variables = extractVariables(ast);
  if (variables.length > maxVars) {
    throw new LogicSyntaxError(
      `变元数量为 ${variables.length} 个（超过上限 ${maxVars} 个，真值表行数将达 2^${variables.length}），请精简公式`,
      0
    );
  }

  const subformulas = extractSubformulas(ast);
  const n = variables.length;
  const rowCount = 1 << n;
  const rows = [];
  const trueIndices = [];
  const falseIndices = [];

  for (let idx = 0; idx < rowCount; idx++) {
    const env = {};
    const bits = [];
    for (let pos = 0; pos < n; pos++) {
      const bit = (idx >> (n - 1 - pos)) & 1;
      env[variables[pos]] = bit === 1;
      bits.push(bit);
    }

    const subValues = subformulas.map((sf) => (evaluateAST(sf.ast, env) ? 1 : 0));
    const finalValue = subValues[subValues.length - 1];

    if (finalValue === 1) trueIndices.push(idx);
    else falseIndices.push(idx);

    rows.push({
      index: idx,
      binary: n > 0 ? bits.join('') : '—',
      env,
      bits,
      subValues,
      value: finalValue,
      mintermCode: `m${idx}`,
      maxtermCode: `M${idx}`,
    });
  }

  let classification = 'satisfiable';
  let classificationLabel = '可满足式（非重言）';
  if (trueIndices.length === rowCount) {
    classification = 'tautology';
    classificationLabel = '重言式（永真式）';
  } else if (trueIndices.length === 0) {
    classification = 'contradiction';
    classificationLabel = '矛盾式（永假式）';
  }

  const pdnfTerms = trueIndices.map((i) => formatMinterm(variables, i));
  const pcnfTerms = falseIndices.map((i) => formatMaxterm(variables, i));

  const pdnf = {
    indices: trueIndices,
    shortNotation: trueIndices.length > 0 ? `∑ m(${trueIndices.join(', ')})` : '0（无成真赋值，永假）',
    symbolNotation: trueIndices.length > 0 ? trueIndices.map((i) => `m_${i}`).join(' ∨ ') : '0',
    expanded: trueIndices.length > 0 ? pdnfTerms.join(' ∨ ') : '0（永假式无主析取范式）',
    terms: trueIndices.map((i, k) => ({ index: i, code: `m_${i}`, expr: pdnfTerms[k] })),
  };

  const pcnf = {
    indices: falseIndices,
    shortNotation: falseIndices.length > 0 ? `∏ M(${falseIndices.join(', ')})` : '1（无成假赋值，永真）',
    symbolNotation: falseIndices.length > 0 ? falseIndices.map((i) => `M_${i}`).join(' ∧ ') : '1',
    expanded: falseIndices.length > 0 ? pcnfTerms.join(' ∧ ') : '1（永真式无主合取范式）',
    terms: falseIndices.map((i, k) => ({ index: i, code: `M_${i}`, expr: pcnfTerms[k] })),
  };

  return {
    raw: formulaText,
    formatted: formatAST(ast, 'unicode'),
    ast,
    variables,
    subformulas,
    rows,
    classification,
    classificationLabel,
    pdnf,
    pcnf,
  };
}

/**
 * Dual-formula logical equivalence checker (A <=> B).
 * Evaluates across the union of both formulas' variables and returns counterexamples if unequal.
 *
 * @param {string} formulaA
 * @param {string} formulaB
 * @param {number} [maxVars=8]
 * @returns {object}
 */
export function checkEquivalence(formulaA, formulaB, maxVars = 8) {
  const astA = parseFormula(formulaA);
  const astB = parseFormula(formulaB);
  const varsSet = new Set([...extractVariables(astA), ...extractVariables(astB)]);
  const variables = [...varsSet].sort((a, b) => a.localeCompare(b));

  if (variables.length > maxVars) {
    throw new LogicSyntaxError(`合并变元总数 ${variables.length} 超过上限 ${maxVars}`, 0);
  }

  const n = variables.length;
  const rowCount = 1 << n;
  const counterexamples = [];

  for (let idx = 0; idx < rowCount; idx++) {
    const env = {};
    for (let pos = 0; pos < n; pos++) {
      const bit = (idx >> (n - 1 - pos)) & 1;
      env[variables[pos]] = bit === 1;
    }
    const valA = evaluateAST(astA, env) ? 1 : 0;
    const valB = evaluateAST(astB, env) ? 1 : 0;
    if (valA !== valB) {
      counterexamples.push({ index: idx, env, valA, valB });
    }
  }

  return {
    equivalent: counterexamples.length === 0,
    variables,
    formattedA: formatAST(astA, 'unicode'),
    formattedB: formatAST(astB, 'unicode'),
    totalRows: rowCount,
    counterexamples,
  };
}
