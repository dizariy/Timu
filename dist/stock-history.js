import {parsePriceCSV} from './analytics.js';

export const STOCK_HISTORY_SYMBOLS = Object.freeze([
  'AAPL', 'AMZN', 'AVGO', 'BRK-B', 'COST', 'GOOG', 'GOOGL', 'JPM',
  'LLY', 'META', 'MSFT', 'NVDA', 'ORCL', 'TSLA', 'V', 'WMT',
]);
const histories = new Map();
const requests = new Map();

export const supportsStockHistory = symbol => STOCK_HISTORY_SYMBOLS.includes(symbol);
export const stockHistory = symbol => histories.get(symbol);

export function loadStockHistory(symbol) {
  if (histories.has(symbol)) return Promise.resolve(histories.get(symbol));
  if (!supportsStockHistory(symbol)) return Promise.reject(new Error('History unavailable'));
  if (!requests.has(symbol)) {
    const request = fetch(`data/stock-history/${symbol}.csv`, {signal: AbortSignal.timeout(8000)})
      .then(response => {
        if (!response.ok) throw new Error('History unavailable');
        return response.text();
      })
      .then(csv => {
        const {points} = parsePriceCSV(csv);
        if (points.length < 2) throw new Error('Incomplete history');
        const history = {
          points,
          kind: 'stock-snapshot',
          demo: false,
          currency: 'USD',
          sourceUrl: `https://bigcapital.org/stocks/${symbol.toLowerCase()}/`,
        };
        histories.set(symbol, history);
        return history;
      })
      .finally(() => requests.delete(symbol));
    requests.set(symbol, request);
  }
  return requests.get(symbol);
}
