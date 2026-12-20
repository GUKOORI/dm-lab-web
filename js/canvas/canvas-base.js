/**
 * @fileoverview HiDPI Canvas Base Utility & Shared Drawing Primitives
 * Handles devicePixelRatio scaling, ResizeObserver, theme-aware CSS token colors,
 * pointer coordinates, clamping, curved/straight directed edges, self-loops, and nodes.
 */

/**
 * Read current CSS custom properties from :root for instant Dark/Light Canvas sync.
 */
export function getCanvasTheme() {
  const style = getComputedStyle(document.documentElement);
  const v = (name, fallback) => style.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--bg-canvas', '#0f151d'),
    edge: v('--canvas-edge', '#60748c'),
    edgeActive: v('--canvas-edge-active', '#2dd4bf'),
    edgeNew: v('--canvas-edge-new', '#34d399'),
    edgeDanger: v('--canvas-edge-danger', '#f87171'),
    edgeWarn: v('--canvas-edge-warn', '#f59e0b'),
    nodeFill: v('--canvas-node-fill', '#1b2432'),
    nodeStroke: v('--canvas-node-stroke', '#566b85'),
    nodeText: v('--canvas-node-text', '#edf3fa'),
    nodeSelected: v('--canvas-node-selected', '#0f3d3e'),
    nodeSelectedStroke: v('--canvas-node-selected-stroke', '#2dd4bf'),
    bipartiteA: v('--canvas-bipartite-a', '#0284c7'),
    bipartiteB: v('--canvas-bipartite-b', '#d97706'),
    weightBg: v('--canvas-weight-bg', '#141a22'),
    accent: v('--accent-primary', '#2dd4bf'),
    info: v('--status-info', '#60a5fa'),
    success: v('--status-success', '#34d399'),
    warning: v('--status-warning', '#f59e0b'),
    danger: v('--status-danger', '#f87171'),
    textMuted: v('--text-muted', '#6e7d91'),
    fontMono: v('--font-mono', 'ui-monospace, monospace'),
    fontSans: v('--font-sans', 'system-ui, sans-serif'),
  };
}

/**
 * Clamp a coordinate pair safely inside the visible canvas viewport.
 * Supports either a uniform numeric margin or asymmetric { top, bottom, left, right }.
 *
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @param {number | {top?: number, bottom?: number, left?: number, right?: number}} [margin=28]
 */
export function clampToCanvas(x, y, width, height, margin = 28) {
  const m =
    typeof margin === 'number'
      ? { top: margin, bottom: margin, left: margin, right: margin }
      : {
          top: margin.top ?? 40,
          bottom: margin.bottom ?? 54,
          left: margin.left ?? 34,
          right: margin.right ?? 34,
        };

  const minX = Math.min(m.left, width / 2);
  const maxX = Math.max(minX, width - m.right);
  const minY = Math.min(m.top, height / 2);
  const maxY = Math.max(minY, height - m.bottom);

  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

/**
 * Smart touch-scroll manager for interactive mobile canvases.
 * - Default (unlocked): allows native browser vertical page scrolling (`touch-action: pan-y`)
 *   when touching blank canvas areas, and intercepts scrolling ONLY when a touch starts on
 *   an active drag target (e.g. a node).
 * - Injects a lightweight corner toggle button ("空白可滚屏" / "画布已锁定") as a fallback.
 *
 * @param {HTMLCanvasElement} canvas
 * @param {HiDPICanvas} hidpi
 * @param {(x: number, y: number) => boolean} shouldInterceptAt
 * @returns {{ isLocked: () => boolean, setLocked: (v: boolean) => void }}
 */
export function attachCanvasScrollControl(canvas, hidpi, shouldInterceptAt) {
  const stageEl = canvas.parentElement;
  let locked = false;
  let interceptingTouch = false;

  // Create corner toggle button inside .canvas-stage
  let toggleBtn = null;
  if (stageEl) {
    toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'canvas-scroll-toggle';
    toggleBtn.setAttribute('aria-pressed', 'false');
    toggleBtn.title = '默认空白处可上下滚屏；点击可锁定画布专注拖拽绘制';
    stageEl.appendChild(toggleBtn);
  }

  function syncState() {
    if (stageEl) stageEl.classList.toggle('is-scroll-locked', locked);
    canvas.style.touchAction = locked ? 'none' : 'pan-y';
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', String(locked));
      toggleBtn.classList.toggle('is-locked', locked);
      toggleBtn.textContent = locked ? '画布已锁定' : '允许滚屏';
    }
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', (evt) => {
      evt.stopPropagation();
      locked = !locked;
      syncState();
    });
  }

  syncState();

  const getTouchPos = (touch) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: touch.clientX - rect.left,
      y: touch.clientY - rect.top,
    };
  };

  canvas.addEventListener(
    'touchstart',
    (evt) => {
      if (evt.touches.length !== 1) {
        interceptingTouch = false;
        return;
      }
      if (locked) {
        interceptingTouch = true;
        evt.preventDefault();
        return;
      }
      const pos = getTouchPos(evt.touches[0]);
      if (shouldInterceptAt(pos.x, pos.y)) {
        interceptingTouch = true;
        canvas.style.touchAction = 'none';
        evt.preventDefault();
      } else {
        interceptingTouch = false;
        canvas.style.touchAction = 'pan-y';
      }
    },
    { passive: false }
  );

  canvas.addEventListener(
    'touchmove',
    (evt) => {
      if (locked || interceptingTouch) {
        evt.preventDefault();
      }
    },
    { passive: false }
  );

  const releaseTouch = () => {
    interceptingTouch = false;
    if (!locked) {
      canvas.style.touchAction = 'pan-y';
    }
  };
  canvas.addEventListener('touchend', releaseTouch, { passive: true });
  canvas.addEventListener('touchcancel', releaseTouch, { passive: true });

  return {
    isLocked: () => locked,
    setLocked(v) {
      locked = Boolean(v);
      syncState();
    },
  };
}

/**
 * HiDPI Canvas controller with ResizeObserver and crisp logical coordinates.
 */
export class HiDPICanvas {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {(width: number, height: number) => void} onResize
   */
  constructor(canvas, onResize) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 640;
    this.height = 480;
    this.dpr = 1;
    this.onResize = onResize;

    this.resize(false);
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize(true));
      this._ro.observe(canvas.parentElement || canvas);
    } else {
      window.addEventListener('resize', () => this.resize(true));
    }
  }

  /**
   * Sync physical backing store pixels with CSS dimensions × devicePixelRatio.
   * @param {boolean} [notify=true]
   */
  resize(notify = true) {
    const parent = this.canvas.parentElement;
    const rect = parent ? parent.getBoundingClientRect() : this.canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return false;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);

    const changed = w !== this.width || h !== this.height || dpr !== this.dpr || !this._everVisible;
    this._everVisible = true;
    this.width = w;
    this.height = h;
    this.dpr = dpr;

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (notify && changed && this.onResize) {
      this.onResize(w, h);
    }
    return changed;
  }

  /**
   * Convert pointer/mouse event into canvas logical coordinates.
   * @param {PointerEvent|MouseEvent} evt
   */
  getPointerPos(evt) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top,
    };
  }

  /**
   * Clear canvas with current theme background.
   */
  clear(theme) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.restore();
  }
}

/**
 * Draw an arrow head at (tipX, tipY) pointing along angle `rad`.
 */
export function drawArrowhead(ctx, tipX, tipY, rad, size = 9, color = '#60748c') {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(rad);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.48);
  ctx.lineTo(-size * 0.78, 0);
  ctx.lineTo(-size, size * 0.48);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/**
 * Universal rounded-rectangle path helper (compatible with legacy browsers lacking ctx.roundRect).
 */
function traceRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Draw a straight or quadratic-curved edge between two circles of radius `nodeR`.
 * Returns the label center position {lx, ly} for weight pill hit-testing.
 */
export function drawEdge(ctx, x1, y1, x2, y2, opts = {}) {
  const {
    directed = false,
    curve = 0,
    nodeR = 20,
    color = '#60748c',
    lineWidth = 2,
    dashed = false,
    weight = null,
    weightBg = '#141a22',
    weightColor = null,
    fontMono = 'ui-monospace, monospace',
  } = opts;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return { lx: x1, ly: y1 };

  const ux = dx / dist;
  const uy = dy / dist;
  const nx = -uy;
  const ny = ux;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  if (dashed) ctx.setLineDash([6, 4]);

  let lx;
  let ly;

  if (Math.abs(curve) < 0.5) {
    const sx = x1 + ux * nodeR;
    const sy = y1 + uy * nodeR;
    const ex = x2 - ux * (directed ? nodeR + 3 : nodeR);
    const ey = y2 - uy * (directed ? nodeR + 3 : nodeR);

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    if (directed) {
      drawArrowhead(ctx, x2 - ux * (nodeR + 1), y2 - uy * (nodeR + 1), Math.atan2(dy, dx), 9 + lineWidth * 0.6, color);
    }

    lx = (sx + ex) / 2;
    ly = (sy + ey) / 2;
  } else {
    const mx = (x1 + x2) / 2 + nx * curve;
    const my = (y1 + y2) / 2 + ny * curve;

    // Approximate start and end points along tangent to control point
    const sAng = Math.atan2(my - y1, mx - x1);
    const eAng = Math.atan2(y2 - my, x2 - mx);
    const sx = x1 + Math.cos(sAng) * nodeR;
    const sy = y1 + Math.sin(sAng) * nodeR;
    const ex = x2 - Math.cos(eAng) * (directed ? nodeR + 2 : nodeR);
    const ey = y2 - Math.sin(eAng) * (directed ? nodeR + 2 : nodeR);

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    if (directed) {
      drawArrowhead(ctx, x2 - Math.cos(eAng) * (nodeR + 1), y2 - Math.sin(eAng) * (nodeR + 1), eAng, 9 + lineWidth * 0.6, color);
    }

    // Midpoint of quadratic bezier at t = 0.5
    lx = 0.25 * sx + 0.5 * mx + 0.25 * ex;
    ly = 0.25 * sy + 0.5 * my + 0.25 * ey;
  }

  ctx.setLineDash([]);

  if (weight !== null && weight !== undefined) {
    const text = String(weight);
    ctx.font = `600 12px ${fontMono}`;
    const tw = Math.max(ctx.measureText(text).width + 10, 20);
    const th = 18;
    ctx.fillStyle = weightBg;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    traceRoundedRect(ctx, lx - tw / 2, ly - th / 2, tw, th, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = weightColor || color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, lx, ly + 0.5);
  }

  ctx.restore();
  return { lx, ly };
}

/**
 * Draw a crisp self-loop above (or outward along angle) a vertex.
 */
export function drawSelfLoop(ctx, x, y, opts = {}) {
  const {
    nodeR = 20,
    angle = -Math.PI / 2,
    directed = true,
    color = '#60748c',
    lineWidth = 2,
    dashed = false,
    weight = null,
    weightBg = '#141a22',
    fontMono = 'ui-monospace, monospace',
  } = opts;

  const loopR = 16;
  const cx = x + Math.cos(angle) * (nodeR + loopR * 0.82);
  const cy = y + Math.sin(angle) * (nodeR + loopR * 0.82);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  if (dashed) ctx.setLineDash([5, 4]);

  ctx.beginPath();
  ctx.arc(cx, cy, loopR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (directed) {
    const arrowAngle = angle + Math.PI * 0.65;
    const ax = cx + Math.cos(arrowAngle) * loopR;
    const ay = cy + Math.sin(arrowAngle) * loopR;
    drawArrowhead(ctx, ax, ay, arrowAngle + Math.PI / 2, 8, color);
  }

  const lx = x + Math.cos(angle) * (nodeR + loopR * 2 + 8);
  const ly = y + Math.sin(angle) * (nodeR + loopR * 2 + 8);

  if (weight !== null && weight !== undefined) {
    const text = String(weight);
    ctx.font = `600 12px ${fontMono}`;
    const tw = Math.max(ctx.measureText(text).width + 10, 20);
    ctx.fillStyle = weightBg;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    traceRoundedRect(ctx, lx - tw / 2, ly - 9, tw, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, lx, ly + 0.5);
  }

  ctx.restore();
  return { lx, ly };
}

/**
 * Draw a vertex circle with label, optional badge ring, and optional sub-label.
 */
export function drawNode(ctx, x, y, label, opts = {}) {
  const {
    radius = 20,
    fill = '#1b2432',
    stroke = '#566b85',
    strokeWidth = 2,
    textColor = '#edf3fa',
    outerRing = null,
    subLabel = null,
    subLabelColor = '#2dd4bf',
    fontMono = 'ui-monospace, monospace',
  } = opts;

  ctx.save();

  if (outerRing) {
    ctx.beginPath();
    ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = outerRing;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = strokeWidth;
  ctx.strokeStyle = stroke;
  ctx.stroke();

  const len = String(label).length;
  const fontSize = len <= 2 ? 14 : len <= 4 ? 12 : 10.5;
  ctx.font = `600 ${fontSize}px ${fontMono}`;
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(label), x, y + 0.5);

  if (subLabel) {
    ctx.font = `600 11px ${fontMono}`;
    ctx.fillStyle = subLabelColor;
    ctx.fillText(subLabel, x, y + radius + 13);
  }

  ctx.restore();
}

/**
 * Distance from point (px, py) to segment (x1, y1)-(x2, y2).
 */
export function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
