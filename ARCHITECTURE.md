# DM-Lab Web 架构设计文档 (ARCHITECTURE)

《离散数学交互式可视化实验室与自考模拟考场 (DM-Lab Web)》采用纯原生 Web 技术栈（HTML5 + CSS3 + ES Modules + Canvas 2D + Inline SVG），**零外部依赖、零构建步骤、完全离线可用**，既可通过 `python3 -m http.server` 启动，也针对低配/老旧设备做了轻量化渲染优化。

---

## 1. 目录结构与模块划分

```text
dm-lab-web/
├── index.html                  # 单页应用主骨架（语义化 HTML5、5 大工作台、公式速查抽屉、A4 打印容器）
├── manifest.webmanifest        # 零依赖 PWA 清单（支持手机端一键添加到主屏幕）
├── sw.js                       # Network-First 离线缓存 Service Worker（联网优先取新、断网无缝回退）
├── ARCHITECTURE.md             # 架构设计、算法说明与数据结构规范（本文档）
├── README.md                   # 项目说明、功能特性与本地启动指南
├── css/
│   ├── tokens.css              # 设计系统 Token：极客学术深色（默认）与护眼浅色双主题
│   ├── layout.css              # 顶部导航、工作台双栏/分屏布局、手机窄屏适配与折叠工具栏
│   ├── components.css          # 控件、关系矩阵、真值表、步骤播放器、考场/错题本、弹窗与公式抽屉
│   └── print.css               # @media print A4 纸质试卷排版（支持可选答案分页附带）
├── js/
│   ├── app.js                  # 应用入口：主题与状态栏同步、Hash 路由、Tab 生命周期、快捷键与 SW 注册
│   ├── core/                   # 纯数学与图论计算内核（零 DOM 依赖，支持 Node.js 直接单测）
│   │   ├── poset.js            # 偏序验证、去自反/去传递约简、非对称安全分层、上下界与格判定
│   │   ├── relation.js         # n×n 关系五大性质与反例定位、r(R)/s(R)/Warshall 逐步闭包
│   │   ├── logic.js            # 递归下降命题逻辑解析器、AST、真值表、主范式、等价校验
│   │   └── graph.js            # 握手定理、连通分量、欧拉通路/回路、二分图、树/森林、Dijkstra、Kruskal
│   ├── canvas/                 # 高分屏 DPI 适配与智能滚屏的 Canvas 交互可视化层
│   │   ├── canvas-base.js      # DPR 适配、智能 touch-scroll 控制器、非对称安全边距、通用绘制基类
│   │   ├── poset-canvas.js     # 哈斯图与偏序交互画布（点击加点、拖拽连线、子集点选、分层高亮）
│   │   ├── relation-canvas.js  # 有向关系图同步画布（反例红框高亮、Warshall 增量传递边动画）
│   │   └── graph-canvas.js     # 图论沙盒画布（无向/有向、边权标注、拖拽、算法动画高亮）
│   ├── exam/                   # 自考离散数学 (02324) 全 7 章参数化组卷、错题本与速查内核（零 DOM 依赖）
│   │   ├── templates.js        # 6 大基础章节参数化题库模板与统一组卷引擎
│   │   ├── extra-templates.js  # 第 7 章代数系统、推理规则、哈夫曼 WPL、判断/填空计算题扩充模板
│   │   ├── exam-engine.js      # 单选/判断/填空三题型自动判卷、分章节统计、Markdown 错题导出
│   │   ├── wrong-book.js       # localStorage 本地错题本持久化、去重计数、学习统计与导出
│   │   └── cheatsheet-data.js  # 02324 全 7 章高频必背公式与核心定理对照表数据
│   └── ui/                     # DOM 视图控制器与交互胶水层
│       ├── common.js           # 通用 DOM 工具、主题化 Modal 弹窗、Toast、步骤播放器、SVG 柱状图
│       ├── poset-ui.js         # 模块 1：哈斯图与偏序集实验室 UI
│       ├── relation-ui.js      # 模块 2：二元关系矩阵与 Warshall 闭包演算器 UI（支持闭包写回叠加）
│       ├── logic-ui.js         # 模块 3：命题逻辑真值表、主范式与等价校验 UI（符号栏全输入框联动）
│       ├── graph-ui.js         # 模块 4：图论算法可视化沙盒 UI
│       ├── exam-ui.js          # 模块 5：02324 模拟考场、本地错题专练与 A4 打印视图 UI
│       └── cheatsheet-ui.js    # 全局侧滑 02324 高频公式与定理速查抽屉控制器
└── tests/
    └── verify_math.mjs         # Node.js 独立数学自动化验算脚本（内核 + 392 模考题 + 错题本全量校验）
```

### 核心架构原则：计算内核与视图层彻底解耦
- `js/core/` 与 `js/exam/` 中所有文件**禁止访问 `window`、`document` 等浏览器 DOM API**。
- 由此带来的优势：
  1. Node.js 自动化测试脚本可直接 `import` 生产环境的真实数学模块进行独立验算。
  2. Canvas 渲染与 UI 面板作为纯状态消费者，降低交互 Bug 概率。

---

## 2. 核心数据结构与算法设计

### 模块 1：哈斯图与偏序集 (`js/core/poset.js`)

#### 数据结构
```ts
interface PosetNode { id: string; label: string; x?: number; y?: number; }
interface PosetEdge { from: string; to: string; } // 表示 from <= to
```

#### 核心算法
1. **偏序关系验证 (`validatePoset`)**：
   - 将节点映射为索引 $0 \dots n-1$，构建原始布尔矩阵 $R$。
   - 检查原始矩阵 $R$ 的自反性、反对称性、传递性（用于展示用户原始输入是否已完整）。
   - 计算 $R$ 的自反传递闭包 $R^*$（Warshall 算法 + 单位阵），检查 $R^*$ 是否满足反对称性（等价于 $R$ 的严格部分无长度 $\ge 2$ 的有向环）。
   - 若存在长度 $\ge 2$ 的环（如 $a \to b \to a$），返回具体违背反对称性的环路径，判定为**非偏序**；否则 $R^*$ 唯一确定一个合法偏序关系 $\preceq$。
2. **哈斯图约简 (`buildHasseDiagram`)**：
   - **去自反边**：令严格偏序矩阵 $S[i][j] = R^*[i][j] \land (i \neq j)$，统计移除的自反边。
   - **去传递边（覆盖关系）**：对每条 $(i, j) \in S$，若存在中间节点 $k \notin \{i, j\}$ 使得 $S[i][k]=1 \land S[k][j]=1$，则 $(i, j)$ 为冗余传递边予以剔除；保留的边即为覆盖关系 $i \lessdot j$。有限偏序集的传递约简具有数学唯一性。
3. **「下小上大」拓扑分层排版 (`layoutHasse`)**：
   - 层级定义：极小元 $\text{level}(x) = 0$；其余元素 $\text{level}(x) = 1 + \max\{\text{level}(u) \mid u \lessdot x\}$。
   - 渲染映射：$\text{level}=0$ 置底，$\max(\text{level})$ 置顶。
   - 减少边交叉：按层自底向上再自顶向下进行两轮重心启发式（Barycenter Heuristic）排序，计算归一化坐标，再映射到 Canvas 安全边距内。
4. **子集 $B$ 上下界与极值计算 (`analyzeSubset`)**：
   - 设当前偏序集为 $(A, \preceq)$，子集 $B \subseteq A$：
     - **上界** $\text{UB}(B) = \{x \in A \mid \forall b \in B,\, b \preceq x\}$
     - **下界** $\text{LB}(B) = \{x \in A \mid \forall b \in B,\, x \preceq b\}$
     - **最小上界 (LUB / $\sup B$)**：$\text{UB}(B)$ 中的最小元（若存在则唯一）
     - **最大下界 (GLB / $\inf B$)**：$\text{LB}(B)$ 中的最大元（若存在则唯一）
     - **极值元（对 $B$ 及整集 $A$ 分别计算）**：
       - 极大元：$\{x \in S \mid \neg \exists y \in S,\, (x \preceq y \land y \neq x)\}$
       - 极小元：$\{x \in S \mid \neg \exists y \in S,\, (y \preceq x \land y \neq x)\}$
       - 最大元：$g \in S$ 使 $\forall y \in S,\, y \preceq g$
       - 最小元：$s \in S$ 使 $\forall y \in S,\, s \preceq y$
5. **格判定 (`checkLattice`)**：
   - 对任意无序对 $\{a, b\} \subseteq A$，验证 $\text{LUB}(\{a,b\})$ 与 $\text{GLB}(\{a,b\})$ 是否均存在。
   - 若不是格，返回首个失效节点对 $(a, b)$ 及失败原因（缺少最小上界或缺少最大下界）。

---

### 模块 2：二元关系矩阵与 Warshall 闭包 (`js/core/relation.js`)

#### 数据结构
```ts
type BoolMatrix = (0 | 1)[][]; // n × n 邻接矩阵
```

#### 核心算法
1. **五大性质实时判定与反例定位 (`analyzeRelationProperties`)**：
   - **自反**：检查 $M[i][i] = 1$；反例为 $(i, i)$。
   - **反自反**：检查 $M[i][i] = 0$；反例为 $(i, i)$。
   - **对称**：检查 $M[i][j]=1 \implies M[j][i]=1$；反例为 $(i, j)$（缺 $(j, i)$）。
   - **反对称**：检查 $i < j \implies \neg(M[i][j]=1 \land M[j][i]=1)$；反例为双向边对 $(i, j)$ 与 $(j, i)$。
   - **传递**：检查 $(M[i][j]=1 \land M[j][k]=1) \implies M[i][k]=1$；反例为三元组 $(i, j, k)$ 及缺失边 $(i, k)$。
2. **分步闭包演算**：
   - **自反闭包 $r(R)$**：收集所有 $M[i][i]=0$ 的对角项，逐步/一次性补全。
   - **对称闭包 $s(R)$**：收集所有 $M[i][j]=1 \land M[j][i]=0$ 的逆向边 $(j, i)$。
   - **Warshall 传递闭包 $t(R)$**：
     - 初始化 $W_0 = M$。
     - 迭代中间枢轴顶点 $k = 0 \dots n-1$：
       $$W_{k+1}[i][j] = W_k[i][j] \lor (W_k[i][k] \land W_k[k][j])$$
     - 每步精确记录 `addedEdges`（本步新变为 1 的 $(i, j)$ 及其经由枢轴 $k$ 的桥接边 $(i, k), (k, j)$），供矩阵高亮与 Canvas 有向边动画同步回放。

---

### 模块 3：命题逻辑真值表与主范式推演 (`js/core/logic.js`)

#### 词法与递归下降语法分析
- **支持运算符及优先级（高 $\to$ 低）**：
  1. 括号 `( ... )`
  2. 否定 `!`（支持别名 `¬`, `~`），右结合前缀一元运算
  3. 合取 `/\`（支持别名 `∧`, `&`），左结合
  4. 析取 `\/`（支持别名 `∨`, `|`），左结合
  5. 蕴含 `->`（支持别名 `→`），**右结合**（`P -> Q -> R` 解析为 `P -> (Q -> R)`）
  6. 等价 `<->`（支持别名 `↔`），左结合
- **常量与变元**：`0`/`1` 为布尔常量；`[A-Za-z][A-Za-z0-9_]*` 为命题变元。
- **语法错误定位**：词法/语法错误均抛出带精确字符列号 `pos` 与中文提示的 `LogicSyntaxError`。

#### 真值表、主范式与等价校验
1. **子公式提取**：对 AST 做后序遍历并按规范字符串去重，生成逐步求值的中间列。
2. **标准二进制行序**：按字典序排列变元 $(p_1, \dots, p_n)$，赋值行索引 $i = 0 \dots 2^n - 1$ 对应二进制编码 $b_1 b_2 \dots b_n$。
3. **主析取范式 (PDNF) 与主合取范式 (PCNF)**：
   - **极小项 $m_i$（1 肯定、0 否定）**：收集真值为 `1` 的行，形成 $\sum m(i_1, \dots)$。
   - **极大项 $M_i$（0 肯定、1 否定）**：收集真值为 `0` 的行，形成 $\prod M(j_1, \dots)$。
   - **公式类型**：全 1 为重言式（永真式），全 0 为矛盾式（永假式），其余为可满足式（非重言可满足）。
4. **双公式等价校验 (`checkEquivalence`)**：取两公式变元并集，枚举 $2^k$ 组赋值，若存在任意一行求值不等则输出所有反例赋值。

---

### 模块 4：图论算法可视化沙盒 (`js/core/graph.js`)

#### 数据结构
```ts
interface Graph {
  directed: boolean;
  nodes: { id: string; label: string; x: number; y: number }[];
  edges: { id: string; from: string; to: string; weight: number }[];
}
```

#### 核心算法
1. **握手定理 (`computeHandshaking`)**：
   - 无向图：自环对度数贡献为 `2`，普通边各贡献 `1`，验证 $\sum \deg(v) = 2|E|$，且奇度顶点数恒为偶数。
   - 有向图：统计出度 $\deg^+(v)$ 与入度 $\deg^-(v)$，验证 $\sum \deg^+(v) = \sum \deg^-(v) = |E|$。
2. **连通分量 (`computeComponents`)**：无向图用 BFS 求连通分量；有向图同时计算弱连通分量与强连通分量（Kosaraju 算法）。
3. **欧拉通路/回路 (`analyzeEuler`)**：
   - 检查所有非孤立顶点是否连通 + 度数奇偶/出入度差条件。
   - 使用 **Hierholzer 算法** 构造具体的欧拉迹（顶点序列与边序列），支持分步高亮回放。
4. **二分图 2-着色 (`checkBipartite`)**：
   - 多源 BFS 交替染 0/1 色；若遇同色邻接边（或自环），通过父指针回溯重构具体的**奇圈反例**并在画布标红。
5. **树与森林判定 (`checkTreeForest`)**：
   - 基于无环性检测（DFS 找环并记录环路径）与边数公式 $|E| = |V| - c$，精准区分树、森林与含环图。
6. **Dijkstra 最短路 (`runDijkstra`)**：
   - 校验边权非负；记录每步选取的最小距离节点、松弛的边、距离表快照与前驱路径。
7. **Kruskal 最小生成树 (`runKruskal`)**：
   - 边按权重升序排列，使用路径压缩并查集 (DSU)；记录每条边“采纳”或“成环拒绝”的决策步骤及累计总权。

---

### 模块 5：自考离散数学 (02324) 全真模拟考卷引擎 (`js/exam/`)

1. **参数化动态模板 (`js/exam/templates.js`)**：
   - 覆盖 6 大章节（命题逻辑、谓词逻辑、集合与二元关系、函数性质、偏序集与哈斯图、图论基础），每章 4~5 类参数化生成器（总计 26+ 类独立数学题型），使用可注入的伪随机数生成器 (Mulberry32) 动态构造具体数值、集合、公式、关系矩阵与图例。
   - 所有答案均通过数学算法实时求解（直接复用 `js/core/` 内核），4 个选项严格去重且附带完整推导解析。
2. **考务引擎 (`js/exam/exam-engine.js`)**：
   - 均衡抽题组卷（按章节配比 + 题干指纹去重）。
   - 倒计时管理、自动批改、各章节正确率统计。
   - 一键导出错题本 `wrong_notes_web.md`（包含题干、你的选择、正确答案与完整解析）。
   - A4 纸质打印排版：利用 `css/print.css` 隐藏交互工具栏，输出标准卷头、规范选项排版，并支持勾选是否在末尾分页附带参考答案。

---

## 3. Canvas 高分屏与交互规范 (`js/canvas/canvas-base.js`)

- **DPR 适配**：读取 `Math.min(window.devicePixelRatio || 1, 3)`，按 CSS 逻辑宽高乘以 DPR 设置画布物理像素，调用 `ctx.setTransform(dpr, 0, 0, dpr, 0, 0)`，确保 Retina 屏矢量文字与线条锐利无模糊。
- **拖拽边界约束**：所有节点坐标强制钳制在 `[padding, width - padding] × [padding, height - padding]` 范围内，窗口缩放时自动按比例收敛，防止节点拖出可视区域。
- **离线双主题联动**：Canvas 颜色不硬编码，每次绘制实时读取当前根元素的 CSS 变量（`getComputedStyle(document.documentElement)`），实现深浅主题切换瞬间重绘。
