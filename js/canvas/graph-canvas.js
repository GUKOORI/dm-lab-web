/**
 * @fileoverview Interactive Graph Theory Sandbox Canvas Renderer
 * Supports undirected/directed weighted graphs, dragging vertices, editing edge weights,
 * adding/deleting vertices & edges, and visualizing Euler, Bipartite, Tree, Dijkstra, Kruskal.
 */

import {
  HiDPICanvas,
  getCanvasTheme,
  clampToCanvas,
  drawEdge,
  drawSelfLoop,
  drawNode,
  pointToSegmentDist,
} from './canvas-base.js';

const NODE_RADIUS = 20;

export class GraphCanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} callbacks
   */
  constructor(canvas, callbacks) {
    this.callbacks = callbacks;
    this.mode = 'move'; // 'move' | 'addNode' | 'addEdge' | 'delete'
    this.graph = { directed: false, nodes: [], edges: [] };
    this.overlay = null; // visualization overlay from active algorithm

    this.dragNode = null;
    this.dragMoved = false;
    this.dragOffset = { x: 0, y: 0 };
    this.edgeDraftFrom = null;
    this.pointerPos = { x: 0, y: 0 };
    this.weightHitboxes = []; // [{ edgeId, x, y }]

    this.hidpi = new HiDPICanvas(canvas, (w, h) => {
      this._clampAllNodes(w, h);
      this.render();
    });

    this._bindEvents(canvas);
  }

  getSize() {
    return { width: this.hidpi.width, height: this.hidpi.height };
  }

  resize() {
    this.hidpi.resize(false);
    this._clampAllNodes(this.hidpi.width, this.hidpi.height);
    this.render();
  }

  setMode(mode) {
    this.mode = mode;
    this.edgeDraftFrom = null;
    this.dragNode = null;
    this.render();
  }

  setGraph(graph) {
    this.graph = graph;
    this._clampAllNodes(this.hidpi.width, this.hidpi.height);
    this.render();
  }

  setOverlay(overlay) {
    this.overlay = overlay;
    this.render();
  }

  _clampAllNodes(w, h) {
    for (const n of this.graph.nodes) {
      const clamped = clampToCanvas(n.x, n.y, w, h, NODE_RADIUS + 18);
      n.x = clamped.x;
      n.y = clamped.y;
    }
  }

  _findNodeAt(x, y) {
    for (let i = this.graph.nodes.length - 1; i >= 0; i--) {
      const n = this.graph.nodes[i];
      if (Math.hypot(x - n.x, y - n.y) <= NODE_RADIUS + 4) return n;
    }
    return null;
  }

  _findWeightBoxAt(x, y) {
    for (const box of this.weightHitboxes) {
      if (Math.abs(x - box.x) <= 16 && Math.abs(y - box.y) <= 12) {
        return box.edgeId;
      }
    }
    return null;
  }

  _findEdgeAt(x, y) {
    const wb = this._findWeightBoxAt(x, y);
    if (wb) return this.graph.edges.find((e) => e.id === wb) || null;

    const nodeMap = new Map(this.graph.nodes.map((n) => [n.id, n]));
    for (const e of this.graph.edges) {
      const u = nodeMap.get(e.from);
      const v = nodeMap.get(e.to);
      if (!u || !v) continue;
      if (u.id === v.id) {
        if (Math.abs(Math.hypot(x - u.x, y - (u.y - NODE_RADIUS - 13)) - 16) < 9) return e;
      } else if (pointToSegmentDist(x, y, u.x, u.y, v.x, v.y) <= 9) {
        return e;
      }
    }
    return null;
  }

  _bindEvents(canvas) {
    canvas.addEventListener('pointerdown', (evt) => {
      if (evt.button !== 0 && evt.pointerType === 'mouse') return;
      try {
        canvas.setPointerCapture(evt.pointerId);
      } catch {
        // Ignore on synthetic events
      }
      const pos = this.hidpi.getPointerPos(evt);
      this.pointerPos = pos;
      const hitNode = this._findNodeAt(pos.x, pos.y);

      if (this.mode === 'addNode') {
        if (!hitNode) {
          const clamped = clampToCanvas(pos.x, pos.y, this.hidpi.width, this.hidpi.height, NODE_RADIUS + 18);
          this.callbacks.onAddNode?.(clamped.x, clamped.y);
        }
        return;
      }

      if (this.mode === 'delete') {
        if (hitNode) {
          this.callbacks.onDeleteNode?.(hitNode.id);
        } else {
          const hitEdge = this._findEdgeAt(pos.x, pos.y);
          if (hitEdge) this.callbacks.onDeleteEdge?.(hitEdge.id);
        }
        return;
      }

      if (this.mode === 'addEdge') {
        if (hitNode) {
          this.edgeDraftFrom = hitNode;
          this.render();
        }
        return;
      }

      // move / edit weight mode
      if (hitNode) {
        this.dragNode = hitNode;
        this.dragMoved = false;
        this.dragOffset = { x: pos.x - hitNode.x, y: pos.y - hitNode.y };
      } else {
        const weightEdgeId = this._findWeightBoxAt(pos.x, pos.y);
        if (weightEdgeId) {
          this.callbacks.onEditWeight?.(weightEdgeId);
        }
      }
    });

    canvas.addEventListener('pointermove', (evt) => {
      const pos = this.hidpi.getPointerPos(evt);
      this.pointerPos = pos;

      if (this.dragNode) {
        const nx = pos.x - this.dragOffset.x;
        const ny = pos.y - this.dragOffset.y;
        if (Math.hypot(nx - this.dragNode.x, ny - this.dragNode.y) > 3) {
          this.dragMoved = true;
        }
        const clamped = clampToCanvas(nx, ny, this.hidpi.width, this.hidpi.height, NODE_RADIUS + 18);
        this.dragNode.x = clamped.x;
        this.dragNode.y = clamped.y;
        this.render();
      } else if (this.edgeDraftFrom) {
        this.render();
      }
    });

    canvas.addEventListener('pointerup', (evt) => {
      const pos = this.hidpi.getPointerPos(evt);
      if (this.dragNode) {
        this.dragNode = null;
      } else if (this.edgeDraftFrom) {
        const target = this._findNodeAt(pos.x, pos.y);
        const fromNode = this.edgeDraftFrom;
        this.edgeDraftFrom = null;
        if (target) {
          this.callbacks.onAddEdge?.(fromNode.id, target.id);
        }
        this.render();
      }
    });

    const resetDrag = () => {
      if (this.dragNode || this.edgeDraftFrom) {
        this.dragNode = null;
        this.edgeDraftFrom = null;
        this.render();
      }
    };
    canvas.addEventListener('pointercancel', resetDrag);
    canvas.addEventListener('lostpointercapture', resetDrag);
  }

  render() {
    const theme = getCanvasTheme();
    this.hidpi.clear(theme);
    const ctx = this.hidpi.ctx;
    const { directed, nodes, edges } = this.graph;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    this.weightHitboxes = [];

    if (nodes.length === 0) {
      ctx.save();
      ctx.font = `500 14px ${theme.fontSans}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'center';
      ctx.fillText('画布为空：请选择预设图例，或切换「加顶点」/「连边」自由构建图', this.hidpi.width / 2, this.hidpi.height / 2);
      ctx.restore();
      return;
    }

    const ov = this.overlay || {};
    const primaryEdges = new Set(ov.primaryEdges || []);
    const dangerEdges = new Set(ov.dangerEdges || []);
    const warnEdges = new Set(ov.warnEdges || []);
    const activeEdge = ov.activeEdge || null;

    // Detect reverse directed edges for curve offset
    const edgePairSet = new Set(edges.map((e) => `${e.from}->${e.to}`));

    for (const e of edges) {
      const u = nodeMap.get(e.from);
      const v = nodeMap.get(e.to);
      if (!u || !v) continue;

      let color = theme.edge;
      let lineWidth = 2;
      let dashed = false;

      if (e.id === activeEdge) {
        color = ov.activeEdgeColor === 'danger' ? theme.edgeDanger : theme.edgeWarn;
        lineWidth = 3.6;
      } else if (dangerEdges.has(e.id)) {
        color = theme.edgeDanger;
        lineWidth = 2.8;
        dashed = Boolean(ov.dangerDashed);
      } else if (warnEdges.has(e.id)) {
        color = theme.edgeWarn;
        lineWidth = 3;
      } else if (primaryEdges.has(e.id)) {
        color = theme.edgeActive;
        lineWidth = 3.2;
      }

      let labelPos;
      if (u.id === v.id) {
        labelPos = drawSelfLoop(ctx, u.x, u.y, {
          nodeR: NODE_RADIUS,
          directed,
          color,
          lineWidth,
          dashed,
          weight: e.weight,
          weightBg: theme.weightBg,
          fontMono: theme.fontMono,
        });
      } else {
        const hasReverse = directed && edgePairSet.has(`${e.to}->${e.from}`);
        labelPos = drawEdge(ctx, u.x, u.y, v.x, v.y, {
          directed,
          curve: hasReverse ? 22 : 0,
          nodeR: NODE_RADIUS,
          color,
          lineWidth,
          dashed,
          weight: e.weight,
          weightBg: theme.weightBg,
          weightColor: color === theme.edge ? theme.nodeText : color,
          fontMono: theme.fontMono,
        });
      }
      this.weightHitboxes.push({ edgeId: e.id, x: labelPos.lx, y: labelPos.ly });
    }

    // Draft edge preview
    if (this.edgeDraftFrom) {
      drawEdge(ctx, this.edgeDraftFrom.x, this.edgeDraftFrom.y, this.pointerPos.x, this.pointerPos.y, {
        directed,
        nodeR: NODE_RADIUS,
        color: theme.accent,
        lineWidth: 2,
        dashed: true,
      });
    }

    const highlightNodes = new Set(ov.highlightNodes || []);
    const dangerNodes = new Set(ov.dangerNodes || []);
    const activeNode = ov.activeNode || null;
    const bipartiteColors = ov.bipartiteColors || null;
    const distances = ov.distances || null;

    for (const n of nodes) {
      let fill = theme.nodeFill;
      let stroke = theme.nodeStroke;
      let strokeWidth = 2;
      let outerRing = null;
      let subLabel = null;
      let subLabelColor = theme.accent;

      if (bipartiteColors && bipartiteColors.has(n.id)) {
        const c = bipartiteColors.get(n.id);
        fill = c === 0 ? theme.bipartiteA : theme.bipartiteB;
        stroke = theme.nodeText;
        subLabel = c === 0 ? '集合 U' : '集合 V';
        subLabelColor = fill;
      }

      if (highlightNodes.has(n.id)) {
        fill = theme.nodeSelected;
        stroke = theme.nodeSelectedStroke;
        strokeWidth = 2.8;
      }

      if (dangerNodes.has(n.id)) {
        stroke = theme.danger;
        outerRing = theme.danger;
        strokeWidth = 2.8;
      }

      if (n.id === activeNode) {
        outerRing = theme.warning;
        stroke = theme.warning;
        strokeWidth = 3;
      }

      if (distances && distances.has(n.id)) {
        const d = distances.get(n.id);
        subLabel = `d=${d === Infinity ? '∞' : d}`;
        subLabelColor = d === Infinity ? theme.textMuted : theme.accent;
      }

      const textColor =
        bipartiteColors && bipartiteColors.has(n.id) ? '#ffffff' : theme.nodeText;

      drawNode(ctx, n.x, n.y, n.label, {
        radius: NODE_RADIUS,
        fill,
        stroke,
        strokeWidth,
        textColor,
        outerRing,
        subLabel,
        subLabelColor,
        fontMono: theme.fontMono,
      });
    }
  }
}
