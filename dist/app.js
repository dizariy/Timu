import {parsePriceCSV, calculateMetrics, createDemoSeries, selectPeriod} from './analytics.js';
import {loadStockHistory, stockHistory, supportsStockHistory} from './stock-history.js';
import {INTRO_HOLD_MS, chooseGradientPhase, createLiquidBanner} from './hero-gradient.js';
import {createCommodityPanel} from './commodities.js';
import {renderPurchaseOffers} from './commodity-offers.js';
import {createNewsFeed,normalizeNews} from './news-client.js';
import {normalizeNewsFilters,matchesNewsFilters,activeFilterCount,defaultNewsFilters,newsDay} from './news-filter.js';
import {createNewsFilterDialog} from './news-controls.js';
import {closeIcon,searchIcon,refreshIcon} from './ui-icons.js';
import {createNewsTranslations,needsTranslation} from './news-translation-client.js';
import {createCurrencyPanel} from './currency.js';
import {CHART_PERIODS,buildDotChartModel,renderDotChart,bindDotChartInspection,bindChartPeriodWheel} from './dot-chart.js';
import {animateDotChart} from './dot-chart-motion.js';
import {updateRollingPercent} from './rolling-percent.js';
import {installSoftScrollbars} from './soft-scrollbars.js';
import {createScrollSearch} from './scroll-search.js';
import {createFeedMotion} from './feed-motion.js';
import {bindSettings} from './settings.js';
import {getLanguage, initLanguage, localizedDate, localizedNumber} from './i18n.js';
import {NEWS_PRIORITY_LABELS} from './news-priority.js';
const translations=createNewsTranslations();
initLanguage();
let lastCurrencyStatus={};
let lastCommodityStatus={};
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const escape = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons = {bookmark:'<svg viewBox="0 0 24 24"><path d="M6.5 4.5h11v16L12 17l-5.5 3.5Z"/></svg>'};
const read = (k, fallback) => {try{return JSON.parse(localStorage.getItem(k)) ?? fallback}catch{return fallback}};
const save = (k,v) => {try{localStorage.setItem(k, JSON.stringify(v));return true}catch{return false}};
const state = {savedArticles:normalizeNews({news:read('timu.savedArticles',[])}),feedLimit:30,newsFilters:normalizeNewsFilters(read('timu.newsFilters',null)),news:[], companies:[], filter:'all', query:'', savedOnly:false, saved:new Set(read('timu.saved',[])), following:new Set(read('timu.following',['META','AAPL','NVDA','MSFT'])), imported:read('timu.histories',{}), period:'3M', symbol:null};
const dateFormat = localizedDate({day:'numeric',month:'short',timeZone:'UTC'});
const longDateFormat = localizedDate({day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const monthYearFormat = localizedDate({month:'short',year:'numeric',timeZone:'UTC'});
const numberFormat = localizedNumber({maximumFractionDigits:2,minimumFractionDigits:2});
const fmtDate = (date,year=false) => (year?longDateFormat:dateFormat).format(new Date(newsDay(date)+'T12:00:00Z')).replace(' г.','');
const fixed = n => numberFormat.format(n);
const companyKey = c => c.id || c.symbol;
const company = key => state.companies.find(c=>companyKey(c)===key) || state.companies.find(c=>c.symbol===key) || {id:key,symbol:key,name:key,colors:null,logo:null};
const unavailableMarks = new Set();
const hasBrand = c => Boolean(c.logo && !unavailableMarks.has(c.logo) && Array.isArray(c.colors) && c.colors.length===2);
const color = c => {const colors=hasBrand(c)?c.colors:['var(--timu-violet-bright)','var(--timu-violet-deep)'];return `--c1:${colors[0]};--c2:${colors[1]}`};
function logo(c){return hasBrand(c) ? `<img src="${escape(c.logo)}" alt="" loading="lazy" width="62" height="62">` : '<svg class="fallback-logo" viewBox="0 0 358 187" aria-hidden="true"><rect width="358" height="187" fill="currentColor" mask="url(#timu-mask)"/></svg>'}
function mini(c){return `<span class="company-mini ${hasBrand(c)?'':'missing-brand'}" style="${color(c)}">${logo(c)}</span>`}
function row(c){return `<button class="company-row" data-company="${escape(companyKey(c))}" aria-label="Открыть ${escape(c.name)}">${mini(c)}<span><strong>${escape(c.name)}</strong><small>${escape(c.symbol)} · ${c.exchange||'NASDAQ'}</small></span></button>`}
function companyNameMark(name) {
  const compact = name.length > 32 ? ' compact' : '';
  return `<span class="company-name-mark${compact}" translate="no" aria-hidden="true"><strong>${escape(name)}</strong><svg viewBox="0 0 358 187"><rect width="358" height="187" fill="currentColor" mask="url(#timu-mask)"/></svg></span>`;
}
function card(n) {
  const text = getLanguage() === 'ru' ? translations.peek(n) || n : n;
  const c = company(n.companyId || n.symbol);
  const companyName = c.name && c.name !== c.id && c.name !== c.symbol ? c.name : n.company || c.name;
  const saved = state.saved.has(n.id);
  const added = n.addedAt || n.publishedAt;
  const label = NEWS_PRIORITY_LABELS[n.priority] || NEWS_PRIORITY_LABELS.ordinary;
  const note = n.priorityNote ? ` · ${n.priorityNote}` : '';
  return `<article data-news-id="${escape(n.id)}" class="news-card ${n.symbol === 'META' ? 'meta' : ''} ${hasBrand(c) ? '' : 'missing-brand'}" style="${color(c)}">
    <button class="company-logo-button" data-company="${escape(n.companyId || n.symbol)}" data-company-name="${escape(companyName)}" aria-label="График и новости ${escape(companyName)}">${hasBrand(c) ? logo(c) : companyNameMark(companyName)}</button>
    <div class="card-body">
      <div class="card-pills"><time class="pill date priority-${n.priority || 'ordinary'}" datetime="${added}" title="${escape(label + note)}" aria-label="${label}. Добавлено ${fmtDate(added,true)}">${fmtDate(added)}</time></div>
      <button class="news-open" data-news="${n.id}"><h3>${escape(text.title)}</h3><p>${escape(text.summary)}</p></button>
      <div class="card-footer"><span>${escape(n.source)}</span><button class="bookmark" data-save="${n.id}" aria-label="${saved ? 'Удалить из сохранённого' : 'Сохранить новость'}" aria-pressed="${saved}">${icons.bookmark}</button></div>
    </div>
  </article>`;
}
const commodityPanel=createCommodityPanel($('#commodities'),{
  externalControls: true,
  openDialog,
  getDialogContent:()=>$('#dialog-content'),
  renderPurchaseOffers,
  onStatus:status=>{lastCommodityStatus=status;renderDataStatus('commodities')},
});
const currencyPanel=createCurrencyPanel($('#currency'),{
  externalControls: true,
  onStatus:status=>{lastCurrencyStatus=status;renderDataStatus('currency')},
});
function renderFeed(){
  const commodity=state.filter==='commodities',currency=state.filter==='currency',market=commodity||currency;
  commodityPanel.setActive(commodity);commodityPanel.setQuery(state.query);currencyPanel.setActive(currency);currencyPanel.setQuery(state.query);renderDataStatus();
  const searchLabel=currency?'Найти банк или город':commodity?'Найти металл или сырьё':'Найти компанию или событие';$('#search').placeholder=searchLabel;$('#search').setAttribute('aria-label',searchLabel);
  if(market)return;
  const q=state.query.toLocaleLowerCase('ru');
  const list=state.news.filter(n=>(state.filter==='all'||n.category===state.filter||n.priority===state.filter)&&(!state.savedOnly||state.saved.has(n.id))&&matchesNewsFilters(n,state.newsFilters)&&(!q||`${n.title} ${n.summary} ${translations.peek(n)?.title||''} ${translations.peek(n)?.summary||''} ${n.company} ${n.symbol}`.toLocaleLowerCase('ru').includes(q)));
  $('#feed').innerHTML=list.length?list.slice(0,state.feedLimit).map(card).join(''):`<div class="empty"><strong>${state.savedOnly?'Пока нет сохранённых новостей':'По этим условиям новостей нет'}</strong><span>${state.savedOnly?'Нажмите на закладку в карточке.':'Измените цвет, дату или запрос.'}</span><button data-reset>Показать все события</button></div>`;
  $('#result-label').textContent=`${state.savedOnly?'Сохранённое':'События компаний'} · ${list.length}`;
  $('#feed-more').hidden=list.length<=state.feedLimit;
  $('#company-results').innerHTML=q?state.companies.filter(c=>`${c.name} ${c.symbol} ${c.aliases||''}`.toLocaleLowerCase('ru').includes(q)).slice(0,5).map(row).join(''):'';
  $('#saved-toggle').setAttribute('aria-pressed',state.savedOnly);$('#saved-toggle').style.color=state.savedOnly?'var(--active-purple)':'';
  const count=activeFilterCount(state.newsFilters);$('#news-filter-label').textContent=count?`Фильтр · ${count}`:'Фильтр';$('#news-filter').setAttribute('aria-pressed',count>0);$('#filter-summary').textContent=count?'Условия применены':'';
}
function renderCompanies(){const list=state.companies.filter(c=>state.following.has(companyKey(c)));$('#company-list').innerHTML=(list.length?list:state.companies.slice(0,4)).slice(0,6).map(row).join('')}
let toastTimer;function toast(message){const host=dialog.open?dialog:document.body;host.append($('#toast'));$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200)}
let returnFocus,dialogGeneration=0;const dialog=$('#detail-dialog');
const dialogScroll=dialog.querySelector('.dialog-scroll');
dialogScroll.tabIndex=-1;
dialogScroll.autofocus=true;
const softScrollbars=installSoftScrollbars(dialog);
const premiumMotion = matchMedia('(prefers-reduced-motion: reduce)');
const premiumRest = {opacity: 1, translate: '0 0', scale: 1};
const premiumOffset = {opacity: 0, translate: '0 12px', scale: .97};
let premiumEnter, premiumExit;

function openDialog(html, {premium = false} = {}) {
  dialogGeneration++;
  returnFocus = dialog.open ? returnFocus : document.activeElement;
  premiumEnter?.cancel();
  premiumExit?.cancel();
  premiumEnter = premiumExit = null;
  dialog.classList.toggle('premium-dialog', premium);
  dialog.classList.remove('premium-closing');
  $('#dialog-content').innerHTML = html;
  if (!dialog.open) {
    dialog.showModal();
    document.body.classList.add('no-scroll');
  }
  if (premium && !premiumMotion.matches) {
    premiumEnter = dialog.animate([premiumOffset, premiumRest], {
      duration: 280, easing: 'cubic-bezier(.22,.62,.25,1)'
    });
  }
  dialogScroll.scrollTop = 0;
  softScrollbars.refresh();
  dialogScroll.focus({preventScroll:true});
}

function finishDialogClose() {
  dialog.close();
  premiumEnter?.cancel();
  premiumExit?.cancel();
  premiumEnter = premiumExit = null;
  dialog.classList.remove('premium-closing');
  document.body.classList.remove('no-scroll');
  if (catalogButton.getAttribute('aria-expanded') === 'true') showSectionSelection();
  returnFocus?.focus({preventScroll: true});
}

function closeDialog() {
  if (!dialog.open || premiumExit) return;
  dialogGeneration++;
  if (!dialog.classList.contains('premium-dialog') || premiumMotion.matches) {
    finishDialogClose();
    return;
  }
  const {opacity, translate, scale} = getComputedStyle(dialog);
  premiumEnter?.cancel();
  dialog.classList.add('premium-closing');
  premiumExit = dialog.animate([{opacity, translate, scale}, premiumOffset], {
    duration: 210, easing: 'cubic-bezier(.4,0,.7,1)', fill: 'forwards'
  });
  premiumExit.onfinish = finishDialogClose;
}
$('#dialog-close').addEventListener('click',closeDialog);dialog.addEventListener('cancel',event=>{event.preventDefault();closeDialog()});dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog()}});
function openNews(id){
  const n=state.news.find(n=>n.id===id);if(!n)return;
  const russianUI = getLanguage() === 'ru';
  let translated = translations.peek(n);
  let showTranslated = russianUI && Boolean(translated), loading = false;
  const foreign = needsTranslation(n), text = showTranslated ? translated : n;
  const initialStatus = showTranslated ? 'Перевод · ' + escape(translated.provider) : 'Оригинальный текст';
  openDialog(`<p class="eyebrow article-location"><button class="inline-link" data-company="${escape(n.companyId||n.symbol)}">${escape(n.company)}</button><span aria-hidden="true">/</span><button class="inline-link" id="article-catalog">Компании</button></p><h2 id="dialog-title" class="article-title">${escape(text.title)}</h2><p class="data-note">${fmtDate(n.publishedAt,true)} · ${escape(n.source)}</p><div class="translation-tools" ${foreign?'':'hidden'}><span id="translation-status" role="status">${initialStatus}</span><button id="translation-toggle">${showTranslated?'Оригинал':'На русском'}</button></div><p class="article-body">${escape(text.summary)}</p><div class="context-box"><strong>Почему это имеет значение</strong>${escape(n.relevance)}<p class="priority-reason"><b>${NEWS_PRIORITY_LABELS[n.priority] || NEWS_PRIORITY_LABELS.ordinary}</b> · ${escape(n.priorityNote || 'Категория определена по содержанию публикации.')}</p><p class="impact-explanation impact-${n.impact||'neutral'}">${escape(n.impactNote||'Направление влияния не установлено.')}</p></div><a class="primary-link" href="${escape(n.url)}" target="_blank" rel="noopener noreferrer">Читать первоисточник</a><button class="text-button" data-company="${escape(n.companyId||n.symbol)}">История ${escape(n.company)}</button>`);
  const generation=dialogGeneration,current=()=>dialog.open&&generation===dialogGeneration;
  $('#article-catalog').onclick=openCatalog;
  const showLanguage=()=>{
    if(!current())return;const visible=showTranslated&&translated?translated:n;
    $('#dialog-title').textContent=visible.title;$('.article-body').textContent=visible.summary;
    $('#translation-toggle').textContent=showTranslated?'Оригинал':russianUI?'Перевод':'На русском';
    $('#translation-status').textContent=showTranslated?'Перевод · '+translated.provider+' · сверьте важные детали с оригиналом':'Оригинальный текст';
  };
  const requestTranslation=async()=>{
    if(loading)return;loading=true;$('#translation-toggle').disabled=true;$('#translation-status').textContent='Переводим на русский…';
    const result=await translations.translate(n);loading=false;if(!current())return;
    $('#translation-toggle').disabled=false;
    if(result.translated){translated=result;showTranslated=true;showLanguage();const card=$$('.news-card').find(el=>el.dataset.newsId===id);if(card&&russianUI){card.querySelector('h3').textContent=result.title;card.querySelector('.news-open p').textContent=result.summary}}
    else{$('#translation-status').textContent=result.status==='quota'?'Лимит перевода исчерпан. Показан оригинал.':'Перевод временно недоступен. Показан оригинал.';$('#translation-toggle').textContent='Повторить'}
  };
  $('#translation-toggle').onclick=()=>{if(translated){showTranslated=!showTranslated;showLanguage()}else requestTranslation()};
  if(foreign&&!translated&&russianUI)requestTranslation();else if(translated)showLanguage();
}
function seriesFor(symbol) {
  const imported = state.imported[symbol];
  if (imported?.points?.length >= 2) return imported;
  if (supportsStockHistory(symbol)) return stockHistory(symbol);
  return {points:createDemoSeries(symbol), demo:true, adjusted:false};
}

function openCompany(symbol) {
  state.symbol = companyKey(company(symbol));
  state.period = '3M';
  renderCompany();
}

function describeSeries(series) {
  const label = series.demo
    ? 'Демонстрационный индекс · не биржевые котировки'
    : series.kind === 'stock-snapshot'
      ? `<span>Исторические цены закрытия · USD</span> · <a class="inline-link" href="${series.sourceUrl}" target="_blank" rel="noopener noreferrer">BigCapital.org</a> · <a class="inline-link" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a><br><span>Выборка из архива SEC с поправкой на сплиты. Есть пропуски торговых дней и задержка публикации.</span>`
      : 'Ваш CSV · ' + (series.adjusted ? 'скорректированное закрытие' : 'закрытие без поправки на сплиты и дивиденды');
  return `${label}<br><span>Период данных: ${fmtDate(series.points[0].date,true)} — ${fmtDate(series.points.at(-1).date,true)}</span>`;
}

function renderCompany() {
  const c = company(state.symbol);
  const symbol = companyKey(c);
  const series = seriesFor(symbol);
  const following = state.following.has(symbol);
  const related = state.news.filter(n => (n.companyId || n.symbol) === symbol || n.relatedCompanyIds?.includes(symbol));
  openDialog(`
    <div class="modal-company">${mini(c)}<div><h2 id="dialog-title">${escape(c.name)}</h2><p>${escape(c.symbol)} · ${escape(c.exchange || 'NASDAQ')}</p></div>
      <button class="round raised watch-button" id="follow-company" aria-label="${following ? 'Убрать из наблюдения' : 'Добавить в наблюдение'}" aria-pressed="${following}">${icons.bookmark}</button></div>
    <div id="company-history-source" class="mode-tag">${series ? describeSeries(series) : 'Загружаем историю цен…'}</div>
    <div id="chart-block"></div>
    <div class="data-actions">
      <button class="small-button" id="import-csv">Загрузить историю CSV</button>
      ${state.imported[symbol]?.points?.length >= 2 ? '<button class="small-button" id="reset-data">Убрать импорт</button>' : ''}
      <button class="small-button" id="explain-metrics">О расчётах</button>
      <input type="file" class="file-input" id="csv-file" accept=".csv,text/csv" aria-label="Файл истории цен">
    </div>
    <p class="import-help">CSV: date, adjusted_close (или close). Даты YYYY-MM-DD. Данные сохраняются только в этом браузере.</p>
    <h3 class="modal-subtitle">Публикации компании <span class="muted">· ${related.length}</span></h3>
    ${related.length ? related.map(n => `<button class="related-item" data-news="${escape(n.id)}"><span>${fmtDate(n.publishedAt,true)} · ${escape(n.category)}</span><strong>${escape(n.title)}</strong></button>`).join('')
      : '<p class="analytics-explainer">В текущей подборке нет публикаций этой компании.</p>'}
  `);
  if (series) renderChart();
  else {
    const generation = dialogGeneration;
    const source = $('#company-history-source');
    const chart = $('#chart-block');
    const current = () => dialog.open && generation === dialogGeneration;
    async function readHistory() {
      source.textContent = 'Загружаем историю цен…';
      try {
        const history = await loadStockHistory(symbol);
        if (!current()) return;
        source.innerHTML = describeSeries(history);
        chart.replaceChildren();
        renderChart();
      } catch {
        if (!current()) return;
        source.textContent = 'Не удалось загрузить историю цен.';
        chart.innerHTML = '<button type="button" class="small-button" id="retry-history">Повторить</button>';
        chart.querySelector('button').onclick = () => {
          chart.replaceChildren();
          readHistory();
        };
      }
    }
    readHistory();
  }
  $('#follow-company').onclick = () => {
    const watch = $('#follow-company');
    if (state.following.has(symbol)) state.following.delete(symbol);
    else state.following.add(symbol);
    save('timu.following',[...state.following]);
    renderCompanies();
    watch.setAttribute('aria-pressed',state.following.has(symbol));
    watch.setAttribute('aria-label',state.following.has(symbol) ? 'Убрать из наблюдения' : 'Добавить в наблюдение');
    toast(state.following.has(symbol) ? 'Компания добавлена в наблюдение' : 'Компания убрана из наблюдения');
  };
  $('#import-csv').onclick = () => $('#csv-file').click();
  $('#csv-file').onchange = importCSV;
  $('#reset-data')?.addEventListener('click', () => {
    delete state.imported[symbol];
    save('timu.histories',state.imported);
    renderCompany();
    toast('Импорт удалён');
  });
  $('#explain-metrics').onclick = () => showInfo('metrics');
}
const chartPeriodLabels = {'1M':'1М','3M':'3М','1Y':'1Г','ALL':'Всё'};
const wheelPeriods = CHART_PERIODS.slice(0, 3);
const wheelBoundCharts = new WeakSet();

function renderChart() {
  const series = seriesFor(state.symbol);
  let points = selectPeriod(series.points, state.period);
  if (points.length < 2) {
    points = series.points;
    state.period = 'ALL';
    toast('В выбранном окне мало данных. Показана вся история.');
  }
  const metrics = calculateMetrics(points);
  const last = points.at(-1);
  const unit = series.currency || (series.demo ? 'п.' : 'ед.');
  const description = series.demo ? 'Условный индекс, начало = 100'
    : series.kind === 'stock-snapshot' ? 'Закрытие с поправкой на сплиты' : 'Цена из вашего файла';
  const first = points[0].date;
  const yearsApart = Number(last.date.slice(0, 4)) - Number(first.slice(0, 4));
  const chartDate = (date, full) => full || yearsApart < 2 ? fmtDate(date, full)
    : monthYearFormat.format(new Date(date + 'T12:00:00Z')).replace(' г.', '');
  const countLabel = `${points.length} наблюдений · ${fmtDate(first, yearsApart > 0)} — ${fmtDate(last.date, yearsApart > 0)}`;
  const model = buildDotChartModel(points);
  const block = $('#chart-block');
  const metricCards = [
    ['Лучшее изменение', metrics.bestDay],
    ['Худшее изменение', metrics.worstDay],
  ];
  const explanation = series.demo
    ? 'Расчёты показаны на синтетическом ряду. Загрузите историю для анализа компании.'
    : `Рост в ${(metrics.upShare * 100).toFixed(1).replace('.', ',')}% интервалов (${metrics.observations} изменений). Это историческая частота, а не вероятность роста завтра. При пропуске торговых сессий изменения рассчитаны между соседними наблюдениями.`;

  // Keep the period controls mounted so the indicator can slide and focus survives.
  if (!block.hasChildNodes()) {
    block.innerHTML = `
      <div class="quote-row">
        <div class="quote-main">
          <strong><span data-chart-price></span><span class="quote-unit"></span></strong>
          <span class="change"><span data-rolling-number></span><small>за период</small></span>
        </div>
        <small data-chart-description></small>
      </div>
      <div class="periods chart-period-switch" role="group" aria-label="Период графика">
        ${CHART_PERIODS.map(period => `<button type="button" data-period="${period}">${chartPeriodLabels[period]}</button>`).join('')}
      </div>
      <div data-chart-history></div>
      <div class="metrics">${metricCards.map(([label]) =>
        `<div class="metric"><span>${label}</span><strong><span data-rolling-number></span></strong></div>`,
      ).join('')}</div>
      <p class="analytics-explainer"></p>`;
    block.querySelector('.periods').addEventListener('click', event => {
      const button = event.target.closest('[data-period]');
      if (!button || state.period === button.dataset.period) return;
      state.period = button.dataset.period;
      renderChart();
      if (state.period !== button.dataset.period) {
        block.querySelector('[data-period][aria-pressed="true"]')?.focus({preventScroll:true});
      }
    });
  }
  const periodTabs = block.querySelector('.periods');
  periodTabs.style.setProperty('--period-index', CHART_PERIODS.indexOf(state.period));
  for (const button of periodTabs.querySelectorAll('[data-period]')) {
    const selected = button.dataset.period === state.period;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-pressed', String(selected));
  }
  block.querySelector('[data-chart-price]').textContent = fixed(last.close);
  block.querySelector('.quote-unit').textContent = ' ' + unit;
  block.querySelector('[data-chart-description]').textContent = `${description} · ${fmtDate(last.date)}`;
  updateRollingPercent(block.querySelector('.quote-main .change'), metrics.totalReturn);
  block.querySelectorAll('.metric strong').forEach((metric, index) => {
    updateRollingPercent(metric, metricCards[index][1]);
  });
  block.querySelector('.analytics-explainer').textContent = explanation;
  block.querySelector('[data-chart-history]').innerHTML = `
    <div class="chart-wrap">${renderDotChart(points, {formatDate: chartDate, formatValue: fixed, model})}</div>
    <div class="chart-tooltip" id="chart-tooltip">${countLabel}</div>`;

  const svg = block.querySelector('#price-chart');
  animateDotChart(block, svg, model);
  const tooltip = block.querySelector('#chart-tooltip');
  bindDotChartInspection(svg, {
    points, model,
    onInspect: point => { tooltip.textContent = `${fmtDate(point.date,true)} · ${fixed(point.close)} ${unit}`; },
    onReset: () => { tooltip.textContent = countLabel; },
  });
  if (!wheelBoundCharts.has(block)) {
    wheelBoundCharts.add(block);
    bindChartPeriodWheel(block, direction => {
      const current = state.period === 'ALL' ? wheelPeriods.length : wheelPeriods.indexOf(state.period);
      const next = wheelPeriods[current + direction];
      if (!next) return;
      const currentSeries = seriesFor(state.symbol);
      if (selectPeriod(currentSeries.points, next).length < 2) return;
      const chartFocused = document.activeElement === block.querySelector('#price-chart');
      state.period = next;
      renderChart();
      if (chartFocused) block.querySelector('#price-chart').focus({preventScroll:true});
    });
  }
}
async function importCSV(e){const targetSymbol=state.symbol;const file=e.target.files?.[0];if(!file)return;if(file.size>1500000){toast('Файл слишком большой. Максимум 1,5 МБ.');return}try{const parsed=parsePriceCSV(await file.text());if(parsed.points.length<2)throw Error('Для графика нужны минимум две даты.');state.imported[targetSymbol]={...parsed,name:file.name,demo:false};const persisted=save('timu.histories',state.imported);if(dialog.open&&state.symbol===targetSymbol)renderCompany();toast(persisted?'История загружена — статистика пересчитана':'История загружена на эту сессию; хранилище заполнено')}catch(error){toast(error.message||'Не удалось прочитать CSV')}}
function showInfo(section='data'){openDialog(`<h2 id="dialog-title">${section==='metrics'?'Как читается история':'Данные в timu'}</h2><div class="info-prose"><p>Лента автоматически получает публикации из подключённых источников и сопоставляет их с каталогом США и Московской биржи. У каждой публикации есть дата и первоисточник. Полнота новостей по каждому эмитенту зависит от источников; при потере связи остаётся сохранённая лента.</p><h3>Котировки и графики</h3><p>Для ряда крупных компаний США доступна многолетняя история закрытия с указанием источника. Для других бумаг доступен демонстрационный индекс. В карточку любой компании можно загрузить свой CSV.</p><h3>Что мы рассчитываем</h3><p>Изменение за период: последняя цена / первая − 1. Просадка: самое большое падение от предыдущего максимума. Лучшее и худшее изменение считаются между соседними наблюдениями. Доля растущих интервалов: число положительных изменений / число всех изменений.</p><p>Для сопоставимой истории выбирайте скорректированные цены: обычное закрытие может содержать скачки из-за дробления акций. Валюта и периодичность определяются вашим файлом.</p><h3>Вероятности и реакция на новости</h3><p>Частота роста в прошлом не равна вероятности роста завтра. Для оценки реакции на похожие события нужны размеченные даты публикаций, биржевой календарь, скорректированные цены и сравнение с индексом. Без этих данных timu не показывает прогноз.</p><p>Следующий этап — подключение поставщика истории акций и проверка модели на отдельном историческом периоде. Приоритет новости определяется по описанному событию. Оценка возможного влияния на цену показана отдельно.</p><h3>Визуальные материалы</h3><p>Брендовые знаки — библиотека <a href="https://github.com/simple-icons/simple-icons" target="_blank" rel="noopener">Simple Icons</a>. В ленте компании без логотипа обозначены названием и подписью timu.</p><button class="small-button" id="replay-intro">Повторить заставку</button></div>`);$('#replay-intro').onclick=()=>{closeDialog();window.scrollTo({top:0,behavior:'instant'});intro(true)}}
const sectionSwitch = $('.filters');
const sectionButtons = [...sectionSwitch.querySelectorAll('button')];
const catalogButton = $('#catalog-open');
const moveFeed = createFeedMotion($('.feed-section'));

function showSectionSelection(catalogOpen = false) {
  const activeSection = sectionButtons.find(button => button.dataset.filter === state.filter);
  const selected = catalogOpen ? catalogButton : activeSection;
  sectionSwitch.style.setProperty('--period-index', sectionButtons.indexOf(selected));
  for (const button of sectionButtons) {
    button.classList.toggle('active', button === selected);
    button.setAttribute('aria-pressed', String(button === selected));
  }
  catalogButton.setAttribute('aria-expanded', String(catalogOpen));
  moveFeed(sectionButtons.indexOf(activeSection));
}

document.addEventListener('click',e=>{const c=e.target.closest('[data-company]'),n=e.target.closest('[data-news]'),s=e.target.closest('[data-save]'),f=e.target.closest('[data-filter]');if(c)openCompany(c.dataset.company);else if(n)openNews(n.dataset.news);else if(s){const id=s.dataset.save;state.saved.has(id)?state.saved.delete(id):state.saved.add(id);save('timu.saved',[...state.saved]);state.savedArticles=state.news.filter(n=>state.saved.has(n.id));save('timu.savedArticles',state.savedArticles);renderFeed();toast(state.saved.has(id)?'Сохранено':'Удалено из сохранённого')}else if(f){state.feedLimit=30;state.filter=f.dataset.filter;showSectionSelection();renderFeed()}else if(e.target.closest('[data-reset]')){state.query='';state.filter='all';state.savedOnly=false;state.feedLimit=30;state.newsFilters=defaultNewsFilters();save('timu.newsFilters',state.newsFilters);$('#search').value='';showSectionSelection();renderFeed()}});
$('#saved-toggle').onclick=()=>{if(['commodities','currency'].includes(state.filter)){state.filter='all';state.savedOnly=true;showSectionSelection()}else state.savedOnly=!state.savedOnly;renderFeed()};
let catalogPromise,fullCatalogLoaded=false,catalogQuery='',catalogMarket='all',catalogLimit=60;
async function ensureCatalog(){if(fullCatalogLoaded)return;if(catalogPromise)return catalogPromise;catalogPromise=(async()=>{const r=await fetch('assets/companies.json');if(!r.ok)throw Error('Каталог пока недоступен');const data=await r.json();state.companies=Array.isArray(data)?data:data.companies;fullCatalogLoaded=true;renderCompanies();renderFeed()})();try{await catalogPromise}catch(error){catalogPromise=null;throw error}}
async function openCatalog(){showSectionSelection(true);catalogQuery='';catalogMarket='all';catalogLimit=60;openDialog('<h2 id="dialog-title">Компании</h2><div class="loading-card">Загружаем каталог…</div>');const requestGeneration=dialogGeneration;try{await ensureCatalog();if(!dialog.open||requestGeneration!==dialogGeneration)return;$('#dialog-content').innerHTML=`<h2 id="dialog-title">Компании</h2><p class="catalog-caption">США и Московская биржа · ${state.companies.length.toLocaleString('ru-RU')} бумаг</p><div class="catalog-search-shell">${searchIcon}<input class="catalog-search" id="catalog-search" type="search" aria-label="Поиск в каталоге" placeholder="Название или тикер" autocomplete="off"><button class="close-control" id="catalog-clear" aria-label="Очистить поиск компаний" disabled>${closeIcon}</button></div><div class="catalog-markets chart-period-switch" role="group" aria-label="Рынок"><button type="button" aria-pressed="true" data-market="all">Все</button><button type="button" aria-pressed="false" data-market="US">США</button><button type="button" aria-pressed="false" data-market="RU">Мосбиржа</button></div><p class="catalog-count" id="catalog-count"></p><div id="catalog-rows"></div><button id="catalog-more" class="small-button">Показать ещё</button>`;$('#catalog-search').oninput=e=>{catalogQuery=e.target.value.trim().toLocaleLowerCase('ru');catalogLimit=60;$('#catalog-clear').disabled=!e.target.value;renderCatalogRows()};$('#catalog-clear').onclick=()=>{$('#catalog-search').value='';catalogQuery='';catalogLimit=60;$('#catalog-clear').disabled=true;renderCatalogRows();$('#catalog-search').focus()};bindCatalogMarkets();$('#catalog-more').onclick=()=>{catalogLimit+=60;renderCatalogRows()};renderCatalogRows()}catch(error){if(!dialog.open||requestGeneration!==dialogGeneration)return;$('#dialog-content').innerHTML='<h2 id="dialog-title">Каталог не загрузился</h2><p class="article-body">Проверьте соединение и попробуйте ещё раз.</p>'}}
function renderCatalogRows(){const list=state.companies.filter(c=>(catalogMarket==='all'||c.market===catalogMarket||(!c.market&&catalogMarket==='US'))&&(!catalogQuery||`${c.name} ${c.symbol} ${c.aliases||''}`.toLocaleLowerCase('ru').includes(catalogQuery)));$('#catalog-rows').innerHTML=list.slice(0,catalogLimit).map(row).join('')||'<div class="empty">Ничего не найдено</div>';$('#catalog-count').textContent=`Найдено ${list.length.toLocaleString('ru-RU')} · показано ${Math.min(list.length,catalogLimit)}`;$('#catalog-more').hidden=list.length<=catalogLimit}
function bindCatalogMarkets() {
  const switcher = $('.catalog-markets');
  const buttons = [...switcher.querySelectorAll('button')];
  switcher.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.dataset.market === catalogMarket) return;
    catalogMarket = button.dataset.market;
    catalogLimit = 60;
    switcher.style.setProperty('--period-index', buttons.indexOf(button));
    for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
    renderCatalogRows();
  });
}
$('#all-companies').onclick=openCatalog;catalogButton.onclick=openCatalog;
$('#nav-learning').addEventListener('click', () => {
  openDialog(`<div class="premium-preview">
    <div class="premium-heading">
      <span class="premium-section">Обучение</span>
      <h2 id="dialog-title" translate="no">Timu Premium</h2>
    </div>
    <div class="premium-copy">
      <p class="premium-description">Разбирайтесь в рыночных новостях и учитесь оценивать, как события могут повлиять на цену акций.</p>
      <p id="premium-note">Подписка на обучение ещё в разработке. Цены появятся, когда раздел будет готов.</p>
      <fieldset class="premium-terms" aria-describedby="premium-note"><legend>Срок подписки</legend>
        ${[3, 6, 12].map(months =>
          `<label><input type="radio" name="premium-term" value="${months}" ${months === 3 ? 'checked' : ''}><span>${months} ${months === 3 ? 'месяца' : 'месяцев'}</span></label>`
        ).join('')}
      </fieldset>
    </div>
  </div>`, {premium:true});
});
const goTop=()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
$('#dialog-close').innerHTML=closeIcon;
$('#search-close').innerHTML=closeIcon;
$('#search-close').setAttribute('aria-label','Очистить или свернуть поиск');
$('#news-refresh').innerHTML=refreshIcon;
const search = createScrollSearch({
  dialog,
  applyQuery(query) {
    state.feedLimit = 30;
    state.query = query;
    renderFeed();
  }
});
bindSettings({search, read, save, goTop, openDialog, closeDialog, toast});
const hero = $('#hero');
const brand = $('#brand');
const liquidBanner = createLiquidBanner(hero);
const welcome = $('#welcome-dialog');
const welcomeMark = welcome.querySelector('.welcome-brand');
const welcomeMarkSlot = welcome.querySelector('.welcome-brand-slot');
const welcomeCheck = $('#welcome-check');
const welcomeConfirm = $('.welcome-confirm');
const welcomePreview = $('#welcome-preview');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const welcomeAcceptanceKey = 'timu.welcomeAccepted';
let welcomeAccepted = read(welcomeAcceptanceKey, false) === true;
let introRunning = false;
let previewTimer, bannerTimer, replayTimer, markFlight;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function updateWelcomeAction() {
  brand.setAttribute('aria-label', welcomeAccepted ? 'timu — повторить заставку' : 'timu — открыть приветствие');
}

function resetWelcomeControls() {
  welcomeCheck.checked = false;
  welcomeConfirm.disabled = true;
  welcomePreview.hidden = true;
}

function markPose(element) {
  return {box: element.getBoundingClientRect(), color: getComputedStyle(element).color};
}

function dockWelcomeMark() {
  markFlight?.cancel();
  markFlight = null;
  welcomeMarkSlot.append(welcomeMark);
  welcomeMark.removeAttribute('style');
}

// Keep the moving wordmark in the dialog's top layer, outside the scrolling sheet.
function flyWelcomeMark(from, target, color, duration, onLand) {
  dockWelcomeMark();
  if (reducedMotion.matches) {
    onLand?.();
    return;
  }
  const to = target.getBoundingClientRect();
  welcome.append(welcomeMark);
  Object.assign(welcomeMark.style, {
    left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px'
  });
  const first = from.box;
  const offset = `translate(${first.left - to.left}px, ${first.top - to.top}px) scale(${first.width / to.width}, ${first.height / to.height})`;
  markFlight = welcomeMark.animate([
    {transform: offset, color: from.color},
    {transform: 'none', color}
  ], {duration, easing: 'cubic-bezier(.45,.02,.22,1)', fill: 'both'});
  markFlight.onfinish = () => {
    dockWelcomeMark();
    onLand?.();
  };
}
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) markFlight?.finish();
});

function showWelcome(from = markPose(brand)) {
  if (welcome.open) return;
  resetWelcomeControls();
  welcome.classList.remove('welcome-arriving', 'welcome-leaving');
  search.setEnabled(false);
  welcome.showModal();
  previewTimer = setTimeout(() => { welcomePreview.hidden = false; }, 10_000);
  welcome.scrollTop = 0;
  const purple = getComputedStyle(welcomeMark).color;
  flyWelcomeMark(from, welcomeMarkSlot, purple, 1000);
  welcome.classList.add('welcome-arriving');
}

function dismissWelcome(accept = false) {
  if (!welcome.open || welcome.classList.contains('welcome-leaving')) return;
  if (accept) {
    if (!welcomeCheck.checked) return;
    welcomeAccepted = true;
    save(welcomeAcceptanceKey, true);
    updateWelcomeAction();
  }
  clearTimeout(previewTimer);
  const from = markPose(welcomeMark);
  welcome.classList.add('welcome-leaving');
  revealBanner();
  flyWelcomeMark(from, brand, '#fff', 800, () => welcome.close());
}
welcomeCheck.addEventListener('change', () => {
  welcomeConfirm.disabled = !welcomeCheck.checked;
});
welcomeConfirm.addEventListener('click', () => dismissWelcome(true));
welcomePreview.addEventListener('click', () => dismissWelcome());
welcome.addEventListener('cancel', event => {
  event.preventDefault();
  dismissWelcome();
});
welcome.addEventListener('close', () => {
  if (welcome.open) return;
  clearTimeout(previewTimer);
  dockWelcomeMark();
  resetWelcomeControls();
  search.setEnabled(true);
  brand.focus({preventScroll: true});
});
updateWelcomeAction();

function revealBanner() {
  clearTimeout(bannerTimer);
  if (hero.classList.contains('banner-visible')) return;
  liquidBanner.reveal();
  hero.classList.add('banner-visible');
  hero.dataset.bannerShownAt = String(Math.round(performance.now()));
  brand.classList.add('light');
  brand.dataset.tone = 'light';
}

async function intro(replay = false) {
  if (introRunning || welcome.open) return;
  introRunning = true;
  const splash = $('#splash');
  const needsWelcome = !replay && !welcomeAccepted;
  const firstMark = needsWelcome ? markPose(brand) : null;
  brand.style.transition = 'none';
  hero.classList.remove('banner-visible');
  const previousPhase = hero.hasAttribute('data-gradient-phase')
    ? Number(hero.dataset.gradientPhase)
    : read('timu.gradientPhase', null);
  const phase = chooseGradientPhase(previousPhase);
  liquidBanner.reset(phase);
  save('timu.gradientPhase', phase);
  brand.classList.remove('light', 'landed');
  brand.dataset.tone = 'dark';
  splash.classList.remove('done');
  brand.style.transform = 'none';

  if (needsWelcome) {
    splash.classList.add('done');
    showWelcome(firstMark);
    liquidBanner.prepare();
  } else if (!reducedMotion.matches) {
    const bounds = brand.getBoundingClientRect();
    const dx = innerWidth / 2 - (bounds.left + bounds.width / 2);
    const dy = innerHeight / 2 - (bounds.top + bounds.height / 2);
    brand.style.transform = `translate(${dx}px, ${dy}px) scale(1.6)`;
    await wait(replay ? 80 : 200);
    brand.style.transition = 'transform 1150ms cubic-bezier(.76,0,.19,1)';
    splash.classList.add('done');
    brand.style.transform = 'translate(0,0) scale(1)';
    await wait(1150);
  } else {
    splash.classList.add('done');
  }

  brand.classList.add('landed');
  brand.style.transition = '';
  hero.dataset.logoLandedAt = String(Math.round(performance.now()));
  if (needsWelcome) {
    bannerTimer = setTimeout(revealBanner, INTRO_HOLD_MS);
  } else {
    await wait(INTRO_HOLD_MS);
    revealBanner();
  }
  introRunning = false;
}
brand.onclick = () => {
  if (introRunning || replayTimer || welcome.open) return;
  if (!welcomeAccepted) {
    showWelcome();
    return;
  }
  goTop();
  replayTimer = setTimeout(() => {
    replayTimer = null;
    intro(true);
  }, 350);
};
const newsTime=localizedDate({day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
let lastNewsStatus={},lastNewsSignature='';
function receiveNews(data){
  const signature=data.news.map(n=>n.id+':'+n.title+':'+n.summary+':'+n.impact+':'+n.priority+':'+n.priorityNote+':'+n.companyId+':'+n.publishedAt).join('|');
  if(signature===lastNewsSignature)return;
  lastNewsSignature=signature;
  const active=document.activeElement, focusId=active?.dataset.save||active?.dataset.news;
  const anchor=scrollY>350&&!['commodities','currency'].includes(state.filter)?$$('.news-card').find(el=>el.getBoundingClientRect().bottom>70):null;
  const anchorId=anchor?.dataset.newsId, anchorTop=anchor?.getBoundingClientRect().top;
  const savedItems=[...new Map([...state.news,...state.savedArticles].filter(n=>state.saved.has(n.id)&&!data.news.some(x=>x.id===n.id)).map(n=>[n.id,n])).values()];
  state.news=[...data.news,...savedItems];renderFeed();
  if(anchorId){const next=$$('.news-card').find(el=>el.dataset.newsId===anchorId);if(next){const delta=next.getBoundingClientRect().top-anchorTop;if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'})}}
  if(focusId){$$('[data-save],[data-news]').find(el=>(el.dataset.save||el.dataset.news)===focusId)?.focus({preventScroll:true})}
}
function showNewsStatus(status){
  lastNewsStatus={...lastNewsStatus,...status};
  renderDataStatus('all');
}
function renderDataStatus(section=state.filter){
  const commodity=section==='commodities',currency=section==='currency',status=currency?lastCurrencyStatus:commodity?lastCommodityStatus:lastNewsStatus;
  const at=status.checkedAt||status.verifiedAt,dated=at&&Number.isFinite(Date.parse(at))?newsTime.format(new Date(at))+' МСК':'';
  const stale=status.stale||status.unavailable||status.mode==='snapshot'||status.mode==='cached'||status.snapshot;
  const waiting=currency?'Обновляем курсы…':commodity?'Обновляем цены…':'Проверяем новые события…';
  const saved=currency?'Сохранённые курсы':commodity?'Сохранённые цены':'Сохранённая лента';
  const done=currency||commodity?'Проверено':'Обновлено';
  const prefix=status.loading?waiting:stale?saved:status.recent?'Уже проверено недавно':status.partial||status.mode==='partial'?'Частично обновлено':done;
  const row = $(`.section-statuses [data-section="${section}"]`);
  const label = row.querySelector('.status-text');
  label.textContent=prefix+(dated?' · '+dated:'');
  label.classList.toggle('stale', Boolean(stale));
  const dot = row.querySelector('.status-dot');
  dot.classList.toggle('checking', Boolean(status.loading));
  dot.classList.toggle('stale', Boolean(stale));
  if (section !== state.filter) return;
  const activeLabel = $('#news-status');
  if (label !== activeLabel) {
    activeLabel?.removeAttribute('id');
    label.id = 'news-status';
  }
  const refresh = $('#news-refresh');
  refresh.setAttribute('aria-label', currency ? 'Обновить курсы валют' : commodity ? 'Обновить цены' : 'Обновить новости');
  refresh.setAttribute('aria-controls', commodity || currency ? section : 'news-panel');
  refresh.setAttribute('aria-disabled', Boolean(status.loading));
  refresh.setAttribute('aria-busy', Boolean(status.loading));
}
const newsFeed=createNewsFeed({onData:receiveNews,onStatus:status=>showNewsStatus(status.loading?status:{unavailable:false,snapshot:false,...status})});
$('#news-refresh').onclick=() => {
  const activeFeed = {all:newsFeed, currency:currencyPanel, commodities:commodityPanel}[state.filter];
  if ($('#news-refresh').getAttribute('aria-disabled') !== 'true') activeFeed.refresh(true);
};
$('#feed-more').onclick=()=>{state.feedLimit+=30;renderFeed()};
$('#news-filter').onclick=createNewsFilterDialog({openDialog,closeDialog,getDialogContent:()=>$('#dialog-content'),getFilters:()=>state.newsFilters,setFilters:filters=>{state.newsFilters=normalizeNewsFilters(filters);state.feedLimit=30;save('timu.newsFilters',state.newsFilters);renderFeed()}});
async function init(){
  try{
    const [nr,cr]=await Promise.all([fetch('news.json'),fetch('assets/companies-core.json')]);
    if(!nr.ok||!cr.ok)throw Error('Нет соединения с данными');
    const [n,c]=await Promise.all([nr.json(),cr.json()]);
    state.news=normalizeNews(n);if(!fullCatalogLoaded)state.companies=Array.isArray(c)?c:c.companies;
    renderFeed();renderCompanies();showNewsStatus({...n,snapshot:true});
    setTimeout(()=>ensureCatalog().catch(()=>{}),1200);newsFeed.start();
  }catch(error){$('#feed').innerHTML='<div class="empty"><strong>Лента не загрузилась</strong><span>Проверьте соединение и повторите попытку.</span><button id="retry">Повторить</button></div>';$('#retry').onclick=init;console.error(error)}
}

document.addEventListener('visibilitychange', () => {
  commodityPanel.onVisibility();
  newsFeed.onVisibility();
});

document.addEventListener('timu:languagechange', () => {
  showSectionSelection(catalogButton.getAttribute('aria-expanded') === 'true');
  renderFeed();
  renderCompanies();
});

document.addEventListener('error', e => {
  const image = e.target;
  if (!(image instanceof HTMLImageElement) || image.src.endsWith('timu.png')) return;
  const logoButton = image.closest('.company-logo-button');
  if (logoButton) {
    unavailableMarks.add(image.getAttribute('src'));
    logoButton.closest('.news-card').classList.add('missing-brand');
    logoButton.innerHTML = companyNameMark(logoButton.dataset.companyName);
    return;
  }
  image.src = 'assets/timu.png';
  image.classList.add('fallback-logo');
  image.closest('.company-mini')?.classList.add('missing-brand');
}, true);
intro();
init();

