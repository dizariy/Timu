import {english, englishPatterns} from './i18n-en.js';

const storageKey = 'timu.language';
const ignored = [
  '[data-i18n-ignore]', '[translate="no"]', '.news-open', '.company-row strong',
  '.modal-company h2', '.related-item strong', '.article-title', '.article-location [data-company]',
  '#dialog-content:has(.article-title) .article-body', '.currency-bank-heading h4',
  '.settings-source-list', 'script', 'style', 'textarea'
].join(',');
const attributes = ['aria-label', 'placeholder', 'title', 'alt'];
const translatedText = new WeakMap();
const translatedAttributes = new WeakMap();
const originalTitle = 'timu — Домашняя';
let language = 'ru';
let observer;

try {
  if (localStorage.getItem(storageKey) === 'en') language = 'en';
} catch {
  // The interface can still switch languages if browser storage is restricted.
}

export function getLanguage() {
  return language;
}

export function translate(text) {
  if (language === 'ru' || !text || !/[А-ЯЁа-яё]/.test(text)) return text;
  const phrase = text.trim();
  const replacement = (Object.hasOwn(english, phrase) ? english[phrase] : undefined) ??
    englishPatterns.find(([pattern]) => pattern.test(phrase))?.[1](phrase);
  return replacement ? text.replace(phrase, () => replacement) : text;
}

function translateProperty(current, previous) {
  const source = previous && current === previous.value ? previous.source : current;
  return {source, value: translate(source)};
}

function updateAttributes(element) {
  let saved = translatedAttributes.get(element);
  for (const attr of attributes) {
    const current = element.getAttribute(attr);
    if (current === null) continue;
    const next = translateProperty(current, saved?.[attr]);
    if (next.source !== next.value || saved?.[attr]) {
      if (!saved) {
        saved = {};
        translatedAttributes.set(element, saved);
      }
      saved[attr] = next;
    }
    if (next.value !== current) element.setAttribute(attr, next.value);
  }
}

function updateText(node) {
  if (!node.parentElement || node.parentElement.closest(ignored)) return;
  const current = node.nodeValue;
  const hint = node.parentElement.getAttribute('data-i18n');
  const next = hint ? {source: hint, value: translate(hint)} :
    translateProperty(current, translatedText.get(node));
  if (next.source !== next.value || translatedText.has(node)) translatedText.set(node, next);
  if (next.value !== current) node.nodeValue = next.value;
}

function updateTree(start) {
  if (start.nodeType === Node.TEXT_NODE) {
    updateText(start);
    return;
  }
  if (start.nodeType !== Node.ELEMENT_NODE || start.closest(ignored)) return;
  updateAttributes(start);
  const walker = document.createTreeWalker(start, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return node.nodeType === Node.ELEMENT_NODE && node.matches(ignored)
        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    }
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) updateText(node);
    else updateAttributes(node);
  }
}

function observe() {
  if (language === 'ru') return;
  observer.observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: attributes
  });
}

function makeFormatter(Format, options) {
  const formatters = {
    ru: new Format('ru-RU', options),
    en: new Format('en-GB', options)
  };
  return {
    format: value => formatters[language].format(value),
    formatToParts: value => formatters[language].formatToParts(value),
  };
}

export const localizedDate = options => makeFormatter(Intl.DateTimeFormat, options);
export const localizedNumber = options => makeFormatter(Intl.NumberFormat, options);

function refresh() {
  document.documentElement.lang = language;
  document.title = translate(originalTitle);
  observer.takeRecords();
  observer.disconnect();
  updateTree(document.body);
  observe();
}

export function initLanguage() {
  if (observer) return;
  observer = new MutationObserver(records => {
    observer.disconnect();
    for (const record of records) {
      if (record.type === 'childList') {
        for (const node of record.addedNodes) updateTree(node);
      } else if (record.type === 'characterData') updateText(record.target);
      else if (!record.target.closest(ignored)) updateAttributes(record.target);
    }
    observe();
  });
  refresh();
}

export function setLanguage(next) {
  if ((next !== 'ru' && next !== 'en') || next === language) return;
  language = next;
  try { localStorage.setItem(storageKey, next); }
  catch { /* Continue with the in-memory preference. */ }
  if (observer) refresh();
  else initLanguage();
  document.dispatchEvent(new CustomEvent('timu:languagechange', {detail: {language}}));
}
