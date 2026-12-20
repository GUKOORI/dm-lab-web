/**
 * @fileoverview Pure Mathematical Engine for Binary Relation Matrices & Closures
 * Zero DOM dependencies. Analyzes 5 relation properties with exact counterexamples,
 * and produces step-by-step animations for r(R), s(R), and Warshall's t(R).
 */

/**
 * Deep clone a boolean matrix.
 * @param {number[][]} m
 * @returns {number[][]}
 */
export function cloneMatrix(m) {
  return m.map((row) => row.slice());
}

/**
 * Default element labels: a, b, c, d, ...
 * @param {number} n
 * @returns {string[]}
 */
export function defaultLabels(n) {
  return Array.from({ length: n }, (_, i) => String.fromCharCode(97 + i));
}

/**
 * Analyze the 5 canonical properties of a binary relation represented by an n×n 0/1 matrix.
 * Returns exact counterexamples for every violated property.
 *
 * @param {number[][]} matrix
 * @param {string[]} [labels]
 * @returns {object}
 */
export function analyzeRelationProperties(matrix, labels = defaultLabels(matrix.length)) {
  const n = matrix.length;

  // 1. Reflexive: ∀i, M[i][i] === 1
  const reflexiveCounterexamples = [];
  for (let i = 0; i < n; i++) {
    if (!matrix[i][i]) {
      reflexiveCounterexamples.push({
        type: 'missing_self',
        i,
        j: i,
        cells: [[i, i]],
        missingEdges: [[i, i]],
        existingEdges: [],
        text: `缺少自环 (${labels[i]}, ${labels[i]})`,
      });
    }
  }

  // 2. Irreflexive: ∀i, M[i][i] === 0
  const irreflexiveCounterexamples = [];
  for (let i = 0; i < n; i++) {
    if (matrix[i][i]) {
      irreflexiveCounterexamples.push({
        type: 'has_self',
        i,
        j: i,
        cells: [[i, i]],
        missingEdges: [],
        existingEdges: [[i, i]],
        text: `存在自环 (${labels[i]}, ${labels[i]})`,
      });
    }
  }

  // 3. Symmetric: ∀i,j, M[i][j] === 1 => M[j][i] === 1
  const symmetricCounterexamples = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i !== j && matrix[i][j] && !matrix[j][i]) {
        symmetricCounterexamples.push({
          type: 'asymmetric_pair',
          i,
          j,
          cells: [[i, j], [j, i]],
          existingEdges: [[i, j]],
          missingEdges: [[j, i]],
          text: `有 (${labels[i]}, ${labels[j]}) 但缺 (${labels[j]}, ${labels[i]})`,
        });
      }
    }
  }

  // 4. Antisymmetric: ∀i<j, !(M[i][j] && M[j][i])
  const antisymmetricCounterexamples = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (matrix[i][j] && matrix[j][i]) {
        antisymmetricCounterexamples.push({
          type: 'bidirectional',
          i,
          j,
          cells: [[i, j], [j, i]],
          existingEdges: [[i, j], [j, i]],
          missingEdges: [],
          text: `同时存在 (${labels[i]}, ${labels[j]}) 与 (${labels[j]}, ${labels[i]}) 且 ${labels[i]}≠${labels[j]}`,
        });
      }
    }
  }

  // 5. Transitive: ∀i,j,k, (M[i][j] && M[j][k]) => M[i][k]
  const transitiveCounterexamples = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (!matrix[i][j]) continue;
      for (let k = 0; k < n; k++) {
        if (matrix[j][k] && !matrix[i][k]) {
          transitiveCounterexamples.push({
            type: 'missing_transitive',
            i,
            j,
            k,
            cells: [[i, j], [j, k], [i, k]],
            existingEdges: [[i, j], [j, k]],
            missingEdges: [[i, k]],
            text: `有 (${labels[i]},${labels[j]}) 与 (${labels[j]},${labels[k]})，缺 (${labels[i]},${labels[k]})`,
          });
        }
      }
    }
  }

  const reflexive = reflexiveCounterexamples.length === 0;
  const irreflexive = irreflexiveCounterexamples.length === 0;
  const symmetric = symmetricCounterexamples.length === 0;
  const antisymmetric = antisymmetricCounterexamples.length === 0;
  const transitive = transitiveCounterexamples.length === 0;

  return {
    reflexive: { holds: reflexive, name: '自反性', counterexamples: reflexiveCounterexamples },
    irreflexive: { holds: irreflexive, name: '反自反性', counterexamples: irreflexiveCounterexamples },
    symmetric: { holds: symmetric, name: '对称性', counterexamples: symmetricCounterexamples },
    antisymmetric: { holds: antisymmetric, name: '反对称性', counterexamples: antisymmetricCounterexamples },
    transitive: { holds: transitive, name: '传递性', counterexamples: transitiveCounterexamples },
    isEquivalence: reflexive && symmetric && transitive,
    isPartialOrder: reflexive && antisymmetric && transitive,
  };
}

/**
 * Step-by-step reflexive closure r(R) = R ∪ I_A.
 * @param {number[][]} matrix
 * @param {string[]} [labels]
 */
export function computeReflexiveClosureSteps(matrix, labels = defaultLabels(matrix.length)) {
  const n = matrix.length;
  const cur = cloneMatrix(matrix);
  const steps = [
    {
      title: '初始矩阵 M(R)',
      description: '准备求自反闭包 r(R) = R ∪ I_A，需检查主对角线元素。',
      pivot: -1,
      matrix: cloneMatrix(cur),
      addedEdges: [],
      cumulativeAdded: [],
    },
  ];

  const cumulative = [];
  for (let i = 0; i < n; i++) {
    if (!cur[i][i]) {
      cur[i][i] = 1;
      const added = [{ from: i, to: i }];
      cumulative.push({ from: i, to: i });
      steps.push({
        title: `补全自环 (${labels[i]}, ${labels[i]})`,
        description: `主对角线 M[${labels[i]}][${labels[i]}] 原为 0，置 1 并添加自环。`,
        pivot: i,
        matrix: cloneMatrix(cur),
        addedEdges: added,
        cumulativeAdded: cumulative.slice(),
      });
    }
  }

  if (steps.length === 1) {
    steps.push({
      title: '已是自反关系',
      description: '主对角线全为 1，无需新增边，r(R) = R。',
      pivot: -1,
      matrix: cloneMatrix(cur),
      addedEdges: [],
      cumulativeAdded: [],
    });
  }

  return { steps, finalMatrix: cur };
}

/**
 * Step-by-step symmetric closure s(R) = R ∪ R^{-1}.
 * @param {number[][]} matrix
 * @param {string[]} [labels]
 */
export function computeSymmetricClosureSteps(matrix, labels = defaultLabels(matrix.length)) {
  const n = matrix.length;
  const cur = cloneMatrix(matrix);
  const steps = [
    {
      title: '初始矩阵 M(R)',
      description: '准备求对称闭包 s(R) = R ∪ R⁻¹，将逐一补齐缺失的反向有向边。',
      pivot: -1,
      matrix: cloneMatrix(cur),
      addedEdges: [],
      cumulativeAdded: [],
    },
  ];

  const cumulative = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i !== j && cur[i][j] && !cur[j][i]) {
        cur[j][i] = 1;
        const added = [{ from: j, to: i, witness: [i, j] }];
        cumulative.push({ from: j, to: i });
        steps.push({
          title: `补全对称边 (${labels[j]}, ${labels[i]})`,
          description: `因 (${labels[i]}, ${labels[j]}) ∈ R 但 (${labels[j]}, ${labels[i]}) ∉ R，置 M[${labels[j]}][${labels[i]}] = 1。`,
          pivot: -1,
          matrix: cloneMatrix(cur),
          addedEdges: added,
          cumulativeAdded: cumulative.slice(),
        });
      }
    }
  }

  if (steps.length === 1) {
    steps.push({
      title: '已是对称关系',
      description: '矩阵已关于主对角线对称，无需新增边，s(R) = R。',
      pivot: -1,
      matrix: cloneMatrix(cur),
      addedEdges: [],
      cumulativeAdded: [],
    });
  }

  return { steps, finalMatrix: cur };
}

/**
 * Warshall's Algorithm for Transitive Closure t(R):
 * Produces W_0 -> W_1 -> ... -> W_n with per-step newly discovered transitive edges.
 *
 * @param {number[][]} matrix
 * @param {string[]} [labels]
 * @returns {{steps: object[], finalMatrix: number[][]}}
 */
export function computeWarshallSteps(matrix, labels = defaultLabels(matrix.length)) {
  const n = matrix.length;
  let prev = cloneMatrix(matrix);
  const cumulative = [];

  const steps = [
    {
      k: 0,
      pivot: -1,
      title: 'W_0 = M(R)（初始状态）',
      description: 'Warshall 算法启动：W_0 为原始关系矩阵，随后依次以每个顶点作为中间枢轴 k 进行传递扩展。',
      matrix: cloneMatrix(prev),
      addedEdges: [],
      cumulativeAdded: [],
    },
  ];

  for (let k = 0; k < n; k++) {
    const next = cloneMatrix(prev);
    const addedEdges = [];

    for (let i = 0; i < n; i++) {
      if (!prev[i][k]) continue;
      for (let j = 0; j < n; j++) {
        if (prev[k][j] && !prev[i][j]) {
          next[i][j] = 1;
          const edgeInfo = { from: i, to: j, via: k };
          addedEdges.push(edgeInfo);
          cumulative.push(edgeInfo);
        }
      }
    }

    const addedText =
      addedEdges.length > 0
        ? `新增 ${addedEdges.length} 条传递边：${addedEdges.map((e) => `(${labels[e.from]}→${labels[e.to]})`).join('、')}`
        : '本步未产生新的传递边';

    steps.push({
      k: k + 1,
      pivot: k,
      title: `W_${k + 1}（枢轴 k = ${labels[k]}）`,
      description: `检查所有满足 (${labels[k]} 为中间点) i→${labels[k]} 且 ${labels[k]}→j 的顶点对。${addedText}。`,
      matrix: cloneMatrix(next),
      addedEdges,
      cumulativeAdded: cumulative.slice(),
    });

    prev = next;
  }

  return { steps, finalMatrix: prev };
}

/**
 * Relation matrix presets for quick experimentation.
 * @param {string} key
 * @param {number} n
 * @returns {number[][]}
 */
export function getRelationPreset(key, n) {
  const m = Array.from({ length: n }, () => new Array(n).fill(0));
  if (key === 'empty') return m;

  if (key === 'identity') {
    for (let i = 0; i < n; i++) m[i][i] = 1;
    return m;
  }

  if (key === 'chain_cycle') {
    // Directed chain 0->1->2->...->n-1 plus one feedback edge (n-1 -> 1 if n>=3 else n-1 -> 0)
    for (let i = 0; i < n - 1; i++) m[i][i + 1] = 1;
    if (n >= 3) m[n - 1][1] = 1;
    else if (n === 2) m[1][0] = 1;
    return m;
  }

  if (key === 'equivalence') {
    // Partition into two equivalence classes: even indices and odd indices
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i % 2 === j % 2) m[i][j] = 1;
      }
    }
    return m;
  }

  if (key === 'poset') {
    // Upper triangular partial order (i <= j)
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        m[i][j] = 1;
      }
    }
    return m;
  }

  // non_transitive: exhibits counterexamples for multiple properties
  if (n >= 2) {
    m[0][0] = 1;
    m[0][1] = 1;
  }
  if (n >= 3) {
    m[1][2] = 1;
    m[2][1] = 1;
  }
  if (n >= 4) {
    m[2][3] = 1;
  }
  return m;
}
