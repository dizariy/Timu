import {localizedNumber} from './i18n.js';

const format = localizedNumber({
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2,
  signDisplay: 'exceptZero', useGrouping: false,
});
const rolls = new WeakMap();
const tones = ['positive', 'negative', 'neutral'];
const motionCurve = 'cubic-bezier(.22,.62,.24,1)';

function numberParts(value) {
  const parts = format.formatToParts(value).filter(part => part.type !== 'literal');
  const columns = new Map();
  for (const {type, value: text} of parts) {
    if (type === 'integer' || type === 'fraction') {
      Array.from(text).forEach((glyph, index) => {
        const position = type === 'integer' ? index - text.length : index + 1;
        columns.set(position, {glyph, digit: true});
      });
    } else {
      const position = type === 'decimal' ? 0 : type === 'percentSign' ? 1000 : -1000;
      columns.set(position, {glyph: text, digit: false});
    }
  }
  return {text: parts.map(part => part.value).join(''), columns};
}

function createRoll(slot) {
  const label = document.createElement('span');
  label.className = 'rolling-number-label';
  const track = document.createElement('span');
  track.className = 'rolling-number-track';
  track.setAttribute('aria-hidden', 'true');
  slot.replaceChildren(label, track);
  return {label, track, places: new Map()};
}

function addPlace(roll, position, digit) {
  const element = document.createElement('span');
  element.className = digit ? 'rolling-place rolling-digit' : 'rolling-place';
  const next = [...roll.places].find(([index]) => index > position);
  roll.track.insertBefore(element, next?.[1].element ?? null);
  const place = {element, digit, position, current: null, finish: null, resizing: false};
  roll.places = new Map([...roll.places, [position, place]].sort(([a], [b]) => a - b));
  return place;
}

function updatePlace(roll, place, token, sign, motion) {
  const {element, position, digit} = place;
  const previousGlyph = place.current?.textContent;
  if (previousGlyph === token?.glyph) {
    if (place.current) place.current.className = sign;
    if (!motion) place.finish?.();
    return;
  }

  const resizing = place.resizing || !place.current || !token;
  const width = motion && resizing && element.hasChildNodes() ? element.getBoundingClientRect().width : 0;
  const layers = motion ? Array.from(element.children, glyph => {
    const style = getComputedStyle(glyph);
    return {glyph, frame: {transform: style.transform, opacity: style.opacity, filter: style.filter}};
  }) : [];
  // An outgoing place may be needed again before its width reaches zero.
  place.finish?.({keepPlace: true});

  const matching = layers.find(layer => layer.glyph.textContent === token?.glyph);
  const current = token ? matching?.glyph || document.createElement('span') : null;
  if (current) {
    current.textContent = token.glyph;
    current.className = sign;
  }
  const outgoing = layers.filter(layer => layer !== matching && Number(layer.frame.opacity) > .01);
  const shown = outgoing.map(layer => layer.glyph);
  if (current) shown.push(current);
  place.current = current;
  element.replaceChildren(...shown);

  if (!motion) {
    if (!current) {
      element.remove();
      roll.places.delete(position);
    }
    return;
  }

  const {delay, reduced} = motion;
  const previousValue = Number(previousGlyph ?? 0);
  const nextValue = Number(token?.glyph ?? 0);
  const direction = nextValue >= previousValue ? 1 : -1;
  const timing = {duration: current && outgoing.length ? 300 : 280, delay, easing: motionCurve, fill: 'both'};
  const offset = (side, opacity) => digit
    ? {transform: `translateY(${side * direction * 100}%)`, opacity, filter: 'blur(3px)'}
    : {opacity};
  const animations = outgoing.map(({glyph, frame}) =>
    glyph.animate([frame, offset(1, 0)], timing));
  if (current) {
    animations.push(current.animate([
      matching?.frame || offset(-1, 0),
      {transform: 'translateY(0)', opacity: 1, filter: 'blur(0)'},
    ], timing));
  }
  place.resizing = resizing;
  if (resizing) {
    const finalWidth = current ? element.getBoundingClientRect().width : 0;
    animations.push(element.animate([{inlineSize: `${width}px`}, {inlineSize: `${finalWidth}px`}],
      {duration: timing.duration + delay, easing: motionCurve, fill: 'both'}));
  }

  function finish({keepPlace = false} = {}) {
    if (place.finish !== finish) return;
    place.finish = null;
    place.resizing = false;
    for (const animation of animations) animation.cancel();
    reduced.removeEventListener('change', finishMotion);
    if (current) element.replaceChildren(current);
    else if (!keepPlace) {
      element.remove();
      roll.places.delete(position);
    }
  }
  const finishMotion = () => finish();
  place.finish = finish;
  reduced.addEventListener('change', finishMotion);
  Promise.allSettled(animations.map(animation => animation.finished)).then(finishMotion);
}

export function updateRollingPercent(owner, value, {animate = true} = {}) {
  const slot = owner.querySelector('[data-rolling-number]');
  let roll = rolls.get(slot);
  if (!Number.isFinite(value)) {
    for (const place of roll?.places.values() ?? []) place.finish?.();
    rolls.delete(slot);
    slot.replaceChildren();
    owner.hidden = true;
    return;
  }

  owner.hidden = false;
  const sign = value > 0 ? 'positive' : value < 0 ? 'negative' : 'neutral';
  owner.classList.remove(...tones);
  owner.classList.add(sign);
  const {text, columns} = numberParts(value);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const animateDigits = animate && roll && !reduced.matches && !document.hidden && slot.animate;
  if (!roll) {
    roll = createRoll(slot);
    rolls.set(slot, roll);
  }

  roll.label.textContent = text;
  const positions = [...new Set([...columns.keys(), ...roll.places.keys()])].sort((a, b) => a - b);
  let delay = 0;
  for (const position of positions) {
    const token = columns.get(position);
    const place = roll.places.get(position) || addPlace(roll, position, token.digit);
    const isChangingDigit = place.digit && place.current?.textContent !== token?.glyph;
    updatePlace(roll, place, token, sign, animateDigits ? {delay: place.digit ? delay : 0, reduced} : null);
    if (isChangingDigit) delay += 24;
  }
}
