import {getLanguage, setLanguage, translate} from './i18n.js';
import {bindProfileEditor} from './profile-editor.js';
import {renderSources} from './settings-sources.js';

const NOTIFICATIONS_KEY = 'timu.notifications';
const LANGUAGES = {ru: 'Русский', en: 'English'};

export function bindSettings({search, read, save, goTop, openDialog, closeDialog, toast}) {
  const home = document.querySelector('#home-view');
  const settings = document.querySelector('#settings-view');
  const homeTab = document.querySelector('#nav-home');
  const settingsTab = document.querySelector('#nav-settings');
  const heading = settings.querySelector('h1');
  const skip = document.querySelector('.skip');
  const languageValue = document.querySelector('#settings-language-value');
  const preferences = read(NOTIFICATIONS_KEY, {});
  const values = {};
  let homeScroll = 0;
  bindProfileEditor({settings});

  function updateLanguageLabels() {
    languageValue.textContent = LANGUAGES[getLanguage()];
    languageValue.lang = getLanguage();
    skip.textContent = translate(settings.hidden ? 'К новостям' : 'К настройкам');
  }

  document.addEventListener('timu:languagechange', updateLanguageLabels);
  updateLanguageLabels();

  document.querySelector('#settings-appearance').addEventListener('click', () => {
    toast(translate('Тёмная тема пока в разработке'));
  });

  document.querySelector('#settings-language').addEventListener('click', () => {
    const codes = Object.keys(LANGUAGES);
    const initial = getLanguage();
    const choices = codes.map(code => `<label class="settings-language-choice" lang="${code}" data-i18n-ignore>
      <input type="radio" name="language" value="${code}" ${code === initial ? 'checked' : ''}><span>${LANGUAGES[code]}</span>
    </label>`);
    openDialog(`<h2 id="dialog-title">${translate('Выбор языка')}</h2>
      <form id="language-form">
        <div class="settings-dialog-options" role="radiogroup" aria-labelledby="dialog-title" style="--option-index:${codes.indexOf(initial)}">${choices.join('')}</div>
        <button class="settings-apply" type="submit" disabled>${translate('Применить')}</button>
      </form>`);
    const form = document.querySelector('#language-form');
    const options = form.querySelector('.settings-dialog-options');
    const apply = form.querySelector('[type="submit"]');
    form.addEventListener('change', () => {
      const draft = form.elements.language.value;
      options.style.setProperty('--option-index', codes.indexOf(draft));
      apply.disabled = draft === initial;
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      setLanguage(form.elements.language.value);
      closeDialog();
    });
  });

  document.querySelector('#settings-sources').addEventListener('click', () => {
    openDialog(`<h2 id="dialog-title">${translate('Источники')}</h2>${renderSources(getLanguage())}`);
  });

  for (const control of settings.querySelectorAll('[data-notification]')) {
    const key = control.dataset.notification;
    values[key] = typeof preferences?.[key] === 'boolean' ? preferences[key] : control.getAttribute('aria-checked') === 'true';
    control.setAttribute('aria-checked', values[key]);
    control.addEventListener('click', () => {
      values[key] = !values[key];
      control.setAttribute('aria-checked', values[key]);
      save(NOTIFICATIONS_KEY, values);
    });
  }

  function selectTab(tab, selected) {
    tab.classList.toggle('selected', selected);
    if (selected) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  }

  function showSettings(open) {
    if (open) {
      homeScroll = window.scrollY;
      search.setEnabled(false);
      document.querySelector('#splash').classList.add('done');
    }
    document.body.classList.toggle('settings-open', open);
    home.hidden = open;
    settings.hidden = !open;
    selectTab(homeTab, !open);
    selectTab(settingsTab, open);
    skip.href = open ? '#settings-title' : '#feed';
    updateLanguageLabels();
    window.scrollTo({top: open ? 0 : homeScroll, behavior: 'instant'});
    if (open) heading.focus({preventScroll: true});
    else search.setEnabled(true);
  }

  settingsTab.addEventListener('click', () => {
    if (settings.hidden) showSettings(true);
  });
  homeTab.addEventListener('click', () => {
    if (settings.hidden) goTop();
    else showSettings(false);
  });
}
