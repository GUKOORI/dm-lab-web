/**
 * @fileoverview Interactive Hasse Diagram & Poset Canvas Renderer
 * Supports clicking/tapping to add nodes, dragging to connect a<=b edges, dragging nodes
 * within asymmetric label-safe boundaries, smart touch-scroll (pan-y on blank space,
 * drag-lock on nodes), deleting nodes/edges, and subset B + LUB/GLB highlights.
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

const BASE_NODE_RADIUS = 21;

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
    this.tapStart = null;
    this.pointerPos = { x: 0, y: 0 };

    this.hidpi = new HiDPICanvas(canvas, (w, h) => {
      this._clampAllNodes(w, h);
      this.render();
    });

    this.scrollControl = attachCanvasScrollControl(canvas, this.hidpi, (x, y) => {
      if (this.mode !== 'select' && this.mode !== 'addEdge') return false;
      return Boolean(this._findNodeAt(x, y, 12));
    });

    this._bindEvents(canvas);
  }

  _getNodeRadius() {
    return this.hidpi.width < 460 ? 18 : BASE_NODE_RADIUS;
  }

  _getSafeMargins() {
    const r = this._getNodeRadius();
    const narrow = this.hidpi.width < 460;
    return {
      top: Math.max(50, r + 28),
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
    const margins = this._getSafeMargins();
    for (const n of this.state.nodes) {
      if (typeof n.x !== 'number' || typeof n.y !== 'number') continue;
      const clamped = clampToCanvas(n.x, n.y, w, h, margins);
      n.x = clamped.x;
      n.y = clamped.y;
    }
  }

  _findNodeAt(x, y, extraSlop = 5) {
    const r = this._getNodeRadius();
    for (let i = this.state.nodes.length - 1; i >= 0; i--) {
      const n = this.state.nodes[i];
      if (Math.hypot(x - n.x, y - n.y) <= r + extraSlop) {
        return n;
      }
    }
    return null;
  }

  _findEdgeAt(x, y) {
    const r = this._getNodeRadius();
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
        const cy = u.y - (r + 13);
        if (Math.abs(Math.hypot(x - cx, y - cy) - 16) < 10) return e;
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
        // Defer to pointerup so vertical scroll swipes on mobile never trigger stray taps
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

      // select mode: drag or tap node to toggle subset B (only capture when hitting a node)
      if (hitNode) {
        try {
          canvas.setPointerCapture(evt.pointerId);
        } catch {
          // Ignore on synthetic events
        }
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
          const hitNode = this._findNodeAt(pos.x, pos.y, hitSlop);
          if (this.mode === 'addNode' && !hitNode) {
            const clamped = clampToCanvas(pos.x, pos.y, this.hidpi.width, this.hidpi.height, this._getSafeMargins());
            this.callbacks.onAddNode?.(clamped.x, clamped.y);
          } else if (this.mode === 'delete') {
            if (hitNode) {
              this.callbacks.onDeleteNode?.(hitNode.id);
            } else {
              const hitEdge = this._findEdgeAt(pos.x, pos.y);
              if (hitEdge) this.callbacks.onDeleteEdge?.(hitEdge.from, hitEdge.to);
            }
          }
        }
        return;
      }

      if (this.dragNode) {
        const clicked = this.dragNode;
        const wasMoved = this.dragMoved;
        this.dragNode = null;
        this.dragMoved = false;
        if (!wasMoved) {
          this.callbacks.onToggleSubset?.(clicked.id);
        }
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
    const nodeR = this._getNodeRadius();
    const { nodes, rawEdges, hasse, subsetIds, subsetAnalysis } = this.state;
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));

    if (nodes.length === 0) {
      ctx.save();
      ctx.font = `500 13px ${theme.fontSans}`;
      ctx.fillStyle = theme.textMuted;
      ctx.textAlign = 'center';
      ctx.fillText('画布为空：请选择预设或切换「点击加点」构造偏序集', this.hidpi.width / 2, this.hidpi.height / 2);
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
            nodeR,
            color: theme.edge,
            lineWidth: 1.5,
            dashed: true,
          });
        } else {
          drawEdge(ctx, u.x, u.y, v.x, v.y, {
            directed: true,
            curve: cyclePairs.has(`${e.to}->${e.from}`) ? 24 : 0,
            nodeR,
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
            nodeR,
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
            nodeR,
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
          nodeR,
          color: bothInB ? theme.edgeActive : theme.edge,
          lineWidth: bothInB ? 2.8 : 2,
        });
      }
    }

    // Edge creation draft line
    if (this.edgeDraftFrom) {
      drawEdge(ctx, this.edgeDraftFrom.x, this.edgeDraftFrom.y, this.pointerPos.x, this.pointerPos.y, {
        directed: true,
        nodeR,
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
        radius: nodeR,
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
