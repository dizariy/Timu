import {localizedNumber} from './i18n.js';

const format = localizedNumber({
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2,
  signDisplay: 'exceptZero', useGrouping: false,
});
const rolls = new WeakMap();
const tones = ['positive', 'negative', 'neutral'];

function tone(value) {
  if (value > 0) return 'positive';
  if (value < 0) return 'negative';
  return 'neutral';
}

export function updateRollingPercent(owner, value, {animate = true} = {}) {
  const slot = owner.querySelector('[data-rolling-number]');
  const previous = rolls.get(slot);
  if (!Number.isFinite(value)) {
    previous?.finish?.();
    rolls.delete(slot);
    slot.replaceChildren();
    owner.hidden = true;
    return;
  }

  owner.hidden = false;
  const text = format.format(value).replace(/\s(?=%)/, '');
  const sign = tone(value);
  owner.classList.remove(...tones);
  owner.classList.add(sign);
  if (previous?.current.textContent === text && previous.current.className === sign) {
    previous.value = value;
    return;
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const canRoll = animate && previous && !reduced.matches && !document.hidden && Boolean(slot.animate);
  // Keep the most visible digits if another period is picked mid-roll.
  const outgoing = canRoll
    ? [...slot.children].reduce((best, row) =>
        Number(getComputedStyle(row).opacity) > Number(getComputedStyle(best).opacity) ? row : best)
    : null;
  let start;
  if (outgoing) {
    const style = getComputedStyle(outgoing);
    start = {transform: style.transform, opacity: style.opacity, filter: style.filter};
  }

  previous?.finish?.();
  const current = document.createElement('span');
  current.className = sign;
  current.textContent = text;
  const roll = {current, value};
  rolls.set(slot, roll);
  if (!outgoing) {
    slot.replaceChildren(current);
    return;
  }

  outgoing.setAttribute('aria-hidden', 'true');
  slot.replaceChildren(outgoing, current);
  const distance = value >= previous.value ? 100 : -100;
  const timing = {duration: 350, easing: 'cubic-bezier(.22,.62,.24,1)', fill: 'both'};
  const enter = current.animate([
    {transform: `translateY(${-distance}%)`, opacity: 0, filter: 'blur(3px)'},
    {transform: 'translateY(0)', opacity: 1, filter: 'blur(0)'},
  ], timing);
  const exit = outgoing.animate([
    start,
    {transform: `translateY(${distance}%)`, opacity: 0, filter: 'blur(3px)'},
  ], timing);
  function finish() {
    outgoing.remove();
    enter.cancel();
    exit.cancel();
    reduced.removeEventListener('change', finish);
    roll.finish = null;
  }
  roll.finish = finish;
  enter.addEventListener('finish', finish, {once: true});
  reduced.addEventListener('change', finish);
}
