import {DOT_CHART_GEOMETRY, DOT_RADIUS, DOT_ROW_HEIGHT} from './dot-chart.js';

const {width, height, bottom} = DOT_CHART_GEOMETRY;
const transitions = new WeakMap();
const mix = (from, to, t) => from + (to - from) * t;

// Dates survive resampling and range changes; indices within a period do not.
function nearest(date, columns) {
  return columns.reduce((best, column) =>
    Math.abs(column.date - date) < Math.abs(best.date - date) ? column : best);
}

function planColumns(previous, next) {
  if (!previous.length) {
    return next.map(to => ({from: {...to, level: 0, alpha: 0}, to}));
  }
  const before = new Map(previous.map(column => [column.date, column]));
  const after = new Set(next.map(column => column.date));
  const tracks = next.map(to => {
    const from = before.get(to.date) || {...nearest(to.date, previous), alpha: 0};
    return {from, to};
  });
  for (const from of previous) {
    if (!after.has(from.date)) {
      tracks.push({from, to: {...nearest(from.date, next), date: from.date, alpha: 0}});
    }
  }
  return tracks;
}

// Keep the final SVG for axes, inspection and accessibility. Only the moving
// dots use the temporary canvas, at the same geometry and display density.
export function animateDotChart(block, svg, model, {continueFromPrevious = true} = {}) {
  const last = transitions.get(block);
  const previous = continueFromPrevious ? last?.visible || [] : [];
  last?.finish?.();
  if (!svg || !model) {
    transitions.delete(block);
    return;
  }
  const next = model.columns.map(column => ({
    date: Date.parse(column.date), x: column.x, level: column.dots.length - 1, alpha: 1,
  }));
  const motion = {visible: next};
  transitions.set(block, motion);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || document.hidden || !svg.clientWidth) return;
  if (previous.length === next.length && previous.every((a, i) =>
    a.date === next[i].date && a.x === next[i].x && a.level === next[i].level && a.alpha === 1)) return;

  const surface = document.createElement('canvas');
  const ctx = surface.getContext('2d');
  if (!ctx) return;
  const box = svg.getBoundingClientRect();
  const density = Math.min(3, window.devicePixelRatio || 1);
  surface.width = Math.max(1, Math.round(box.width * density));
  surface.height = Math.max(1, Math.round(box.height * density));
  surface.setAttribute('aria-hidden', 'true');
  surface.className = 'dot-motion-surface';
  svg.after(surface);
  const staticDots = svg.querySelector('.dot-columns');
  ctx.scale(surface.width / width, surface.height / height);
  const palette = model.columns.reduce((a,b) => a.dots.length >= b.dots.length ? a : b).dots;
  const paletteSteps = Math.max(1, palette.length - 1);
  const gradient = ctx.createLinearGradient(0, bottom, 0, bottom - DOT_ROW_HEIGHT * paletteSteps);
  palette.forEach((dot, row) => gradient.addColorStop(row / paletteSteps, dot.color));
  ctx.fillStyle = gradient;
  const tracks = planColumns(previous, next);
  // A second period change starts from the last frame actually drawn.
  const frame = tracks.map(({to}) => ({date: to.date, x: 0, level: 0, alpha: 0}));
  function paint(t) {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < tracks.length; i++) {
      const {from, to} = tracks[i], column = frame[i];
      column.x = mix(from.x, to.x, t);
      column.level = mix(from.level, to.level, t);
      column.alpha = mix(from.alpha, to.alpha, t);
      if (column.alpha <= .002) continue;
      ctx.globalAlpha = column.alpha;
      ctx.beginPath();
      const count = Math.floor(column.level);
      for (let row = 0; row <= count; row++) {
        const y = bottom - row * DOT_ROW_HEIGHT;
        ctx.moveTo(column.x + DOT_RADIUS, y);
        ctx.arc(column.x, y, DOT_RADIUS, 0, 2 * Math.PI);
      }
      ctx.fill();
      const fraction = column.level - count;
      if (fraction > .002) {
        ctx.globalAlpha = column.alpha * fraction;
        ctx.beginPath();
        ctx.arc(column.x, bottom - column.level * DOT_ROW_HEIGHT, DOT_RADIUS, 0, 2 * Math.PI);
        ctx.fill();
      }
    }
    motion.visible = frame;
  }
  let request;
  function finish() {
    cancelAnimationFrame(request);
    surface.remove();
    staticDots.style.visibility = '';
    motion.visible = next;
    motion.finish = null;
    reduced.removeEventListener('change', finish);
    document.removeEventListener('visibilitychange', finish);
    svg.removeEventListener('pointerdown', finish);
    svg.removeEventListener('keydown', finish);
  }
  motion.finish = finish;
  reduced.addEventListener('change', finish);
  document.addEventListener('visibilitychange', finish);
  svg.addEventListener('pointerdown', finish);
  svg.addEventListener('keydown', finish);
  const duration = previous.length ? 450 : 540;
  let previousTime = performance.now(), elapsed = 0;
  function tick(now) {
    // A busy frame while the feed loads must not skip the rest of the reveal.
    elapsed += Math.min(40, Math.max(0, now - previousTime));
    previousTime = now;
    const t = Math.min(1, elapsed / duration);
    if (t >= 1 || !svg.isConnected || !svg.closest('dialog[open]')) {
      finish();
      return;
    }
    paint(t * t * (3 - 2 * t));
    request = requestAnimationFrame(tick);
  }
  paint(0);
  staticDots.style.visibility = 'hidden';
  request = requestAnimationFrame(tick);
}
