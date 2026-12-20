/**
 * @fileoverview Interactive Graph Theory Sandbox Canvas Renderer
 * Supports undirected/directed weighted graphs, smart touch-scroll (pan-y on blank space,
 * drag-lock on vertices), editing edge weights via tap, adding/deleting vertices & edges,
 * and visualizing Euler, Bipartite, Tree, Dijkstra, Kruskal.
 */

import {
  HiDPICanvas,
  attachCanvasScrollControl,
  getCanvasTheme,
  clampToCanvas,
  drawEdge,
  drawSelfLoop,
  drawNode,
  pointToSegmentDist,
} from './canvas-base.js';

const BASE_NODE_RADIUS = 20;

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
    this.tapStart = null;
    this.pointerPos = { x: 0, y: 0 };
    this.weightHitboxes = []; // [{ edgeId, x, y }]

    this.hidpi = new HiDPICanvas(canvas, (w, h) => {
      this._clampAllNodes(w, h);
      this.render();
    });

    this.scrollControl = attachCanvasScrollControl(canvas, this.hidpi, (x, y) => {
      if (this.mode !== 'move' && this.mode !== 'addEdge') return false;
      return Boolean(this._findNodeAt(x, y, 12));
    });

    this._bindEvents(canvas);
  }

  _getNodeRadius() {
    return this.hidpi.width < 460 ? 17 : BASE_NODE_RADIUS;
  }

  _getSafeMargins() {
    const r = this._getNodeRadius();
    const narrow = this.hidpi.width < 460;
    return {
      top: Math.max(48, r + 28),
      bottom: Math.max(58, r + 38),
      left: narrow ? r + 14 : r + 18,
      right: narrow ? r + 14 : r + 18,
    };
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
    this.tapStart = null;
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
    const margins = this._getSafeMargins();
    for (const n of this.graph.nodes) {
      const clamped = clampToCanvas(n.x, n.y, w, h, margins);
      n.x = clamped.x;
      n.y = clamped.y;
    }
  }

  _findNodeAt(x, y, extraSlop = 5) {
    const r = this._getNodeRadius();
    for (let i = this.graph.nodes.length - 1; i >= 0; i--) {
      const n = this.graph.nodes[i];
      if (Math.hypot(x - n.x, y - n.y) <= r + extraSlop) return n;
    }
    return null;
  }

  _findWeightBoxAt(x, y, extraSlop = 0) {
    for (const box of this.weightHitboxes) {
      if (Math.abs(x - box.x) <= 18 + extraSlop && Math.abs(y - box.y) <= 13 + extraSlop) {
        return box.edgeId;
      }
    }
    return null;
  }

  _findEdgeAt(x, y) {
    const wb = this._findWeightBoxAt(x, y, 4);
    if (wb) return this.graph.edges.find((e) => e.id === wb) || null;

    const r = this._getNodeRadius();
    const nodeMap = new Map(this.graph.nodes.map((n) => [n.id, n]));
    for (const e of this.graph.edges) {
      const u = nodeMap.get(e.from);
      const v = nodeMap.get(e.to);
      if (!u || !v) continue;
      if (u.id === v.id) {
        if (Math.abs(Math.hypot(x - u.x, y - (u.y - r - 13)) - 16) < 10) return e;
      } else if (pointToSegmentDist(x, y, u.x, u.y, v.x, v.y) <= 12) {
        return e;
      }
    }
    return null;
  }

  _bindEvents(canvas) {
    canvas.addEventListener('pointerdown', (evt) => {
      if (evt.button !== 0 && evt.pointerType === 'mouse') return;
      const pos = this.hidpi.getPointerPos(evt);
      this.pointerPos = pos;
      const hitSlop = evt.pointerType === 'touch' ? 12 : 5;
      const hitNode = this._findNodeAt(pos.x, pos.y, hitSlop);

      if (this.mode === 'addNode' || this.mode === 'delete') {
        this.tapStart = { x: pos.x, y: pos.y, pointerType: evt.pointerType };
        return;
      }

      if (this.mode === 'addEdge') {
        if (hitNode) {
          try {
            canvas.setPointerCapture(evt.pointerId);
          } catch {
            // Ignore on synthetic events
          }
          this.edgeDraftFrom = hitNode;
          this.render();
        }
        return;
      }

      // move / edit weight mode
      if (hitNode) {
        try {
          canvas.setPointerCapture(evt.pointerId);
        } catch {
          // Ignore on synthetic events
        }
        this.dragNode = hitNode;
        this.dragMoved = false;
        this.dragOffset = { x: pos.x - hitNode.x, y: pos.y - hitNode.y };
      } else {
        // Defer weight-pill edit to pointerup so vertical scroll swipe doesn't pop prompt
        this.tapStart = { x: pos.x, y: pos.y, pointerType: evt.pointerType };
      }
    });

    canvas.addEventListener('pointermove', (evt) => {
      const pos = this.hidpi.getPointerPos(evt);
      this.pointerPos = pos;

      if (this.dragNode) {
        const nx = pos.x - this.dragOffset.x;
        const ny = pos.y - this.dragOffset.y;
        const moveThreshold = evt.pointerType === 'touch' ? 6 : 3;
        if (Math.hypot(nx - this.dragNode.x, ny - this.dragNode.y) > moveThreshold) {
          this.dragMoved = true;
        }
        const clamped = clampToCanvas(nx, ny, this.hidpi.width, this.hidpi.height, this._getSafeMargins());
        this.dragNode.x = clamped.x;
        this.dragNode.y = clamped.y;
        this.render();
      } else if (this.edgeDraftFrom) {
        this.render();
      }
    });

    canvas.addEventListener('pointerup', (evt) => {
      const pos = this.hidpi.getPointerPos(evt);
      const hitSlop = evt.pointerType === 'touch' ? 12 : 5;

      if (this.tapStart) {
        const start = this.tapStart;
        this.tapStart = null;
        if (Math.hypot(pos.x - start.x, pos.y - start.y) <= 10) {
          if (this.mode === 'move') {
            const weightEdgeId = this._findWeightBoxAt(pos.x, pos.y, evt.pointerType === 'touch' ? 6 : 0);
            if (weightEdgeId) this.callbacks.onEditWeight?.(weightEdgeId);
          } else if (this.mode === 'addNode') {
            const hitNode = this._findNodeAt(pos.x, pos.y, hitSlop);
            if (!hitNode) {
              const clamped = clampToCanvas(pos.x, pos.y, this.hidpi.width, this.hidpi.height, this._getSafeMargins());
              this.callbacks.onAddNode?.(clamped.x, clamped.y);
            }
          } else if (this.mode === 'delete') {
            const hitNode = this._findNodeAt(pos.x, pos.y, hitSlop);
            if (hitNode) {
              this.callbacks.onDeleteNode?.(hitNode.id);
            } else {
              const hitEdge = this._findEdgeAt(pos.x, pos.y);
              if (hitEdge) this.callbacks.onDeleteEdge?.(hitEdge.id);
            }
          }
        }
        return;
      }

      if (this.dragNode) {
        this.dragNode = null;
      } else if (this.edgeDraftFrom) {
        const target = this._findNodeAt(pos.x, pos.y, hitSlop);
        const fromNode = this.edgeDraftFrom;
        this.edgeDraftFrom = null;
        if (target) {
          this.callbacks.onAddEdge?.(fromNode.id, target.id);
        }
        this.render();
      }
    });

    const resetDrag = () => {
      this.tapStart = null;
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
    const nodeR = this._getNodeRadius();
    const { directed, nodes, edges } = this.graph;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    this.weightHitboxes = [];

    if (nodes.length === 0) {
      ctx.save();
      ctx.font = `500 13px ${theme.fontSans}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'center';
      ctx.fillText('画布为空：请选择预设图例，或切换「加顶点」/「连边」构图', this.hidpi.width / 2, this.hidpi.height / 2);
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
          nodeR,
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
          nodeR,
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
        nodeR,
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
        radius: nodeR,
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
