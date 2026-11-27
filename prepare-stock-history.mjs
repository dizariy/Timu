import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {parsePriceCSV} from './dist/analytics.js';
import {STOCK_HISTORY_SYMBOLS} from './dist/stock-history.js';

const source = process.argv[2];
if (!source) throw new Error('Pass the folder containing px-<ticker>.json snapshots from BigCapital.');
const destination = fileURLToPath(new URL('./dist/data/stock-history/', import.meta.url));
const day = 86_400_000;
const validated = [];
for (const symbol of STOCK_HISTORY_SYMBOLS) {
  const file = path.join(source, `px-${symbol.toLowerCase()}.json`);
  const {d0, d, p} = JSON.parse(await readFile(file, 'utf8'));
  if (!Array.isArray(d) || !Array.isArray(p) || p.length !== d.length + 1 ||
      p.length < 500 || !d.every(gap => Number.isInteger(gap) && gap > 0) ||
      !p.every(price => Number.isFinite(price) && price > 0)) throw new Error(`Invalid history: ${file}`);
  let date = Date.parse(d0);
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== d0) {
    throw new Error(`Invalid start date: ${file}`);
  }
  const lines = p.map((close, index) => {
    if (index) date += d[index - 1] * day;
    return `${new Date(date).toISOString().slice(0, 10)},${close}`;
  });
  const csv = ['date,close', ...lines].join('\n') + '\n';
  const {points} = parsePriceCSV(csv);
  validated.push({symbol, csv, points});
}
await mkdir(destination, {recursive:true});
for (const {symbol, csv, points} of validated) {
  await writeFile(path.join(destination, `${symbol}.csv`), csv);
  console.log(symbol, points.length, points[0].date, points.at(-1).date);
}
