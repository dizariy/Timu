const slideTiming = {duration: 360, easing: 'cubic-bezier(.24,.74,.26,1)'};

function frame(element) {
  const {translate, opacity} = getComputedStyle(element);
  return {translate, opacity};
}

function setHiddenFromAssistiveTechnology(element, hidden) {
  if (hidden) element.setAttribute('aria-hidden', 'true');
  else element.removeAttribute('aria-hidden');
}

export function createFeedMotion(section) {
  const intros = ['.section-headings', '.section-descriptions', '.section-statuses']
    .map(selector => Array.from(section.querySelector(selector).children));
  const panels = Array.from(section.querySelector('.section-panels').children);
  const filter = section.querySelector('#filter-tools');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let selected = 0;

  function slide(elements, next, direction, animated, panel = false) {
    const outgoing = elements[selected], incoming = elements[next];
    const distance = panel ? 45 : 30;
    let start, end;
    if (animated) {
      start = incoming.getAnimations().length > 0
        ? frame(incoming)
        : {translate: `${direction * distance}px`, opacity: 0};
      end = frame(outgoing);
    }
    for (const [index, element] of elements.entries()) {
      for (const animation of element.getAnimations()) animation.cancel();
      const active = index === next;
      setHiddenFromAssistiveTechnology(element, !active);
      if (panel) {
        const leaving = animated && index === selected;
        element.toggleAttribute('data-panel-leaving', leaving);
        element.hidden = !active && !leaving;
        element.inert = !active;
      }
    }

    if (outgoing.id === 'home-title') {
      outgoing.removeAttribute('id');
      incoming.id = 'home-title';
    }
    if (!animated) return;

    const exit = outgoing.animate([
      {...end, visibility: 'visible'},
      {translate: `${-direction * distance}px`, opacity: 0, visibility: 'visible'}
    ], panel ? {...slideTiming, fill: 'forwards'} : slideTiming);
    if (panel) {
      exit.onfinish = () => {
        outgoing.hidden = true;
        outgoing.removeAttribute('data-panel-leaving');
        exit.cancel();
      };
    }
    incoming.animate([start, {translate: '0px', opacity: 1}], slideTiming);
  }

  function showFilter(show, animated) {
    if (filter.inert === !show) return;
    const hiddenFrame = {translate: '0 -105%', opacity: 0};
    const visibleFrame = {translate: '0 0', opacity: 1};
    const start = filter.hidden ? hiddenFrame : frame(filter);
    for (const effect of filter.getAnimations()) effect.cancel();
    filter.inert = !show;
    setHiddenFromAssistiveTechnology(filter, !show);
    filter.hidden = !animated && !show;
    if (!animated) return;
    const effect = filter.animate([start, show ? visibleFrame : hiddenFrame], {...slideTiming, fill: 'forwards'});
    effect.onfinish = () => {
      filter.hidden = !show;
      effect.cancel();
    };
  }

  return next => {
    if (next === selected) return;
    const direction = Math.sign(next - selected);
    const animated = !reduced.matches && typeof section.animate === 'function';
    for (const elements of intros) slide(elements, next, direction, animated);
    slide(panels, next, direction, animated, true);
    showFilter(next === 0, animated);
    selected = next;
  };
}
