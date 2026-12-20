/**
 * @fileoverview Directed Relation Graph Canvas Renderer
 * Synchronizes in real time with the n×n binary relation matrix.
 * Renders circular vertex layout (draggable within label-safe bounds), smart touch-scroll
 * (pan-y on blank space, drag-lock on vertices), bidirectional curved arcs, self-loops,
 * red property counterexample highlights, and Warshall incremental edge highlights.
 */

import {
  HiDPICanvas,
  attachCanvasScrollControl,
  getCanvasTheme,
  clampToCanvas,
  drawEdge,
  drawSelfLoop,
  drawNode,
} from './canvas-base.js';

const NODE_RADIUS = 20;

export class RelationCanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   */
  constructor(canvas) {
    this.labels = [];
    this.positions = [];
    this.baseMatrix = [];
    this.displayMatrix = [];
    this.addedEdges = []; // newly added in current step [{from, to}]
    this.cumulativeAdded = []; // added in previous steps [{from, to}]
    this.pivot = -1;
    this.counterexample = null; // { existingEdges: [[i,j]], missingEdges: [[i,j]] }

    this.dragIdx = -1;
    this.dragOffset = { x: 0, y: 0 };

    this._laidOutVisible = false;

    this.hidpi = new HiDPICanvas(canvas, (w, h) => {
      if (!this._laidOutVisible) {
        this._laidOutVisible = true;
        this.resetCircularLayout(this.labels.length);
      } else if (this.positions.length === this.labels.length && this.positions.length > 0) {
        this._clampPositions(w, h);
      } else {
        this.resetCircularLayout(this.labels.length);
      }
      this.render();
    });

    this.scrollControl = attachCanvasScrollControl(canvas, this.hidpi, (x, y) => {
      return this._findNodeIdxAt(x, y, 12) >= 0;
    });

    this._bindEvents(canvas);
  }

  _getNodeRadius() {
    const narrow = this.hidpi.width < 460;
    if (this.labels.length >= 7) return narrow ? 15 : 17;
    return narrow ? 18 : NODE_RADIUS;
  }

  _getSafeMargins() {
    const r = this._getNodeRadius();
    return {
      top: Math.max(54, r + 34),
      bottom: Math.max(60, r + 40),
      left: Math.max(46, r + 26),
      right: Math.max(46, r + 26),
    };
  }

  _findNodeIdxAt(x, y, extraSlop = 5) {
    const r = this._getNodeRadius();
    for (let i = this.positions.length - 1; i >= 0; i--) {
      const p = this.positions[i];
      if (Math.hypot(x - p.x, y - p.y) <= r + extraSlop) return i;
    }
    return -1;
  }

  resize() {
    this.hidpi.resize(false);
    if (!this._laidOutVisible && this.hidpi._everVisible) {
      this._laidOutVisible = true;
      this.resetCircularLayout(this.labels.length);
    } else {
      this._clampPositions(this.hidpi.width, this.hidpi.height);
    }
    this.render();
  }

  resetCircularLayout(count = this.labels.length) {
    const w = this.hidpi.width;
    const h = this.hidpi.height;
    const m = this._getSafeMargins();
    const usableW = Math.max(w - m.left - m.right, 90);
    const usableH = Math.max(h - m.top - m.bottom, 90);
    const cx = m.left + usableW / 2;
    const cy = m.top + usableH / 2;
    const r = Math.max(45, Math.min(usableW, usableH) * 0.46);

    this.positions = Array.from({ length: count }, (_, i) => {
      const ang = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(count, 1);
      return {
        x: cx + Math.cos(ang) * r,
        y: cy + Math.sin(ang) * r,
      };
    });
  }

  _clampPositions(w, h) {
    const margins = this._getSafeMargins();
    for (let i = 0; i < this.positions.length; i++) {
      this.positions[i] = clampToCanvas(this.positions[i].x, this.positions[i].y, w, h, margins);
    }
  }

  setState({ labels, baseMatrix, displayMatrix, addedEdges = [], cumulativeAdded = [], pivot = -1, counterexample = null }) {
    const sizeChanged = labels.length !== this.labels.length;
    this.labels = labels;
    this.baseMatrix = baseMatrix;
    this.displayMatrix = displayMatrix || baseMatrix;
    this.addedEdges = addedEdges;
    this.cumulativeAdded = cumulativeAdded;
    this.pivot = pivot;
    this.counterexample = counterexample;

    if (sizeChanged || this.positions.length !== labels.length) {
      this.resetCircularLayout(labels.length);
    }
    this.render();
  }

  _bindEvents(canvas) {
    canvas.addEventListener('pointerdown', (evt) => {
      if (evt.button !== 0 && evt.pointerType === 'mouse') return;
      const pos = this.hidpi.getPointerPos(evt);
      const slop = evt.pointerType === 'touch' ? 12 : 5;
      const idx = this._findNodeIdxAt(pos.x, pos.y, slop);
      if (idx >= 0) {
        try {
          canvas.setPointerCapture(evt.pointerId);
        } catch {
          // Ignore on synthetic events
        }
        const p = this.positions[idx];
        this.dragIdx = idx;
        this.dragOffset = { x: pos.x - p.x, y: pos.y - p.y };
      }
    });

    canvas.addEventListener('pointermove', (evt) => {
      if (this.dragIdx < 0) return;
      const pos = this.hidpi.getPointerPos(evt);
      this.positions[this.dragIdx] = clampToCanvas(
        pos.x - this.dragOffset.x,
        pos.y - this.dragOffset.y,
        this.hidpi.width,
        this.hidpi.height,
        this._getSafeMargins()
      );
      this.render();
    });

    const resetDrag = () => {
      this.dragIdx = -1;
    };
    canvas.addEventListener('pointerup', resetDrag);
    canvas.addEventListener('pointercancel', resetDrag);
    canvas.addEventListener('lostpointercapture', resetDrag);
  }

  render() {
    const theme = getCanvasTheme();
    this.hidpi.clear(theme);
    const ctx = this.hidpi.ctx;
    const n = this.labels.length;
    if (n === 0 || this.positions.length !== n) return;

    const nodeR = this._getNodeRadius();
    const cx = this.hidpi.width / 2;
    const cy = this.hidpi.height / 2;

    const addedNowSet = new Set(this.addedEdges.map((e) => `${e.from}->${e.to}`));
    const addedEarlierSet = new Set(this.cumulativeAdded.map((e) => `${e.from}->${e.to}`));
    const ceExistSet = new Set((this.counterexample?.existingEdges || []).map(([i, j]) => `${i}->${j}`));
    const ceMissSet = new Set((this.counterexample?.missingEdges || []).map(([i, j]) => `${i}->${j}`));

    // Draw existing edges from displayMatrix
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (!this.displayMatrix[i]?.[j]) continue;
        const key = `${i}->${j}`;
        const p1 = this.positions[i];
        const p2 = this.positions[j];

        let color = theme.edge;
        let lineWidth = 2;

        if (ceExistSet.has(key)) {
          color = theme.edgeDanger;
          lineWidth = 3;
        } else if (addedNowSet.has(key)) {
          color = theme.edgeNew;
          lineWidth = 3.2;
        } else if (addedEarlierSet.has(key)) {
          color = theme.edgeActive;
          lineWidth = 2.3;
        }

        if (i === j) {
          const outAng = Math.atan2(p1.y - cy, p1.x - cx);
          drawSelfLoop(ctx, p1.x, p1.y, {
            nodeR,
            angle: outAng,
            directed: true,
            color,
            lineWidth,
          });
        } else {
          const hasReverse = Boolean(this.displayMatrix[j]?.[i] || ceMissSet.has(`${j}->${i}`));
          drawEdge(ctx, p1.x, p1.y, p2.x, p2.y, {
            directed: true,
            curve: hasReverse ? 22 : 0,
            nodeR,
            color,
            lineWidth,
          });
        }
      }
    }

    // Draw missing edges highlighted by property counterexample (red dashed)
    for (const [i, j] of this.counterexample?.missingEdges || []) {
      const p1 = this.positions[i];
      const p2 = this.positions[j];
      if (!p1 || !p2) continue;
      if (i === j) {
        const outAng = Math.atan2(p1.y - cy, p1.x - cx);
        drawSelfLoop(ctx, p1.x, p1.y, {
          nodeR,
          angle: outAng,
          directed: true,
          color: theme.edgeDanger,
          lineWidth: 2.5,
          dashed: true,
        });
      } else {
        const hasReverse = Boolean(this.displayMatrix[j]?.[i]);
        drawEdge(ctx, p1.x, p1.y, p2.x, p2.y, {
          directed: true,
          curve: hasReverse ? 22 : 0,
          nodeR,
          color: theme.edgeDanger,
          lineWidth: 2.6,
          dashed: true,
        });
      }
    }

    // Draw vertices
    for (let i = 0; i < n; i++) {
      const p = this.positions[i];
      const isPivot = i === this.pivot;
      drawNode(ctx, p.x, p.y, this.labels[i], {
        radius: nodeR,
        fill: isPivot ? theme.nodeSelected : theme.nodeFill,
        stroke: isPivot ? theme.warning : theme.nodeStroke,
        strokeWidth: isPivot ? 3 : 2,
        outerRing: isPivot ? theme.warning : null,
        textColor: theme.nodeText,
        subLabel: isPivot ? '枢轴 k' : null,
        subLabelColor: theme.warning,
        fontMono: theme.fontMono,
      });
    }
  }
}
