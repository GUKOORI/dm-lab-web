#!/usr/bin/env node
/**
 * @fileoverview Stage 3 Automated Independent Mathematical Verification Suite
 * Zero external dependencies (pure Node.js ES Module).
 * Independently verifies Logic, Relation/Warshall, Poset/Hasse, Graph Algorithms,
 * and 240+ randomly generated 02324 Mock Exam questions.
 */

import assert from 'node:assert/strict';

import {
  LogicSyntaxError,
  analyzeFormula,
  checkEquivalence,
  evaluateAST,
  parseFormula,
} from '../js/core/logic.js';
import {
  analyzeRelationProperties,
  computeReflexiveClosureSteps,
  computeSymmetricClosureSteps,
  computeWarshallSteps,
} from '../js/core/relation.js';
import {
  analyzeSubset,
  buildHasseDiagram,
  checkLattice,
  computeExtremals,
  getPosetPreset,
  layoutHasse,
} from '../js/core/poset.js';
import {
  analyzeEuler,
  checkBipartite,
  checkTreeForest,
  computeComponents,
  computeHandshaking,
  getGraphPreset,
  runDijkstra,
  runKruskal,
} from '../js/core/graph.js';
import { createRng } from '../js/exam/templates.js';
import { buildWrongNotesMarkdown, generateExamPaper, gradeExam } from '../js/exam/exam-engine.js';

let totalAssertions = 0;
function check(cond, msg) {
  assert.ok(cond, msg);
  totalAssertions++;
}

function checkEqual(actual, expected, msg) {
  assert.deepStrictEqual(actual, expected, msg);
  totalAssertions++;
}

// ============================================================================
// 1. PROPOSITIONAL LOGIC VERIFICATION
// ============================================================================
function verifyLogic() {
  // Precedence & right-associativity of ->
  const rightAssoc = checkEquivalence('P -> Q -> R', 'P -> (Q -> R)');
  check(rightAssoc.equivalent, '-> must be right-associative');

  const notLeftAssoc = checkEquivalence('P -> Q -> R', '(P -> Q) -> R');
  check(!notLeftAssoc.equivalent, 'P -> Q -> R must differ from (P -> Q) -> R');
  check(notLeftAssoc.counterexamples.length > 0, 'Non-equivalent formulas must return counterexamples');

  // Verify returned counterexample actually yields different truth values
  const ce = notLeftAssoc.counterexamples[0];
  check(
    evaluateAST(parseFormula('P -> Q -> R'), ce.env) !==
      evaluateAST(parseFormula('(P -> Q) -> R'), ce.env),
    'Counterexample assignment must genuinely distinguish A and B'
  );

  // Double negation, constants, Unicode aliases
  check(checkEquivalence('!!P', 'P').equivalent, '!!P <=> P');
  check(checkEquivalence('¬(P ∧ Q)', '¬P ∨ ¬Q').equivalent, 'Unicode De Morgan law');
  check(checkEquivalence('P → Q', '!P \\/ Q').equivalent, 'Implication elimination');
  check(checkEquivalence('P ↔ Q', '(P -> Q) /\\ (Q -> P)').equivalent, 'Biconditional expansion');

  const constTrue = analyzeFormula('1 /\\ !0');
  checkEqual(constTrue.classification, 'tautology', '1 /\\ !0 is tautology');
  checkEqual(constTrue.variables.length, 0, 'Constant formula has 0 variables');

  const constFalse = analyzeFormula('0 \\/ !1');
  checkEqual(constFalse.classification, 'contradiction', '0 \\/ !1 is contradiction');

  // Syntax error rejection
  const badInputs = ['', '   ', 'P /\\', '/\\ P', '(P -> Q', 'P -> Q)', 'P Q', 'P @ Q', '()'];
  for (const bad of badInputs) {
    let threw = false;
    try {
      parseFormula(bad);
    } catch (e) {
      threw = e instanceof LogicSyntaxError;
    }
    check(threw, `Bad formula "${bad}" must throw LogicSyntaxError`);
  }

  // Independent semantic round-trip verification of PDNF and PCNF across 15 diverse formulas
  const testFormulas = [
    'P',
    '!P',
    'P /\\ Q',
    'P \\/ Q',
    'P -> Q',
    'P <-> Q',
    '(P -> Q) /\\ (Q -> R) -> (P -> R)',
    '(P -> Q) /\\ P /\\ !Q',
    '(P \\/ Q) /\\ (!P \\/ R)',
    '!(P /\\ Q) <-> (!P \\/ !Q)',
    'P -> (Q -> R)',
    '(P <-> Q) -> (R \\/ !P)',
    '(!P /\\ Q) \\/ (P /\\ !R)',
    '(A \\/ B) /\\ (C -> D)',
    '((P -> Q) -> P) -> P', // Peirce's law (tautology)
  ];

  for (const f of testFormulas) {
    const res = analyzeFormula(f);
    // Round-trip formatted formula must preserve exact semantics
    check(checkEquivalence(f, res.formatted).equivalent, `formatAST round-trip preserves semantics for ${f}`);
    const totalRows = 1 << res.variables.length;
    checkEqual(res.rows.length, totalRows, `Row count 2^n for ${f}`);

    // Disjoint partition of indices
    const union = new Set([...res.pdnf.indices, ...res.pcnf.indices]);
    checkEqual(union.size, totalRows, `PDNF ∪ PCNF covers all rows for ${f}`);
    checkEqual(
      res.pdnf.indices.length + res.pcnf.indices.length,
      totalRows,
      `PDNF ∩ PCNF = ∅ for ${f}`
    );

    // Round-trip re-parse PDNF and prove equivalence to original formula
    if (res.pdnf.indices.length > 0) {
      const eqPdnf = checkEquivalence(f, res.pdnf.expanded);
      check(eqPdnf.equivalent, `PDNF of "${f}" must be logically equivalent to original`);
    } else {
      checkEqual(res.classification, 'contradiction', `Empty PDNF only for contradiction: ${f}`);
    }

    // Round-trip re-parse PCNF and prove equivalence to original formula
    if (res.pcnf.indices.length > 0) {
      const eqPcnf = checkEquivalence(f, res.pcnf.expanded);
      check(eqPcnf.equivalent, `PCNF of "${f}" must be logically equivalent to original`);
    } else {
      checkEqual(res.classification, 'tautology', `Empty PCNF only for tautology: ${f}`);
    }
  }
  console.log('✓ Module 3 (Propositional Logic, Truth Table, PDNF/PCNF, Equivalence) verified');
}

// ============================================================================
// 2. BINARY RELATION & WARSHALL VERIFICATION
// ============================================================================
function bfsTransitiveClosureOracle(matrix) {
  const n = matrix.length;
  const reach = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let start = 0; start < n; start++) {
    const visited = new Array(n).fill(false);
    const q = [];
    for (let v = 0; v < n; v++) {
      if (matrix[start][v]) {
        visited[v] = true;
        reach[start][v] = 1;
        q.push(v);
      }
    }
    while (q.length > 0) {
      const u = q.shift();
      for (let v = 0; v < n; v++) {
        if (matrix[u][v] && !visited[v]) {
          visited[v] = true;
          reach[start][v] = 1;
          q.push(v);
        }
      }
    }
  }
  return reach;
}

function verifyRelations() {
  const rng = createRng(202602324);

  // Edge cases: 0x0, 1x1 zero, 1x1 one
  checkEqual(computeWarshallSteps([]).finalMatrix, [], '0x0 Warshall');
  checkEqual(computeWarshallSteps([[0]]).finalMatrix, [[0]], '1x1 zero Warshall');
  checkEqual(computeWarshallSteps([[1]]).finalMatrix, [[1]], '1x1 one Warshall');

  // 50 random n×n matrices (n=2..8)
  for (let trial = 0; trial < 50; trial++) {
    const n = rng.int(2, 8);
    const prob = rng.pick([0.15, 0.3, 0.5]);
    const mat = Array.from({ length: n }, () =>
      Array.from({ length: n }, () => (rng.next() < prob ? 1 : 0))
    );

    // Verify Warshall against independent BFS reachability oracle
    const warshall = computeWarshallSteps(mat);
    const oracle = bfsTransitiveClosureOracle(mat);
    checkEqual(warshall.finalMatrix, oracle, `Warshall matches BFS oracle (trial ${trial}, n=${n})`);
    checkEqual(warshall.steps.length, n + 1, 'Warshall produces W_0..W_n');
    checkEqual(warshall.steps[0].matrix, mat, 'W_0 === M');

    // Verify step-by-step diff accuracy
    for (let s = 1; s < warshall.steps.length; s++) {
      const prevM = warshall.steps[s - 1].matrix;
      const curM = warshall.steps[s].matrix;
      const expectedAdded = [];
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          check(curM[i][j] >= prevM[i][j], 'Warshall matrix is monotonically non-decreasing');
          if (!prevM[i][j] && curM[i][j]) expectedAdded.push(`${i}->${j}`);
        }
      }
      const actualAdded = warshall.steps[s].addedEdges.map((e) => `${e.from}->${e.to}`);
      checkEqual(actualAdded.sort(), expectedAdded.sort(), `Step ${s} addedEdges matches exact matrix diff`);
    }

    // Verify closures satisfy their target properties
    const rClose = computeReflexiveClosureSteps(mat).finalMatrix;
    check(analyzeRelationProperties(rClose).reflexive.holds, 'r(R) must be reflexive');

    const sClose = computeSymmetricClosureSteps(mat).finalMatrix;
    check(analyzeRelationProperties(sClose).symmetric.holds, 's(R) must be symmetric');

    check(analyzeRelationProperties(warshall.finalMatrix).transitive.holds, 't(R) must be transitive');

    // Verify all reported counterexamples actually violate their property
    const props = analyzeRelationProperties(mat);
    for (const ce of props.reflexive.counterexamples) checkEqual(mat[ce.i][ce.i], 0, 'Reflexive CE valid');
    for (const ce of props.irreflexive.counterexamples) checkEqual(mat[ce.i][ce.i], 1, 'Irreflexive CE valid');
    for (const ce of props.symmetric.counterexamples) {
      check(mat[ce.i][ce.j] === 1 && mat[ce.j][ce.i] === 0, 'Symmetric CE valid');
    }
    for (const ce of props.antisymmetric.counterexamples) {
      check(ce.i !== ce.j && mat[ce.i][ce.j] === 1 && mat[ce.j][ce.i] === 1, 'Antisymmetric CE valid');
    }
    for (const ce of props.transitive.counterexamples) {
      check(mat[ce.i][ce.j] === 1 && mat[ce.j][ce.k] === 1 && mat[ce.i][ce.k] === 0, 'Transitive CE valid');
    }
  }
  console.log('✓ Module 2 (Relation Properties, Counterexamples, r(R), s(R), Warshall t(R)) verified');
}

// ============================================================================
// 3. POSET & HASSE DIAGRAM VERIFICATION
// ============================================================================
function verifyPosets() {
  // Cycle rejection
  const cyc2 = buildHasseDiagram(
    [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }],
    [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }]
  );
  check(!cyc2.valid, '2-cycle violates antisymmetry');

  const cyc3 = buildHasseDiagram(
    [{ id: 'a', label: 'a' }, { id: 'b', label: 'b' }, { id: 'c', label: 'c' }],
    [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }, { from: 'c', to: 'a' }]
  );
  check(!cyc3.valid, '3-cycle violates antisymmetry');

  // Empty & single-element posets
  const emptyH = buildHasseDiagram([], []);
  check(emptyH.valid, 'Empty poset handled without crash');
  check(!checkLattice([], []).isLattice, 'Empty set is not a lattice');

  const singleH = buildHasseDiagram([{ id: 'x', label: 'x' }], []);
  check(singleH.valid, 'Single-node poset valid');
  check(checkLattice([{ id: 'x', label: 'x' }], singleH.closureMatrix).isLattice, 'Singleton is a trivial lattice');

  // Check all presets for exact transitive reduction & lattice classification
  const presetExpectations = [
    ['d12', true, 7],
    ['d24', true, 10],
    ['power3', true, 12],
    ['diamond', true, 6],
    ['pentagon', true, 5],
    ['nonlattice_bowtie', false, 4],
    ['nonlattice_fork', false, 4],
  ];

  for (const [key, expectedLattice, expectedCoverCount] of presetExpectations) {
    const preset = getPosetPreset(key);
    const hasse = buildHasseDiagram(preset.nodes, preset.edges);
    check(hasse.valid, `Preset ${key} must be a valid poset`);
    checkEqual(hasse.coverEdges.length, expectedCoverCount, `Preset ${key} cover edge count`);

    // Theorem 1: Re-taking closure of coverEdges must reproduce exact closureMatrix
    const recomputed = buildHasseDiagram(preset.nodes, hasse.coverEdges);
    checkEqual(recomputed.closureMatrix, hasse.closureMatrix, `${key} cover edges preserve closure`);

    // Theorem 2: Minimality - removing ANY single cover edge strictly shrinks closure
    for (let idx = 0; idx < hasse.coverEdges.length; idx++) {
      const minusOne = hasse.coverEdges.filter((_, i) => i !== idx);
      const shrunk = buildHasseDiagram(preset.nodes, minusOne);
      const identical = JSON.stringify(shrunk.closureMatrix) === JSON.stringify(hasse.closureMatrix);
      check(!identical, `${key} cover edge #${idx} is strictly necessary (minimal Hasse reduction)`);
    }

    // Theorem 3: Bottom-up layout (level u < level v => y(u) > y(v))
    const pos = layoutHasse(preset.nodes, hasse, 800, 520);
    for (const e of hasse.coverEdges) {
      check(hasse.levels.get(e.from) < hasse.levels.get(e.to), `${key} topological level increases along cover edge`);
      check(pos.get(e.from).y > pos.get(e.to).y, `${key} bottom-up layout places smaller element lower on screen`);
    }

    // Lattice classification
    const lat = checkLattice(preset.nodes, hasse.closureMatrix);
    checkEqual(lat.isLattice, expectedLattice, `${key} lattice classification`);
    if (!lat.isLattice) {
      const pairRes = analyzeSubset(preset.nodes, hasse.closureMatrix, lat.counterexample.pairIds);
      check(pairRes.lub === null || pairRes.glb === null, `${key} non-lattice counterexample verified`);
    }
  }

  // Independent lcm/gcd check on D24 for ALL pairs of divisors
  const d24 = getPosetPreset('d24');
  const h24 = buildHasseDiagram(d24.nodes, d24.edges);
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const lcm = (a, b) => (a / gcd(a, b)) * b;
  const divs24 = [1, 2, 3, 4, 6, 8, 12, 24];
  for (const a of divs24) {
    for (const b of divs24) {
      const sub = analyzeSubset(d24.nodes, h24.closureMatrix, [`n${a}`, `n${b}`]);
      checkEqual(sub.lub, `n${lcm(a, b)}`, `D24 LUB(${a},${b}) === lcm`);
      checkEqual(sub.glb, `n${gcd(a, b)}`, `D24 GLB(${a},${b}) === gcd`);
    }
  }

  // Independent bitwise OR/AND check on P({a,b,c})
  const p3 = getPosetPreset('power3');
  const hp3 = buildHasseDiagram(p3.nodes, p3.edges);
  for (let m1 = 0; m1 < 8; m1++) {
    for (let m2 = 0; m2 < 8; m2++) {
      const sub = analyzeSubset(p3.nodes, hp3.closureMatrix, [`s${m1}`, `s${m2}`]);
      checkEqual(sub.lub, `s${m1 | m2}`, `P3 LUB(${m1},${m2}) === union`);
      checkEqual(sub.glb, `s${m1 & m2}`, `P3 GLB(${m1},${m2}) === intersection`);
    }
  }

  console.log('✓ Module 1 (Posets, Hasse Reduction, Layering, LUB/GLB, Lattice) verified');
}

// ============================================================================
// 4. GRAPH THEORY ALGORITHMS VERIFICATION
// ============================================================================
function bellmanFordOracle(graph, sourceId) {
  const dist = new Map(graph.nodes.map((n) => [n.id, Infinity]));
  dist.set(sourceId, 0);
  const directedEdges = [];
  for (const e of graph.edges) {
    directedEdges.push({ from: e.from, to: e.to, weight: e.weight });
    if (!graph.directed && e.from !== e.to) {
      directedEdges.push({ from: e.to, to: e.from, weight: e.weight });
    }
  }
  for (let iter = 0; iter < graph.nodes.length - 1; iter++) {
    for (const e of directedEdges) {
      const du = dist.get(e.from);
      if (du !== Infinity && du + e.weight < dist.get(e.to)) {
        dist.set(e.to, du + e.weight);
      }
    }
  }
  return dist;
}

function primForestOracle(graph) {
  // Computes exact MSF total weight independently via Prim's algorithm over every component
  const adj = new Map(graph.nodes.map((n) => [n.id, []]));
  for (const e of graph.edges) {
    if (e.from === e.to) continue;
    adj.get(e.from).push({ to: e.to, weight: e.weight });
    adj.get(e.to).push({ to: e.from, weight: e.weight });
  }
  const visited = new Set();
  let total = 0;
  let edgeCount = 0;

  for (const start of graph.nodes) {
    if (visited.has(start.id)) continue;
    visited.add(start.id);
    while (true) {
      let bestW = Infinity;
      let bestTo = null;
      for (const u of visited) {
        for (const nb of adj.get(u)) {
          if (!visited.has(nb.to) && nb.weight < bestW) {
            bestW = nb.weight;
            bestTo = nb.to;
          }
        }
      }
      if (bestTo === null) break;
      visited.add(bestTo);
      total += bestW;
      edgeCount++;
    }
  }
  return { total, edgeCount };
}

function verifyGraphs() {
  const rng = createRng(998244353);

  // Edge cases: empty graph, singleton, self-loop
  const emptyG = { directed: false, nodes: [], edges: [] };
  check(computeHandshaking(emptyG).holds, 'Empty graph handshaking holds');
  check(checkTreeForest(emptyG).isForest, 'Empty graph is forest');
  check(!checkTreeForest(emptyG).isTree, 'Empty graph is not non-empty tree');

  const selfLoopG = {
    directed: false,
    nodes: [{ id: 'A', label: 'A', x: 0, y: 0 }],
    edges: [{ id: 'e1', from: 'A', to: 'A', weight: 2 }],
  };
  const slHs = computeHandshaking(selfLoopG);
  checkEqual(slHs.totalDegree, 2, 'Self-loop adds 2 to undirected degree');
  check(slHs.holds, 'Self-loop satisfies handshaking lemma');
  check(!checkBipartite(selfLoopG).isBipartite, 'Self-loop graph is not bipartite');
  check(!checkTreeForest(selfLoopG).isForest, 'Self-loop graph has cycle');

  // Verify presets
  const eulerC = analyzeEuler(getGraphPreset('euler_circuit'));
  checkEqual(eulerC.kind, 'circuit', 'euler_circuit has Eulerian circuit');
  checkEqual(eulerC.trailEdges.length, 10, 'Eulerian circuit visits all 10 edges');
  checkEqual(eulerC.trailNodes[0], eulerC.trailNodes[eulerC.trailNodes.length - 1], 'Eulerian circuit closes');

  const eulerP = analyzeEuler(getGraphPreset('euler_path'));
  checkEqual(eulerP.kind, 'path', 'euler_path has Eulerian path');
  checkEqual(eulerP.trailEdges.length, 8, 'Eulerian path visits all 8 edges');

  // Verify trail edge continuity for euler_path
  const epGraph = getGraphPreset('euler_path');
  const epEdgeMap = new Map(epGraph.edges.map((e) => [e.id, e]));
  checkEqual(new Set(eulerP.trailEdges).size, epGraph.edges.length, 'All edges distinct in Euler trail');
  for (let i = 0; i < eulerP.trailEdges.length; i++) {
    const e = epEdgeMap.get(eulerP.trailEdges[i]);
    const u = eulerP.trailNodes[i];
    const v = eulerP.trailNodes[i + 1];
    check((e.from === u && e.to === v) || (e.from === v && e.to === u), 'Consecutive Euler trail edge matches endpoints');
  }

  const bipK33 = checkBipartite(getGraphPreset('bipartite_k33'));
  check(bipK33.isBipartite, 'K3,3 is bipartite');
  for (const e of getGraphPreset('bipartite_k33').edges) {
    check(bipK33.colors.get(e.from) !== bipK33.colors.get(e.to), 'K3,3 endpoints have opposite colors');
  }

  const oddC5 = checkBipartite(getGraphPreset('odd_cycle'));
  check(!oddC5.isBipartite, 'C5 is not bipartite');
  check(oddC5.oddCycleNodes.length % 2 === 1, 'C5 witness cycle has odd length');

  check(checkTreeForest(getGraphPreset('tree')).isTree, 'tree preset is tree');
  const fRes = checkTreeForest(getGraphPreset('forest'));
  check(!fRes.isTree && fRes.isForest && fRes.componentCount === 2, 'forest preset is 2-component forest');

  // Negative weight rejection for Dijkstra
  const negG = {
    directed: true,
    nodes: [{ id: 'A', label: 'A', x: 0, y: 0 }, { id: 'B', label: 'B', x: 0, y: 0 }],
    edges: [{ id: 'e1', from: 'A', to: 'B', weight: -3 }],
  };
  check(!runDijkstra(negG, 'A').valid, 'Dijkstra rejects negative edge weights');

  // 25 Random Graphs: Handshaking + Dijkstra vs Bellman-Ford + Kruskal vs Prim
  for (let trial = 0; trial < 25; trial++) {
    const directed = trial % 2 === 1;
    const n = rng.int(3, 8);
    const nodes = Array.from({ length: n }, (_, i) => ({ id: `v${i}`, label: `v${i}`, x: 0, y: 0 }));
    const edges = [];
    let eid = 1;
    for (let i = 0; i < n; i++) {
      for (let j = directed ? 0 : i; j < n; j++) {
        if (rng.next() < 0.38) {
          edges.push({ id: `e${eid++}`, from: `v${i}`, to: `v${j}`, weight: rng.int(1, 20) });
        }
      }
    }
    const g = { directed, nodes, edges };

    // Handshaking Lemma
    check(computeHandshaking(g).holds, `Random graph #${trial} satisfies handshaking lemma`);

    // Dijkstra vs Bellman-Ford
    const dij = runDijkstra(g, 'v0');
    const bf = bellmanFordOracle(g, 'v0');
    check(dij.valid, `Dijkstra succeeds on non-negative random graph #${trial}`);
    for (const nd of nodes) {
      checkEqual(dij.distances.get(nd.id), bf.get(nd.id), `Dijkstra === Bellman-Ford for ${nd.id} (trial ${trial})`);
    }

    // Kruskal vs Prim (undirected)
    if (!directed) {
      const kr = runKruskal(g);
      const pr = primForestOracle(g);
      const comp = computeComponents(g);
      check(kr.valid, `Kruskal valid on undirected random graph #${trial}`);
      checkEqual(kr.totalWeight, pr.total, `Kruskal totalWeight === Prim oracle (trial ${trial})`);
      checkEqual(kr.mstEdges.length, n - comp.count, `Kruskal edge count === |V| - c (trial ${trial})`);
    }

    // Bipartite verification
    const bip = checkBipartite(g);
    if (bip.isBipartite) {
      for (const e of edges) {
        check(bip.colors.get(e.from) !== bip.colors.get(e.to), `Bipartite coloring valid on random graph #${trial}`);
      }
    } else {
      check(bip.oddCycleNodes.length % 2 === 1, `Non-bipartite witness has odd length (trial ${trial})`);
    }
  }

  console.log('✓ Module 4 (Handshaking, Components, Euler, Bipartite, Tree/Forest, Dijkstra, Kruskal) verified');
}

// ============================================================================
// 5. 240+ RANDOM MOCK EXAM QUESTIONS INDEPENDENT VERIFICATION
// ============================================================================
function independentVerifyExamQuestion(q) {
  // Structural checks
  checkEqual(q.options.length, 4, `Q#${q.number} (${q.templateId}) has 4 options`);
  checkEqual(new Set(q.options).size, 4, `Q#${q.number} (${q.templateId}) options are strictly distinct`);
  for (const opt of q.options) {
    check(!opt.includes('(变体'), `Q#${q.number} (${q.templateId}) must not use fallback distractor: ${opt}`);
  }
  check(q.answerIndex >= 0 && q.answerIndex < 4, `Q#${q.number} valid answerIndex`);
  checkEqual(q.options[q.answerIndex], q.correctText, `Q#${q.number} answerIndex points to correctText`);
  check(q.stem.length > 10 && q.explanation.length > 10, `Q#${q.number} has stem and explanation`);

  const m = q.meta;
  switch (q.templateId) {
    case 'logic_truth_eval': {
      const val = evaluateAST(parseFormula(m.raw), m.env) ? 1 : 0;
      let trueCnt = 0;
      for (let mask = 0; mask < 8; mask++) {
        const e = { P: Boolean((mask >> 2) & 1), Q: Boolean((mask >> 1) & 1), R: Boolean(mask & 1) };
        if (evaluateAST(parseFormula(m.raw), e)) trueCnt++;
      }
      checkEqual(val, m.expectedVal, 'logic_truth_eval val');
      checkEqual(trueCnt, m.expectedTrueCount, 'logic_truth_eval trueCount');
      break;
    }
    case 'logic_normal_form': {
      const ast = parseFormula(m.raw);
      const idxs = [];
      for (let i = 0; i < 4; i++) {
        const v = evaluateAST(ast, { P: Boolean((i >> 1) & 1), Q: Boolean(i & 1) });
        if ((m.askPDNF && v) || (!m.askPDNF && !v)) idxs.push(i);
      }
      checkEqual(idxs, m.expectedIndices, 'logic_normal_form indices');
      break;
    }
    case 'logic_classification': {
      const res = analyzeFormula(m.raw);
      checkEqual(res.classification, m.expectedClassification, 'logic_classification');
      break;
    }
    case 'logic_equivalence': {
      check(checkEquivalence(m.base, m.eq).equivalent, 'logic_equivalence correct option is truly equivalent');
      for (const wrong of m.nonEq) {
        check(!checkEquivalence(m.base, wrong).equivalent, 'logic_equivalence distractor is truly non-equivalent');
      }
      break;
    }
    case 'pred_finite_domain': {
      const P = (x) => x > m.threshold;
      const Q = (x) => x % m.modK === 0;
      const evalLabel = (lbl) => {
        if (lbl === '∀x (P(x) → Q(x))') return m.domain.every((x) => !P(x) || Q(x)) ? 1 : 0;
        if (lbl === '∃x (P(x) ∧ Q(x))') return m.domain.some((x) => P(x) && Q(x)) ? 1 : 0;
        if (lbl === '∀x (P(x) ∨ Q(x))') return m.domain.every((x) => P(x) || Q(x)) ? 1 : 0;
        if (lbl === '∃x (¬P(x) ∧ Q(x))') return m.domain.some((x) => !P(x) && Q(x)) ? 1 : 0;
        throw new Error(`Unexpected pred label: ${lbl}`);
      };
      checkEqual(m.pickedLabels.map(evalLabel), m.expected, 'pred_finite_domain truth values');
      break;
    }
    case 'pred_mixed_quantifier': {
      const fn =
        m.mode === 'eq_sum'
          ? (x, y) => x + y === m.targetSum
          : m.mode === 'leq'
          ? (x, y) => x <= y
          : (x, y) => x < y;
      const f1 = m.domain.every((x) => m.domain.some((y) => fn(x, y))) ? 1 : 0;
      const f2 = m.domain.some((y) => m.domain.every((x) => fn(x, y))) ? 1 : 0;
      checkEqual([f1, f2], m.expected, 'pred_mixed_quantifier');
      break;
    }
    case 'pred_negation':
    case 'pred_bound_vars': {
      check(q.correctText === m.expected, `${q.templateId} matches expected`);
      break;
    }
    case 'set_sym_diff': {
      const sA = new Set(m.A);
      const sB = new Set(m.B);
      const all = [...new Set([...m.A, ...m.B])].sort((a, b) => a - b);
      const sym = all.filter((x) => sA.has(x) !== sB.has(x));
      checkEqual(sym, m.expected, 'set_sym_diff');
      break;
    }
    case 'set_cardinality_rel_count': {
      checkEqual(2 ** m.a, m.expectedPower, 'power set size');
      checkEqual(2 ** (m.a * m.b), m.expectedRelCount, 'relation count');
      break;
    }
    case 'rel_special_counts': {
      checkEqual(2 ** (m.n * m.n - m.n), m.expectedRefl, 'reflexive relation count');
      checkEqual(2 ** ((m.n * (m.n + 1)) / 2), m.expectedSym, 'symmetric relation count');
      break;
    }
    case 'rel_properties': {
      const p = analyzeRelationProperties(m.matrix);
      const summary =
        `${p.reflexive.holds ? '自反' : p.irreflexive.holds ? '反自反' : '非自反非反自反'}、` +
        `${p.symmetric.holds ? '对称' : ''}${p.symmetric.holds && p.antisymmetric.holds ? '且' : ''}${p.antisymmetric.holds ? '反对称' : !p.symmetric.holds ? '非对称非反对称' : ''}、` +
        `${p.transitive.holds ? '传递' : '非传递'}`;
      checkEqual(summary, m.expectedSummary, 'rel_properties');
      break;
    }
    case 'rel_warshall_count': {
      const oracle = bfsTransitiveClosureOracle(m.matrix);
      const orig = m.matrix.flat().reduce((s, v) => s + v, 0);
      const fin = oracle.flat().reduce((s, v) => s + v, 0);
      checkEqual(fin, m.expectedFinalCount, 'rel_warshall_count final');
      checkEqual(fin - orig, m.expectedAddedCount, 'rel_warshall_count added');
      break;
    }
    case 'rel_equiv_mod': {
      const cls = [];
      for (let x = 1; x <= m.n; x++) {
        if ((x - m.target) % m.m === 0) cls.push(x);
      }
      checkEqual(cls, m.expectedClass, 'rel_equiv_mod');
      break;
    }
    case 'func_classify': {
      const imgSet = new Set(m.mapping.map(([, y]) => y));
      const inj = imgSet.size === m.A.length;
      const surj = imgSet.size === m.B.length;
      const label =
        inj && surj
          ? '双射（既单射又满射）'
          : inj
          ? '单射但非满射'
          : surj
          ? '满射但非单射'
          : '既非单射也非满射';
      checkEqual(label, m.expected, 'func_classify');
      break;
    }
    case 'func_counting': {
      let p = 1;
      for (let i = 0; i < m.a; i++) p *= m.b - i;
      checkEqual(m.b ** m.a, m.expectedTotal, 'func_counting total');
      checkEqual(p, m.expectedInj, 'func_counting injections');
      break;
    }
    case 'func_composition': {
      const fx = m.k1 * m.x0 + m.b1;
      const gfx = m.k2 * fx * fx + m.b2;
      checkEqual(gfx, m.expected, 'func_composition');
      break;
    }
    case 'func_inverse': {
      checkEqual(m.k * m.expected + m.b, m.yVal, 'func_inverse f(f^-1(y)) === y');
      break;
    }
    case 'poset_hasse_edges': {
      // Independent prime-ratio covering edge count in D_n
      const divs = [];
      for (let d = 1; d <= m.n; d++) if (m.n % d === 0) divs.push(d);
      const isPrime = (k) => {
        if (k < 2) return false;
        for (let i = 2; i * i <= k; i++) if (k % i === 0) return false;
        return true;
      };
      let cover = 0;
      for (const a of divs) {
        for (const b of divs) {
          if (b > a && b % a === 0 && isPrime(b / a)) cover++;
        }
      }
      checkEqual(cover, m.expectedCoverEdges, 'poset_hasse_edges prime-ratio count');
      break;
    }
    case 'poset_lub_glb': {
      const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
      const lcm = (a, b) => (a / gcd(a, b)) * b;
      checkEqual(lcm(m.pair[0], m.pair[1]), m.expectedLub, 'poset_lub_glb lcm');
      checkEqual(gcd(m.pair[0], m.pair[1]), m.expectedGlb, 'poset_lub_glb gcd');
      break;
    }
    case 'poset_extremals': {
      const mins = m.elems.filter((x) => !m.elems.some((y) => y !== x && x % y === 0)).map(String);
      const maxs = m.elems.filter((x) => !m.elems.some((y) => y !== x && y % x === 0)).map(String);
      const greatest = m.elems.find((x) => m.elems.every((y) => x % y === 0));
      const least = m.elems.find((x) => m.elems.every((y) => y % x === 0));
      checkEqual(mins, m.expectedMins, 'poset_extremals mins');
      checkEqual(maxs, m.expectedMaxs, 'poset_extremals maxs');
      checkEqual(greatest ? String(greatest) : '无', m.expectedGreatest, 'poset_extremals greatest');
      checkEqual(least ? String(least) : '无', m.expectedLeast, 'poset_extremals least');
      break;
    }
    case 'poset_lattice': {
      const h = buildHasseDiagram(m.nodes, m.edges);
      const lat = checkLattice(m.nodes, h.closureMatrix);
      checkEqual(lat.isLattice, m.expectedIsLattice, 'poset_lattice');
      break;
    }
    case 'graph_handshaking': {
      const sumDeg = m.evenN3 * 3 + m.n2 * 2 + m.n4 * 4;
      checkEqual(sumDeg % 2, 0, 'graph_handshaking even degree sum');
      checkEqual(sumDeg / 2, m.expectedEdges, 'graph_handshaking |E|');
      break;
    }
    case 'graph_planar_euler': {
      checkEqual(m.v - m.e + m.expectedFaces, 2, 'graph_planar_euler v - e + r = 2');
      break;
    }
    case 'graph_tree_leaves': {
      const totalV = m.expectedLeaves + m.n2 + m.n3 + m.n4;
      const sumDeg = m.expectedLeaves * 1 + m.n2 * 2 + m.n3 * 3 + m.n4 * 4;
      checkEqual(sumDeg, 2 * (totalV - 1), 'graph_tree_leaves handshake === 2(|V|-1)');
      break;
    }
    case 'graph_kmn': {
      checkEqual(m.m * m.n, m.expectedEdges, 'graph_kmn edge count');
      const oddVerts = (m.n % 2 === 1 ? m.m : 0) + (m.m % 2 === 1 ? m.n : 0);
      const euler = oddVerts === 0 ? '存在欧拉回路' : oddVerts === 2 ? '仅存在欧拉通路' : '既无欧拉回路也无欧拉通路';
      checkEqual(euler, m.expectedEuler, 'graph_kmn Eulerian property');
      break;
    }
    case 'graph_kruskal_mst': {
      const g = {
        directed: false,
        nodes: ['A', 'B', 'C', 'D'].map((id) => ({ id, label: id, x: 0, y: 0 })),
        edges: m.weights.map(([from, to, weight], idx) => ({ id: `e${idx}`, from, to, weight })),
      };
      const prim = primForestOracle(g);
      checkEqual(prim.total, m.expectedMstWeight, 'graph_kruskal_mst matches Prim oracle');
      break;
    }
    default:
      throw new Error(`Unhandled templateId in verifier: ${q.templateId}`);
  }
}

function verifyMockExams() {
  const numPapers = 10;
  const questionsPerPaper = 24;
  let totalQ = 0;
  const templateCoverage = new Set();

  for (let p = 0; p < numPapers; p++) {
    const paper = generateExamPaper(questionsPerPaper, 100001 + p * 7919);
    checkEqual(paper.questions.length, questionsPerPaper, `Paper #${p + 1} has ${questionsPerPaper} questions`);

    // Check stem uniqueness within each paper
    const stems = new Set(paper.questions.map((q) => q.stem));
    checkEqual(stems.size, paper.questions.length, `Paper #${p + 1} has zero duplicate stems`);

    for (const q of paper.questions) {
      independentVerifyExamQuestion(q);
      templateCoverage.add(q.templateId);
      totalQ++;
    }

    // Verify grading & Markdown export on first paper
    if (p === 0) {
      const answers = {};
      paper.questions.forEach((q, idx) => {
        answers[q.number] = idx % 3 === 0 ? (q.answerIndex + 1) % 4 : q.answerIndex;
      });
      const grade = gradeExam(paper, answers);
      checkEqual(grade.correctCount + grade.wrongCount, paper.totalQuestions, 'Grade sum matches total');
      const md = buildWrongNotesMarkdown(grade);
      check(md.includes('# 离散数学 (02324) 模拟考错题本'), 'Wrong notes Markdown header present');
      check(md.includes(paper.paperCode), 'Wrong notes Markdown contains paperCode');
    }
  }

  console.log(
    `✓ Module 5 (${totalQ} randomly generated 02324 exam questions across ${templateCoverage.size} templates) 100% independently verified`
  );
}

// ============================================================================
// RUN ALL VERIFICATIONS
// ============================================================================
console.log('=== DM-Lab Web Automated Mathematical Verification Suite ===');
verifyLogic();
verifyRelations();
verifyPosets();
verifyGraphs();
verifyMockExams();
console.log(`\nALL CHECKS PASSED: ${totalAssertions} mathematical assertions succeeded (100% PASS).`);
