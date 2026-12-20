/**
 * @fileoverview High-Frequency 02324 Discrete Math Formula & Theorem Cheatsheet Data
 * Structured by chapter for instant mobile search, collapsible browsing, and quick exam review.
 * Zero DOM dependencies.
 */

export const CHEATSHEET_SECTIONS = [
  {
    id: 'cs-logic-equiv',
    chapter: '命题逻辑',
    title: '必背 16 组等值公式与主范式口诀',
    keywords: '命题逻辑 等值演算 德摩根 蕴含 吸收律 分配律 主析取 主合取 PDNF PCNF 极小项 极大项',
    items: [
      { name: '双重否定律', expr: '¬¬P ⇔ P' },
      { name: '幂等律', expr: 'P ∧ P ⇔ P；P ∨ P ⇔ P' },
      { name: '交换 / 结合律', expr: '∧、∨、↔ 均满足交换律与结合律（注意：→ 不满足交换与结合律！）' },
      { name: '分配律', expr: 'P ∧ (Q ∨ R) ⇔ (P ∧ Q) ∨ (P ∧ R)；P ∨ (Q ∧ R) ⇔ (P ∨ Q) ∧ (P ∨ R)' },
      { name: '德摩根律 (必考)', expr: '¬(P ∧ Q) ⇔ ¬P ∨ ¬Q；¬(P ∨ Q) ⇔ ¬P ∧ ¬Q' },
      { name: '吸收律', expr: 'P ∧ (P ∨ Q) ⇔ P；P ∨ (P ∧ Q) ⇔ P' },
      { name: '蕴含等值式 (核心)', expr: 'P → Q ⇔ ¬P ∨ Q；¬(P → Q) ⇔ P ∧ ¬Q' },
      { name: '逆否等值式', expr: 'P → Q ⇔ ¬Q → ¬P（原命题与逆否等价，与逆命题/否命题不等价）' },
      { name: '输出律', expr: 'P → (Q → R) ⇔ (P ∧ Q) → R' },
      { name: '等价等值式', expr: 'P ↔ Q ⇔ (P → Q) ∧ (Q → P) ⇔ (P ∧ Q) ∨ (¬P ∧ ¬Q)' },
      { name: '主范式编码口诀', expr: '极小项 m_i（PDNF，取真值 1 行）：1 肯定 0 否定，内合外析；极大项 M_i（PCNF，取真值 0 行）：0 肯定 1 否定，内析外合。' },
    ],
  },
  {
    id: 'cs-logic-infer',
    chapter: '命题逻辑',
    title: '自然推理 9 大基本定律（证明题核心）',
    keywords: '推理规则 假言推理 MP 拒取式 MT 析取三段论 DS 假言三段论 HS 归结律 附加 化简 CP规则',
    items: [
      { name: '附加律 / 化简律', expr: 'A ⇒ A ∨ B；A ∧ B ⇒ A' },
      { name: '假言推理 (MP)', expr: '(A → B) ∧ A ⇒ B' },
      { name: '拒取式 (MT)', expr: '(A → B) ∧ ¬B ⇒ ¬A' },
      { name: '析取三段论 (DS)', expr: '(A ∨ B) ∧ ¬A ⇒ B' },
      { name: '假言三段论 (HS)', expr: '(A → B) ∧ (B → C) ⇒ A → C' },
      { name: '归结律 (Resolution)', expr: '(A ∨ B) ∧ (¬A ∨ C) ⇒ B ∨ C' },
      { name: '构造性二难', expr: '(A → B) ∧ (C → D) ∧ (A ∨ C) ⇒ B ∨ D' },
      { name: 'CP 规则（附加前提）', expr: '证明 Γ ⊢ A → B 等价于证明 Γ, A ⊢ B' },
      { name: '归谬法（反证法）', expr: '证明 Γ ⊢ C 等价于将 ¬C 加入前提推出矛盾 0' },
    ],
  },
  {
    id: 'cs-predicate',
    chapter: '谓词逻辑',
    title: '量词消去、否定移入与辖域规则',
    keywords: '谓词逻辑 量词消去 全称 存在 否定 分配律 辖域 自由变元 约束变元 前束范式',
    items: [
      { name: '有限域消去量词', expr: 'D = {a₁,…,aₙ} 时：∀x P(x) ⇔ P(a₁)∧…∧P(aₙ)；∃x P(x) ⇔ P(a₁)∨…∨P(aₙ)' },
      { name: '量词否定等值式', expr: '¬∀x A(x) ⇔ ∃x ¬A(x)；¬∃x A(x) ⇔ ∀x ¬A(x)' },
      { name: '量词可分配 (✓)', expr: '∀x (A(x) ∧ B(x)) ⇔ ∀x A(x) ∧ ∀x B(x)；∃x (A(x) ∨ B(x)) ⇔ ∃x A(x) ∨ ∃x B(x)' },
      { name: '量词不可分配 (✕ 坑)', expr: '∀ 对 ∨、∃ 对 ∧ 不可双向等值！仅单向成立：∀x A∨∀x B ⇒ ∀x(A∨B)；∃x(A∧B) ⇒ ∃x A∧∃x B' },
      { name: '辖域收缩/扩张', expr: '若 x 不在 B 中自由出现：∀x(A(x)∨B) ⇔ (∀x A(x))∨B；∀x(A(x)→B) ⇔ (∃x A(x))→B（注意蕴含前件量词变号！）' },
    ],
  },
  {
    id: 'cs-relation',
    chapter: '集合与二元关系',
    title: '二元关系五大性质判定表、闭包与计数',
    keywords: '集合 幂集 对称差 关系矩阵 自反 反自反 对称 反对称 传递 闭包 Warshall 等价关系 划分 Bell Stirling',
    table: {
      headers: ['性质', '关系矩阵 M(R)', '有向图特征', 'n 元集计数'],
      rows: [
        ['自反', '主对角线全为 1', '每个顶点均有自环', '2^(n²-n)'],
        ['反自反', '主对角线全为 0', '所有顶点均无自环', '2^(n²-n)'],
        ['对称', 'M = Mᵀ（对称阵）', '任意边必成对双向', '2^(n(n+1)/2)'],
        ['反对称', 'i≠j 时 m_ij·m_ji = 0', '不同两点间最多单向边', '2ⁿ·3^(n(n-1)/2)'],
        ['传递', 'M² ⊆ M（布尔乘）', '有 i→k→j 必有直达 i→j', '无初等闭式'],
      ],
    },
    items: [
      { name: '三大闭包公式', expr: '自反 r(R) = R ∪ I_A；对称 s(R) = R ∪ R⁻¹；传递 t(R) = R ∪ R² ∪ … ∪ Rⁿ（Warshall 算法 O(n³)）' },
      { name: '空关系 ∅ 陷阱', expr: '非空集上 ∅ 满足：反自反、对称、反对称、传递（仅不自反）！恒等关系 I_A 既是等价关系又是偏序关系。' },
      { name: '等价关系与划分', expr: '等价关系 = 自反+对称+传递；n 元集等价关系数 = Bell 数（B₁=1, B₂=2, B₃=5, B₄=15, B₅=52）。' },
    ],
  },
  {
    id: 'cs-func-poset',
    chapter: '函数与偏序格',
    title: '函数计数、哈斯图极值与格判定',
    keywords: '函数 单射 满射 双射 容斥 偏序 哈斯图 上界 下界 LUB GLB 极大 极小 格 分配格 布尔格 补元',
    items: [
      { name: '有限集函数计数', expr: '设 |A|=m, |B|=n：总函数 nᵐ；单射 P(n,m) (m≤n)；双射 n! (m=n)；满射 ∑(-1)ᵏ C(n,k)(n-k)ᵐ' },
      { name: '复合单满射传导', expr: 'g∘f 单射 ⇒ f 必单射；g∘f 满射 ⇒ g 必满射（反之均未必成立！）' },
      { name: '哈斯图画法三步', expr: '① 去全部自反环；② 去全部冗余传递边（保留覆盖关系）；③ 按「下小上大」分层连无向线段。' },
      { name: '极值元 vs 上下界', expr: '极大/极小/最大/最小元必须在子集 B 内部找；上界/下界/LUB/GLB 在整个偏序集 A 中找（可在 B 外）！' },
      { name: '格与分配格定理', expr: '格 ⇔ 任意两元素均有唯一 LUB 与 GLB；有限格必有界；分配格 ⇔ 不含 M₃ 或 N₅ 子格；无平方因子整除格 (D_n, |) 为布尔格，补元 a\' = n/a。' },
    ],
  },
  {
    id: 'cs-graph',
    chapter: '图论基础',
    title: '握手定理、欧拉/哈密顿图、平面图与哈夫曼树',
    keywords: '图论 握手定理 欧拉回路 欧拉通路 哈密顿 Dirac Ore 彼得森 平面图 欧拉公式 树 树叶 哈夫曼 WPL MST Kruskal',
    items: [
      { name: '握手定理 (必考)', expr: '无向图 ∑deg(v) = 2|E|（奇度顶点数必为偶数，自环度 +2）；有向图 ∑d⁺(v) = ∑d⁻(v) = |E|。' },
      { name: '欧拉图充要条件', expr: '无向连通图：欧拉回路 ⇔ 0 个奇度点；欧拉通路 ⇔ 恰 2 个奇度点。有向弱连通：回路 ⇔ ∀v, d⁺=d⁻。' },
      { name: '哈密顿充分条件', expr: 'Dirac：n≥3 且 ∀v, deg(v)≥n/2；Ore：任意不相邻 u,v 有 deg(u)+deg(v)≥n。K_{m,n} 有哈密顿回路 ⇔ m=n≥2。' },
      { name: '平面图核心公式', expr: '连通平面图欧拉公式：v - e + r = 2（k 个连通分量：v - e + r = k + 1）；简单平面图 (v≥3) 必有 e ≤ 3v - 6；K₅ 与 K_{3,3} 非平面。' },
      { name: '树与树叶公式', expr: 'n 阶树边数 e = n - 1；森林边数 e = n - k；度序列求树叶：n₁ = 2 + ∑(d_i - 2)（d_i ≥ 2）。' },
      { name: '哈夫曼最优树 WPL', expr: '每次取最小两权值合并，带权路径长度 WPL = ∑w_i·l_i = 所有非叶合并节点权值之和！' },
    ],
  },
  {
    id: 'cs-algebra',
    chapter: '代数系统',
    title: '半群 / 独异点 / 群层级与拉格朗日定理',
    keywords: '代数系统 广群 半群 独异点 含幺半群 群 阿贝尔群 循环群 幺元 单位元 零元 逆元 阶 生成元 拉格朗日',
    table: {
      headers: ['代数结构', '封闭性', '结合律', '幺元 e', '逆元 x⁻¹', '典型实例'],
      rows: [
        ['广群', '✓', '—', '—', '—', '(Z, -)'],
        ['半群', '✓', '✓', '—', '—', '(Z⁺, +)'],
        ['独异点', '✓', '✓', '✓', '—', '(N, +), (P(A), ∪)'],
        ['群 (Group)', '✓', '✓', '✓', '✓', '(Z, +), (P(A), ⊕)'],
      ],
    },
    items: [
      { name: '幺元 / 零元 / 逆元', expr: '幺元：a*e = e*a = a（若存在必唯一）；零元：a*θ = θ*a = θ（阶≥2 的群必无零元！）；逆元：a*b = b*a = e。' },
      { name: '常见运算套路', expr: '若 a*b = a + b + k：幺元 e = -k，x 的逆元 x⁻¹ = -2k - x。' },
      { name: '循环群 (Z_n, +_n)', expr: '元素 a 的阶 |a| = n / gcd(a, n)；生成元个数 = 欧拉函数 φ(n)（与 n 互素的正整数个数）。' },
      { name: '拉格朗日定理', expr: '有限群 G 的任意子群 H 满足 |H| 整除 |G|；推论：元素阶整除 |G|，素数阶群必为循环群（从而必交换）。' },
    ],
  },
];
