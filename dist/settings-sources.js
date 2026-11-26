// Human-readable pages for the providers in the news, market data and catalog modules.
const sources = [
  ['GlobeNewswire', 'https://www.globenewswire.com/', 'Пресс-релизы, отчётность и сделки публичных компаний', 'Press releases, earnings and deals from public companies'],
  ['PR Newswire', 'https://www.prnewswire.com/news-releases/', 'Корпоративные объявления и пресс-релизы', 'Company announcements and press releases'],
  ['Интерфакс', 'https://www.interfax.ru/', 'Новости компаний и рынков', 'Company and market news', 'Interfax'],
  ['Московская биржа', 'https://www.moex.com/', 'Сообщения биржи и список российских акций', 'Exchange notices and Russian equity listings', 'Moscow Exchange'],
  ['SEC', 'https://www.sec.gov/search-filings', 'Названия и тикеры американских эмитентов', 'US issuer names and tickers'],
  ['Nasdaq Trader', 'https://www.nasdaqtrader.com/trader.aspx?id=symboldirdefs', 'Тикеры и биржи обращающихся в США бумаг', 'Tickers and listing exchanges for US securities'],
  ['Myfin', 'https://myfin.by/currency', 'Наличные курсы валют в отделениях Беларуси', 'Cash exchange rates at bank branches in Belarus'],
  ['Беларусбанк', 'https://belarusbank.by/fizicheskim_licam/obmen_valyut', 'Курсы покупки и продажи валюты в отделениях банка', 'Currency buy and sell rates at its branches', 'Belarusbank'],
  ['Национальный банк Республики Беларусь', 'https://www.nbrb.by/statistics', 'Официальные валютные курсы и учётные цены металлов', 'Official exchange rates and precious metal reference prices', 'National Bank of the Republic of Belarus'],
  ['Банк России', 'https://www.cbr.ru/hd_base/metall/', 'Учётные цены металлов и официальные валютные курсы', 'Precious metal reference prices and official exchange rates', 'Bank of Russia'],
  ['Gold API', 'https://gold-api.com/docs', 'Индикативные мировые цены драгоценных металлов', 'Indicative global precious metal prices'],
  ['World Bank Commodity Markets', 'https://www.worldbank.org/en/research/commodity-markets', 'Среднемесячные цены и история сырьевых рынков', 'Monthly commodity prices and historical data'],
  ['Белагропромбанк', 'https://www.belapb.by/about/spravochnaya-informatsiya/vitriny/dragotsennye-metally/', 'Цены на мерные слитки в Беларуси', 'Bullion bar prices in Belarus', 'Belagroprombank'],
  ['Белгазпромбанк', 'https://belgazprombank.by/personal_banking/operacii_s_dragocennimi_metallami/tekuschie_ceni_kupli_prodazhi_mernih_sli/', 'Цены на мерные слитки в Беларуси', 'Bullion bar prices in Belarus', 'Belgazprombank'],
  ['МТБанк', 'https://www.mtbank.by/investments/slitki-dragocennyh-metallov/', 'Опубликованные цены золотых слитков', 'Published gold bar prices', 'MTBank'],
  ['Уралпромбанк', 'https://www.uralprombank.ru/person/dragotsennye-metally-i-monety/dragotsennye-metally-v-slitkakh/kursy-dragotsennykh-metallov', 'Опубликованные цены золотых слитков в России', 'Published gold bar prices in Russia', 'Uralprombank'],
  ['Росвексель', 'https://www.rsvx.ru/', 'Справочные цены золотых слитков в России', 'Indicative gold bar prices in Russia', 'Rosvexel'],
  ['MyMemory', 'https://mymemory.translated.net/doc/spec.php', 'Переводы англоязычных заголовков и анонсов', 'Translations of English headlines and summaries'],
  ['Simple Icons', 'https://simpleicons.org/', 'Логотипы компаний', 'Company logos']
];

export function renderSources(language) {
  const english = language === 'en';
  return `<ol class="settings-source-list" data-i18n-ignore>${sources.map(([name, url, ru, en, englishName = name]) =>
    `<li><a href="${url}" target="_blank" rel="noopener noreferrer">${english ? englishName : name}</a> <span>— ${english ? en : ru}</span></li>`
  ).join('')}</ol>`;
}
