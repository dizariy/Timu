import {closeIcon} from './ui-icons.js';

const PROFILE_KEY = 'timu.profile';
const DEFAULT_AVATAR = 'assets/timu.png';
const AVATAR_COUNT = 9;
const SLOT_COUNT = 9;
const MAX_NAME_LENGTH = 48;

const LABELS = {
  ru: {profile: 'Мой профиль', edit: 'Редактировать', title: 'Редактирование профиля', close: 'Закрыть редактор', name: 'Имя', avatars: 'Аватары', avatar: 'Аватар', future: 'пока недоступен', apply: 'Применить'},
  en: {profile: 'My profile', edit: 'Edit', title: 'Edit profile', close: 'Close editor', name: 'Name', avatars: 'Avatars', avatar: 'Avatar', future: 'unavailable', apply: 'Apply'}
};

const avatarPath = number => number ? `assets/avatars/avatar-${number}.webp` : DEFAULT_AVATAR;

// The clipping frame changes shape around the photo. The mobile crop is shared
// by both views so the photo stays aligned while the frame opens vertically.
function createProfileMotion(banner, editorHero) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const frame = document.createElement('div');
  frame.className = 'profile-photo-travel';
  frame.setAttribute('aria-hidden', 'true');
  const photo = document.createElement('img');
  photo.alt = '';
  const shades = [banner, editorHero].map(() => document.createElement('span'));
  frame.append(photo, ...shades);
  const person = editorHero.querySelector('.profile-editor-person');
  let outgoingPerson;
  let animations = [];

  function clear() {
    frame.parentElement?.classList.remove('is-photo-travelling');
    frame.remove();
    outgoingPerson?.remove();
    outgoingPerson = null;
    for (const animation of animations) animation.cancel();
    animations = [];
  }

  function capture(header) {
    if (reducedMotion.matches || !frame.animate) return null;
    const moving = frame.parentElement === header;
    const element = moving ? frame : header;
    const image = moving ? photo : header.querySelector('.profile-photo');
    return {
      rect: element.getBoundingClientRect(),
      radius: getComputedStyle(element).borderRadius,
      photoTop: getComputedStyle(image).top,
      photoScale: getComputedStyle(image).scale,
      src: image.currentSrc || image.src,
      tint: moving ? Number(getComputedStyle(shades[1]).opacity) : Number(header === editorHero),
      personOpacity: header === editorHero ? Number(getComputedStyle(person).opacity)
        : outgoingPerson ? Number(getComputedStyle(outgoingPerson).opacity) : 0
    };
  }

  // Capture the visible draft before cancelling it or hiding the editor.
  function copyPerson() {
    const copy = person.cloneNode(true);
    copy.inert = true;
    copy.classList.add('profile-person-leaving');
    const name = copy.querySelector('input');
    name.removeAttribute('id');
    name.value = person.querySelector('input').value;
    return copy;
  }

  function move(from, header, leavingPerson) {
    if (!from?.rect.width) return;
    const to = capture(header);
    if (!to?.rect.width) return;
    photo.src = header.querySelector('.profile-photo').complete ? to.src : from.src;
    [banner, editorHero].forEach((view, index) => {
      shades[index].style.backgroundImage = getComputedStyle(view, '::after').backgroundImage;
    });
    header.classList.add('is-photo-travelling');
    header.prepend(frame);
    const timing = {duration: 500, easing: 'cubic-bezier(.3,0,.15,1)', fill: 'both'};
    const geometry = ({rect, radius}) => ({
      transform: `translate(${rect.left - to.rect.left}px, ${rect.top - to.rect.top}px)`,
      width: rect.width + 'px', height: rect.height + 'px', borderRadius: radius
    });
    const geometryChange = frame.animate([geometry(from), geometry(to)], timing);
    animations = [
      geometryChange,
      photo.animate([{top: from.photoTop, scale: from.photoScale}, {top: to.photoTop, scale: to.photoScale}], timing),
      shades[0].animate([{opacity: 1 - from.tint}, {opacity: 1 - to.tint}], timing),
      shades[1].animate([{opacity: from.tint}, {opacity: to.tint}], timing)
    ];
    const left = from.rect.left - to.rect.left, right = from.rect.right - to.rect.right;
    const top = from.rect.top - to.rect.top, bottom = from.rect.bottom - to.rect.bottom;
    function followFrame(selector, x, y) {
      const control = header.querySelector(selector);
      animations.push(control.animate([{translate: `${x}px ${y}px`}, {translate: '0px 0px'}], timing));
    }
    if (header === editorHero) {
      followFrame('.profile-editor-close', right, top);
      followFrame('.profile-editor-edition', left, bottom);
      followFrame('.profile-editor-person', (left + right) / 2, (top + bottom) / 2);
      if (from.personOpacity > 0) {
        animations.push(person.animate([{opacity: from.personOpacity}, {opacity: 1}],
          {duration: 280, easing: 'ease-out', fill: 'both'}));
      }
    } else {
      followFrame('.profile-heading', left, bottom);
      if (leavingPerson) {
        outgoingPerson = leavingPerson;
        frame.append(outgoingPerson);
        animations.push(outgoingPerson.animate([{opacity: from.personOpacity}, {opacity: 0}],
          {duration: 220, easing: 'ease-in-out', fill: 'both'}));
      }
    }
    geometryChange.onfinish = () => {
      if (animations[0] === geometryChange) clear();
    };
  }

  reducedMotion.addEventListener('change', clear);
  let viewportWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    // Mobile browser controls can change the viewport height mid-transition.
    if (viewportWidth === window.innerWidth) return;
    viewportWidth = window.innerWidth;
    clear();
  });
  return {capture, copyPerson, move, clear};
}

function readProfile() {
  try {
    const stored = JSON.parse(sessionStorage.getItem(PROFILE_KEY));
    return {
      name: typeof stored?.name === 'string' ? stored.name.trim().slice(0, MAX_NAME_LENGTH) : '',
      avatar: Number.isInteger(stored?.avatar) && stored.avatar >= 1 && stored.avatar <= AVATAR_COUNT ? stored.avatar : 0
    };
  } catch {
    return {name: '', avatar: 0};
  }
}

export function bindProfileEditor({settings}) {
  const banner = settings.querySelector('.profile-banner');
  const profileName = banner.querySelector('h1');
  const profileAvatar = banner.querySelector('.profile-mark');
  const edit = banner.querySelector('#profile-edit');
  const skip = document.querySelector('.skip');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const defaultThemeColor = themeColor?.content;
  const form = document.createElement('form');
  form.id = 'profile-editor';
  form.className = 'profile-editor';
  form.hidden = true;
  form.setAttribute('data-i18n-ignore', '');
  form.innerHTML = `
    <header class="profile-editor-hero">
      <img class="profile-photo" src="assets/profile-background.webp" alt="" width="1860" height="846" decoding="async">
      <button type="button" class="profile-editor-close">${closeIcon}</button>
      <div class="profile-editor-person">
        <span class="profile-editor-avatar"><img src="${DEFAULT_AVATAR}" alt=""></span>
        <input id="profile-name" class="profile-editor-name" type="text" autocomplete="nickname" maxlength="${MAX_NAME_LENGTH}" enterkeyhint="done">
      </div>
      <span class="profile-editor-edition" translate="no">timu redact BETA</span>
    </header>
    <div class="profile-editor-options">
      <div class="profile-avatar-grid" role="group"></div>
      <button type="submit" class="profile-editor-apply settings-apply" disabled></button>
    </div>`;
  settings.append(form);

  const editorHero = form.querySelector('.profile-editor-hero');
  const motion = createProfileMotion(banner, editorHero);
  const closeButton = form.querySelector('.profile-editor-close');
  const input = form.querySelector('#profile-name');
  const avatarPreview = form.querySelector('.profile-editor-avatar');
  const grid = form.querySelector('.profile-avatar-grid');
  const apply = form.querySelector('.profile-editor-apply');
  const slots = [];
  for (let number = 1; number <= SLOT_COUNT; number++) {
    const slot = document.createElement('button');
    slot.type = 'button';
    slot.className = 'profile-avatar-option';
    slot.disabled = number > AVATAR_COUNT;
    if (!slot.disabled) {
      const picture = document.createElement('img');
      picture.src = avatarPath(number);
      picture.alt = '';
      picture.width = 120;
      picture.height = 120;
      picture.loading = 'lazy';
      picture.decoding = 'async';
      slot.append(picture);
      slot.addEventListener('click', () => {
        draftAvatar = number;
        paintDraft();
      });
    } else {
      slot.textContent = '·';
    }
    grid.append(slot);
    slots.push(slot);
  }

  let saved = readProfile();
  let draftAvatar = saved.avatar;
  let returnScroll = 0;
  const nameFromInput = () => input.value.trim();
  const isDirty = () => nameFromInput() !== saved.name || draftAvatar !== saved.avatar;

  function showAvatar(container, number) {
    const picture = container.querySelector('img');
    const path = avatarPath(number);
    if (picture.getAttribute('src') !== path) picture.src = path;
    container.classList.toggle('has-avatar', Boolean(number));
  }

  function paintDraft() {
    showAvatar(avatarPreview, draftAvatar);
    for (const [index, slot] of slots.entries()) {
      if (!slot.disabled) slot.setAttribute('aria-pressed', String(index + 1 === draftAvatar));
    }
    apply.disabled = !isDirty();
  }

  function refreshProfile() {
    const text = LABELS[document.documentElement.lang] || LABELS.ru;
    profileName.textContent = saved.name || text.profile;
    if (saved.name) profileName.setAttribute('translate', 'no');
    else profileName.removeAttribute('translate');
    showAvatar(profileAvatar, saved.avatar);
    edit.firstElementChild.textContent = text.edit;
    form.setAttribute('aria-label', text.title);
    closeButton.setAttribute('aria-label', text.close);
    input.setAttribute('aria-label', text.name);
    input.placeholder = text.name;
    grid.setAttribute('aria-label', text.avatars);
    apply.textContent = text.apply;
    slots.forEach((slot, index) => {
      const availability = slot.disabled ? ` · ${text.future}` : '';
      slot.setAttribute('aria-label', `${text.avatar} ${index + 1}${availability}`);
    });
  }

  function closeEditor(restoreFocus = true) {
    if (form.hidden) {
      if (!restoreFocus) motion.clear();
      return;
    }
    const from = restoreFocus ? motion.capture(editorHero) : null;
    const leavingPerson = from?.personOpacity > 0 ? motion.copyPerson() : null;
    motion.clear();
    form.hidden = true;
    settings.classList.remove('is-profile-editing');
    if (themeColor) themeColor.content = defaultThemeColor;
    skip.href = '#settings-title';
    input.value = saved.name;
    draftAvatar = saved.avatar;
    paintDraft();
    if (restoreFocus) {
      window.scrollTo({top: returnScroll, behavior: 'instant'});
      motion.move(from, banner, leavingPerson);
      edit.focus({preventScroll: true});
    }
  }

  edit.addEventListener('click', () => {
    if (!form.hidden) return;
    const from = motion.capture(banner);
    motion.clear();
    returnScroll = window.scrollY;
    input.value = saved.name;
    draftAvatar = saved.avatar;
    paintDraft();
    settings.classList.add('is-profile-editing');
    if (themeColor) themeColor.content = '#232332';
    form.hidden = false;
    skip.href = '#profile-name';
    window.scrollTo({top: 0, behavior: 'instant'});
    motion.move(from, editorHero);
    closeButton.focus({preventScroll: true});
  });
  closeButton.addEventListener('click', () => closeEditor());
  document.querySelector('#nav-home').addEventListener('click', () => closeEditor(false));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !form.hidden && !document.querySelector('dialog[open]')) {
      event.preventDefault();
      closeEditor();
    }
  });
  input.addEventListener('input', () => { apply.disabled = !isDirty(); });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!isDirty()) return;
    saved = {name: nameFromInput(), avatar: draftAvatar};
    try { sessionStorage.setItem(PROFILE_KEY, JSON.stringify(saved)); } catch {}
    refreshProfile();
    closeEditor();
  });
  document.addEventListener('timu:languagechange', refreshProfile);
  refreshProfile();
  paintDraft();
}
