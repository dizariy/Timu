import {createLiquidFrame} from './liquid-field.js';

export const INTRO_HOLD_MS = 2_000;
export const GRADIENT_CYCLE_MS = 30_000;
const PHASE_COUNT = 6;

export function chooseGradientPhase(previous, random = Math.random) {
  const hasPrevious = Number.isInteger(previous) && previous >= 0 && previous < PHASE_COUNT;
  const count = hasPrevious ? PHASE_COUNT - 1 : PHASE_COUNT;
  const pick = Math.floor(random() * count);
  return hasPrevious && pick >= previous ? pick + 1 : pick;
}

export function createLiquidBanner(hero) {
  const canvas = hero.querySelector('.hero-liquid');
  const context = canvas.getContext('2d', {alpha: false});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let revealed = false;
  let onScreen = true;
  let field, image;
  let elapsed = 0, previousFrame = null, request = 0;
  let densityLimit = 1.5;
  let sampleFrames = 0, sampleCost = 0;

  function sizeSurface() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return false;
    // Render thin folds at a screen pixel or finer. Limit only extra HiDPI
    // samples so a large banner never stretches a thumbnail over its edges.
    const scale = Math.min(window.devicePixelRatio || 1, densityLimit,
      Math.max(1, Math.sqrt(600_000 / (w * h))));
    const width = Math.max(1, Math.round(w * scale));
    const height = Math.max(1, Math.round(h * scale));
    if (field && width === canvas.width && height === canvas.height) return false;
    canvas.width = width;
    canvas.height = height;
    field = createLiquidFrame(width, height);
    image = new ImageData(field.pixels, width, height);
    return true;
  }

  function paint(time) {
    if (!field) return;
    field.render(time / GRADIENT_CYCLE_MS);
    context.putImageData(image, 0, 0);
  }

  function tick(now) {
    // Advance on each display frame. A long task should slow the stream
    // briefly rather than make its contours teleport when painting resumes.
    if (previousFrame !== null) {
      elapsed = (elapsed + Math.min(40, now - previousFrame)) % GRADIENT_CYCLE_MS;
    }
    previousFrame = now;
    const began = performance.now();
    if (sampleFrames === 60) {
      if (sampleCost / sampleFrames > 6 && canvas.width > canvas.clientWidth) {
        densityLimit = Math.max(1, canvas.width / canvas.clientWidth * .85);
        sizeSurface();
      }
      sampleFrames = 0;
      sampleCost = 0;
    }
    paint(elapsed);
    sampleCost += performance.now() - began;
    sampleFrames++;
    request = requestAnimationFrame(tick);
  }

  function pause() {
    cancelAnimationFrame(request);
    request = 0;
    previousFrame = null;
  }

  function sync() {
    const visible = onScreen && !document.hidden;
    hero.classList.toggle('gradient-paused', !visible || reduced.matches);
    if (!revealed || !visible || !context) {
      pause();
      return;
    }
    const resized = sizeSurface();
    if (reduced.matches) {
      pause();
      paint(elapsed);
      return;
    }
    if (resized || !request) paint(elapsed);
    if (!request) {
      previousFrame = document.timeline.currentTime ?? performance.now();
      request = requestAnimationFrame(tick);
    }
  }

  if (!context) hero.classList.add('liquid-still');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    }).observe(hero);
  }
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', sync);
  if ('ResizeObserver' in window) new ResizeObserver(sync).observe(hero);
  else window.addEventListener('resize', sync);

  return {
    reset(phase) {
      revealed = false;
      pause();
      elapsed = phase * GRADIENT_CYCLE_MS / PHASE_COUNT;
      hero.dataset.gradientPhase = String(phase);
    },
    prepare() {
      if (context && !document.hidden) {
        sizeSurface();
        paint(elapsed);
      }
    },
    reveal() {
      revealed = true;
      sync();
    }
  };
}

