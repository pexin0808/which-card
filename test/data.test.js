// 資料格式檢查：改完 data/ 跑 node --test 就知道哪裡寫錯
const test = require('node:test'), assert = require('node:assert');
const { load } = require('../build.js');
const { cards, cats, site } = load();
const PAYS = ['ap', 'card', 'line', 'jk', 'tp', 'ic', 'op', 'px'], PERIODS = ['month', 'bill', 'quarter', 'once', 'unknown'], DATE = /^\d{4}-\d{2}-\d{2}$/;
const CARD = ['id', 'bank', 'name', 'alias', 'head', 'till', 'need', 'but', 'base', 'floor', 'options', 'caps', 'unlimited', 'rules', 'facts', 'links', 'file'];
const RULE = ['cats', 'notCats', 'stores', 'notStores', 'both', 'pay', 'if', 'from', 'until', 'soldOut', 'evenDay', 'weekdays', 'noMall', 'base', 'bonus', 'flat', 'max', 'plan', 'note', 'payNote', 'only'];
const catIds = new Set([...cats.map(c => c.id), ...cats.map(c => '@' + c.group)]);
const rates = x => typeof x === 'object' ? Object.values(x.values) : [x];
const okRate = (x, at) => { for (const r of rates(x)) assert.ok(typeof r === 'number' && r >= 0 && r <= .3, `${at}：回饋率 ${r} 怪怪的，5% 要寫 0.05`); };

for (const c of cards) test(`${c.bank} ${c.name}`, () => {
  assert.equal(c.file, c.id + '.json', '檔名要和 id 相同');
  assert.match(c.id, /^[a-z0-9]+$/, 'id 只能用小寫英文和數字');
  for (const k of Object.keys(c)) assert.ok(CARD.includes(k), `不認得的欄位 ${k}`);
  for (const k of ['bank', 'name', 'head', 'till', 'need', 'base', 'caps', 'rules', 'facts', 'links']) assert.ok(c[k] != null, `少了 ${k}`);
  okRate(c.base, 'base');
  assert.ok(c.links.length, '至少要有一個連結'); for (const [t, u] of c.links) assert.ok(t && /^https:\/\//.test(u), `連結要用 https：${u}`);
  const opt = new Set((c.options || []).map(o => o.key));
  for (const x of JSON.stringify(c).matchAll(/"by":"(\w+)"/g)) assert.ok(opt.has(x[1]), `by 用到沒有定義的選項 ${x[1]}`);
  for (const [k, d] of Object.entries(c.caps)) { okRate(d.rate, 'caps.' + k); assert.ok(PERIODS.includes(d.period), `caps.${k}.period 要是 ${PERIODS.join('、')}`); assert.ok(d.name && d.amount != null, `caps.${k} 要有 name 和 amount`); for (const p of d.plus || []) assert.ok(c.caps[p], `caps.${k}.plus 找不到 ${p}`); }
  c.rules.forEach((r, i) => {
    const at = `第 ${i + 1} 條規則`;
    for (const k of Object.keys(r)) assert.ok(RULE.includes(k), `${at}：不認得的欄位 ${k}`);
    for (const x of [...(r.cats || []), ...(r.notCats || [])]) assert.ok(catIds.has(x), `${at}：沒有「${x}」這個類別`);
    for (const p of r.pay || []) assert.ok(PAYS.includes(p), `${at}：沒有「${p}」這種付款方式`);
    for (const s of [...(r.stores || []), ...(r.notStores || [])]) { assert.ok(s.length, `${at}：店名是空的`); if (s[0] === '/') new RegExp(s.slice(1, -1)); else assert.equal(s, s.toLowerCase(), `${at}：店名的英文請用小寫：${s}`); }
    for (const k of Object.keys(r.if || {})) assert.ok(opt.has(k), `${at}：if 用到沒有定義的選項 ${k}`);
    for (const k of ['from', 'until']) if (r[k]) assert.match(r[k], DATE, `${at}：日期要寫成 2026-12-31`);
    if (r.base != null) okRate(r.base, at);
    for (const [rate, cap] of r.bonus || []) { okRate(rate, at); assert.ok(c.caps[cap], `${at}：caps 裡沒有「${cap}」`); }
  });
});
test('類別', () => { assert.equal(new Set(cats.map(c => c.id)).size, cats.length); assert.ok(cats.some(c => c.id === 'other')); const ids = new Set(cards.map(c => c.id)); for (const c of cats) for (const [id] of c.tips) assert.ok(!id || ids.has(id), `${c.name} 的提醒用到不存在的卡 ${id}`); });
test('限量活動提醒', () => { for (const c of cats) for (const p of c.promos || []) { for (const k of ['from', 'until']) assert.match(p[k], DATE); assert.ok(p.from <= p.until && p.min >= 0 && p.banks.length && p.line && p.tip, c.name); assert.ok(p.weekdays.every(d => d >= 0 && d <= 6)); for (const x of p.pays) assert.ok(PAYS.includes(x)); for (const b of Object.keys(p.bankLine || {})) assert.ok(p.banks.includes(b), b); assert.match(p.link[1], /^https:\/\//); } });
test('共用上限在每張卡寫的內容要一樣', () => { const m = {}; for (const c of cards) for (const k in c.caps) if (k[0] === '@') { const v = JSON.stringify([c.caps[k].amount, c.caps[k].rate, c.caps[k].period, c.caps[k].until]); m[k] ??= v; assert.equal(v, m[k], `${c.id} 的 ${k}`); } });
test('網站設定', () => { assert.match(site.checked, DATE); for (const [d, t] of site.news) { assert.match(d, DATE); assert.ok(t); } assert.ok(site.news.length <= 8, '最近更新最多留 8 筆'); });
