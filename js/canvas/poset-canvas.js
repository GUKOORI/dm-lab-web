/**
 * @fileoverview Interactive Hasse Diagram & Poset Canvas Renderer
 * Supports clicking to add nodes, dragging to connect a<=b edges, dragging nodes
 * within clamped boundaries, deleting nodes/edges, and subset B + LUB/GLB highlights.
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

const NODE_RADIUS = 21;

export class PosetCanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} callbacks
   */
  constructor(canvas, callbacks) {
    this.callbacks = callbacks;
    this.mode = 'select'; // 'select' | 'addNode' | 'addEdge' | 'delete'
    this.showRawRedundant = false;

    this.state = {
      nodes: [],
      rawEdges: [],
      hasse: null,
      subsetIds: new Set(),
      subsetAnalysis: null,
      latticeResult: null,
    };

    this.dragNode = null;
    this.dragMoved = false;
    this.dragOffset = { x: 0, y: 0 };
    this.edgeDraftFrom = null;
    this.pointerPos = { x: 0, y: 0 };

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

  setShowRawRedundant(flag) {
    this.showRawRedundant = flag;
    this.render();
  }

  setState(nextState) {
    this.state = { ...this.state, ...nextState };
    this._clampAllNodes(this.hidpi.width, this.hidpi.height);
    this.render();
  }

  _clampAllNodes(w, h) {
    for (const n of this.state.nodes) {
      if (typeof n.x !== 'number' || typeof n.y !== 'number') continue;
      const clamped = clampToCanvas(n.x, n.y, w, h, NODE_RADIUS + 14);
      n.x = clamped.x;
      n.y = clamped.y;
    }
  }

  _findNodeAt(x, y) {
    for (let i = this.state.nodes.length - 1; i >= 0; i--) {
      const n = this.state.nodes[i];
      if (Math.hypot(x - n.x, y - n.y) <= NODE_RADIUS + 4) {
        return n;
      }
    }
    return null;
  }

  _findEdgeAt(x, y) {
    const nodeMap = new Map(this.state.nodes.map((n) => [n.id, n]));
    const edgesToTest =
      this.state.hasse?.valid && !this.showRawRedundant
        ? this.state.hasse.coverEdges
        : this.state.rawEdges;

    for (const e of edgesToTest) {
      const u = nodeMap.get(e.from);
      const v = nodeMap.get(e.to);
      if (!u || !v) continue;
      if (u.id === v.id) {
        const cx = u.x;
        const cy = u.y - (NODE_RADIUS + 13);
        if (Math.abs(Math.hypot(x - cx, y - cy) - 16) < 8) return e;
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
          const clamped = clampToCanvas(pos.x, pos.y, this.hidpi.width, this.hidpi.height, NODE_RADIUS + 14);
          this.callbacks.onAddNode?.(clamped.x, clamped.y);
        }
        return;
      }

      if (this.mode === 'delete') {
        if (hitNode) {
          this.callbacks.onDeleteNode?.(hitNode.id);
        } else {
          const hitEdge = this._findEdgeAt(pos.x, pos.y);
          if (hitEdge) this.callbacks.onDeleteEdge?.(hitEdge.from, hitEdge.to);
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

      // select mode: drag or click to toggle subset B
      if (hitNode) {
        this.dragNode = hitNode;
        this.dragMoved = false;
        this.dragOffset = { x: pos.x - hitNode.x, y: pos.y - hitNode.y };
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
        const clamped = clampToCanvas(nx, ny, this.hidpi.width, this.hidpi.height, NODE_RADIUS + 14);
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
        const clicked = this.dragNode;
        const wasMoved = this.dragMoved;
        this.dragNode = null;
        this.dragMoved = false;
        if (!wasMoved) {
          this.callbacks.onToggleSubset?.(clicked.id);
        }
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
        this.dragMoved = false;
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
    const { nodes, rawEdges, hasse, subsetIds, subsetAnalysis } = this.state;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    if (nodes.length === 0) {
      ctx.save();
      ctx.font = `500 14px ${theme.fontSans}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'center';
      ctx.fillText('画布为空：请选择上方预设，或切换「点击加点」自由构造偏序集', this.hidpi.width / 2, this.hidpi.height / 2);
      ctx.restore();
      return;
    }

    // 1. Draw redundant edges if requested (dashed) or invalid raw edges
    if (hasse && !hasse.valid) {
      const cyclePairs = new Set();
      if (hasse.cycleIds) {
        for (let i = 0; i < hasse.cycleIds.length - 1; i++) {
          cyclePairs.add(`${hasse.cycleIds[i]}->${hasse.cycleIds[i + 1]}`);
        }
      }
      for (const e of rawEdges) {
        const u = nodeMap.get(e.from);
        const v = nodeMap.get(e.to);
        if (!u || !v) continue;
        const inCycle = cyclePairs.has(`${e.from}->${e.to}`);
        if (u.id === v.id) {
          drawSelfLoop(ctx, u.x, u.y, {
            nodeR: NODE_RADIUS,
            color: theme.edge,
            lineWidth: 1.5,
            dashed: true,
          });
        } else {
          drawEdge(ctx, u.x, u.y, v.x, v.y, {
            directed: true,
            curve: cyclePairs.has(`${e.to}->${e.from}`) ? 24 : 0,
            nodeR: NODE_RADIUS,
            color: inCycle ? theme.edgeDanger : theme.edge,
            lineWidth: inCycle ? 2.8 : 1.8,
          });
        }
      }
    } else if (hasse && hasse.valid) {
      if (this.showRawRedundant) {
        for (const e of hasse.removedSelfLoops) {
          const u = nodeMap.get(e.from);
          if (!u) continue;
          drawSelfLoop(ctx, u.x, u.y, {
            nodeR: NODE_RADIUS,
            color: theme.textMuted,
            lineWidth: 1.2,
            dashed: true,
          });
        }
        for (const e of hasse.removedTransitiveEdges) {
          const u = nodeMap.get(e.from);
          const v = nodeMap.get(e.to);
          if (!u || !v) continue;
          drawEdge(ctx, u.x, u.y, v.x, v.y, {
            directed: false,
            curve: 22,
            nodeR: NODE_RADIUS,
            color: theme.textMuted,
            lineWidth: 1.2,
            dashed: true,
          });
        }
      }

      // Draw standard Hasse covering edges (bottom-to-top, undirected style in standard Hasse)
      for (const e of hasse.coverEdges) {
        const u = nodeMap.get(e.from);
        const v = nodeMap.get(e.to);
        if (!u || !v) continue;
        const bothInB = subsetIds.has(e.from) && subsetIds.has(e.to);
        drawEdge(ctx, u.x, u.y, v.x, v.y, {
          directed: false,
          nodeR: NODE_RADIUS,
          color: bothInB ? theme.edgeActive : theme.edge,
          lineWidth: bothInB ? 2.8 : 2,
        });
      }
    }

    // Edge creation draft line
    if (this.edgeDraftFrom) {
      drawEdge(ctx, this.edgeDraftFrom.x, this.edgeDraftFrom.y, this.pointerPos.x, this.pointerPos.y, {
        directed: true,
        nodeR: NODE_RADIUS,
        color: theme.accent,
        lineWidth: 2,
        dashed: true,
      });
    }

    // 2. Highlight roles from subset analysis
    const ubSet = new Set(subsetAnalysis?.upperBounds || []);
    const lbSet = new Set(subsetAnalysis?.lowerBounds || []);
    const lubId = subsetAnalysis?.lub || null;
    const glbId = subsetAnalysis?.glb || null;
    const cycleSet = new Set(hasse?.cycleIds || []);
    const hasSubset = subsetIds.size > 0;

    for (const n of nodes) {
      const inB = subsetIds.has(n.id);
      let fill = theme.nodeFill;
      let stroke = theme.nodeStroke;
      let strokeWidth = 2;
      let outerRing = null;
      const tags = [];

      if (inB) {
        fill = theme.nodeSelected;
        stroke = theme.nodeSelectedStroke;
        strokeWidth = 2.8;
        tags.push('B');
      }

      if (hasSubset) {
        if (n.id === lubId) {
          outerRing = theme.success;
          tags.push('LUB');
        } else if (n.id === glbId) {
          outerRing = theme.warning;
          tags.push('GLB');
        } else if (ubSet.has(n.id) || lbSet.has(n.id)) {
          outerRing = theme.info;
          if (ubSet.has(n.id)) tags.push('上界');
          if (lbSet.has(n.id)) tags.push('下界');
        }
      }

      if (cycleSet.has(n.id)) {
        stroke = theme.danger;
        outerRing = theme.danger;
        strokeWidth = 2.8;
      }

      drawNode(ctx, n.x, n.y, n.label, {
        radius: NODE_RADIUS,
        fill,
        stroke,
        strokeWidth,
        textColor: theme.nodeText,
        outerRing,
        subLabel: tags.length > 0 ? tags.join('·') : null,
        subLabelColor:
          n.id === lubId
            ? theme.success
            : n.id === glbId
            ? theme.warning
            : inB
            ? theme.accent
            : theme.info,
        fontMono: theme.fontMono,
      });
    }
  }
}
