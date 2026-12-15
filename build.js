// 把 data/ 和 src/ 合成一個網頁：node build.js [--out 路徑] [--owned sport,dawho（預先勾好的卡）] [--repo none（不顯示 GitHub 連結）]
const fs = require('fs'), path = require('path');
const arg = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8'), json = f => JSON.parse(read(f));
const ORDER = ['sport', 'dawho', 'cube', 'ts', 'j', 'u'];
function load() {
  const files = fs.readdirSync(path.join(__dirname, 'data/cards')).filter(f => f.endsWith('.json')).sort();
  const cards = files.map(f => ({ ...json('data/cards/' + f), file: f }));
  const at = c => { const i = ORDER.indexOf(c.id); return i < 0 ? 99 : i; };
  return { cards: cards.sort((a, b) => at(a) - at(b) || a.bank.localeCompare(b.bank, 'zh-Hant') || a.id.localeCompare(b.id)), cats: json('data/categories.json'), site: json('data/site.json') };
}
if (require.main === module) {
  const D = load(), out = arg('out') || path.join(__dirname, 'dist/index.html');
  if (arg('owned')) D.owned = arg('owned').split(',');
  if (arg('repo') === 'none') D.site.repo = '';
  const engine = read('src/engine.js').replace(/\nif \(typeof module[^\n]*/, '');
  // < 轉成 <，避免資料裡的文字提早結束 script
  const script = [engine, read('src/art.js'), 'const DATA = ' + JSON.stringify(D).replace(/</g, '\\u003c') + ';', read('src/app.js')].join('\n');
  const html = read('src/index.html').replace('/*STYLE*/', () => read('src/style.css')).replace('/*SCRIPT*/', () => script);
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html);
  console.log(`${out}：${D.cards.length} 張卡，${Math.round(html.length / 1024)} KB`);
}
module.exports = { load };
