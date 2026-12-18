// 回饋計算引擎。只讀 data/ 裡的資料，不寫死任何一張卡。
// 名詞：offer＝某張卡在某種付款方式下的一種回饋（基本 base＋有上限的加碼 bonus）。
const SPECIAL_PAYS = ['tp', 'ic', 'op', 'px'];
const norm = s => String(s || '').toLowerCase().replace(/[\s_\-]/g, '');
const pad = n => String(n).padStart(2, '0');
const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 店名比對：一般字串用「包含」；三個字母以內的英數要整個詞相同；/…/ 是正規表示式
const wordCache = {};
function hit(word, q) {
  const t = wordCache[word] ??= word[0] === '/' && word.length > 2 ? new RegExp(word.slice(1, -1))
    : /^[a-z0-9]{1,3}$/.test(norm(word)) ? new RegExp(`(^|[^a-z0-9])${norm(word)}($|[^a-z0-9])`) : norm(word);
  return typeof t === 'string' ? q.includes(t) : t.test(q);
}
const anyHit = (words, q) => !!q && words.some(w => hit(w, q));

function createEngine(cards, cats) {
  const byId = Object.fromEntries(cards.map(c => [c.id, c]));
  const other = cats.find(c => c.id === 'other');

  // 店名 → 類別，取最長的關鍵字；找不到時試「關鍵字以輸入開頭」
  function findCat(name) {
    const q = norm(name);
    if (!q) return null;
    let best = null, len = 0;
    for (const c of cats) for (const w of c.words) { const k = norm(w); if (k.length > len && hit(w, q)) { best = c; len = k.length; } }
    if (!best && q.length > 1) {
      len = 99;
      for (const c of cats) for (const w of c.words) { const k = norm(w); if (k.startsWith(q) && k.length < len) { best = c; len = k.length; } }
    }
    return best;
  }

  const defaults = card => Object.fromEntries((card.options || []).map(o => [o.key, o.default]));
  // 數值可以寫成 {"by":"level","values":{"1":0.02}}，依使用者的等級取值
  const val = (x, opt) => x && typeof x === 'object' ? x.values[String(opt[x.by])] ?? 0 : x;

  function matches(r, card, x, opt) {
    const { cat, q, pay } = x, day = isoDay(x.date);
    if (r.until && day > r.until) return false;
    if (r.from && day < r.from) return false;
    if (r.soldOut && r.soldOut.includes(day.slice(0, 7))) return false;
    if (r.evenDay && x.date.getDate() % 2) return false;
    if (r.noMall && x.mall) return false;
    if (r.pay ? !r.pay.includes(pay) : SPECIAL_PAYS.includes(pay)) return false;
    if (r.if) for (const k in r.if) if (![].concat(r.if[k]).includes(opt[k])) return false;
    if (r.notStores && anyHit(r.notStores, q)) return false;
    if (r.notCats && (r.notCats.includes(cat.id) || r.notCats.includes('@' + cat.group))) return false;
    if (!r.cats && !r.stores) return true;
    const inCat = !!r.cats && (r.cats.includes(cat.id) || r.cats.includes('@' + cat.group));
    // 只寫店名的規則不會套用到國外實體店（避免「全家」和「日本全家」混在一起）
    const inStore = !!r.stores && anyHit(r.stores, q) && (cat.group !== 'abroad' || !!r.both);
    return r.both ? inCat && inStore : inCat || inStore;
  }

  // ctx：{cat, q, date, mall, opts:{卡id:{…}}, used:{上限key:已拿到的加碼}}
  const capKey = (card, k) => k[0] === '@' ? k : `${card.id}.${k}`;
  function capInfo(card, k, ctx) {
    const c = card.caps[k], opt = { ...defaults(card), ...(ctx.opts || {})[card.id] }, key = capKey(card, k);
    return { key, def: c, amount: val(c.amount, opt), left: Math.max(0, val(c.amount, opt) - ((ctx.used || {})[key] || 0)) };
  }
  const paysOf = cat => [...cat.pays, ...SPECIAL_PAYS.filter(p => !cat.pays.includes(p))];
  // 今天這筆符合的限量活動。送完就沒有，所以只提醒，不算進金額和排名
  const promosOf = ({ cat, q, date }, a, pay) => (cat.promos || []).filter(p => {
    const day = isoDay(date);
    return day >= p.from && day <= p.until && p.weekdays.includes(date.getDay()) && a >= p.min && (!pay || pay === 'any' || p.pays.includes(pay)) && !anyHit(p.notStores || [], norm(q));
  });
  const promoLine = (p, card) => p.banks.includes(card.bank) ? p.bankLine?.[card.bank] || p.line : '';
  // 使用者自己選的付款方式，是不是這類消費平常付得了的（「幫我選」只比較這些）
  const payOk = (cat, pay) => !pay || pay === 'any' || paysOf(cat).includes(pay);

  function offers(card, ctx, pay) {
    const opt = { ...defaults(card), ...(ctx.opts || {})[card.id] }, out = [], x = { date: new Date(), ...ctx, q: norm(ctx.q) };
    for (const p of pay && pay !== 'any' ? [pay] : paysOf(ctx.cat)) {
      let stop = false, got = false;
      for (const r of card.rules) {
        if (!matches(r, card, { ...x, pay: p }, opt)) continue;
        const bonus = (r.bonus || []).map(([rate, k, min]) => { const c = capInfo(card, k, ctx); return { rate: val(rate, opt), key: c.key, left: c.left, min: min || 0 }; }).filter(b => b.rate > 0);
        out.push({ id: card.id, pay: p, base: r.base == null ? card.base : val(r.base, opt), bonus, flat: r.flat && (!r.weekdays || r.weekdays.includes(x.date.getDay())) ? r.flat : null, plan: r.plan || '', note: r.note || '', payNote: r.payNote || '', max: r.max || 0 });
        got = true;
        if (r.only) { stop = true; break; }
      }
      if (!stop && !SPECIAL_PAYS.includes(p) && !ctx.cat.noBase && card.base) out.push({ id: card.id, pay: p, base: card.base, bonus: [], flat: null, plan: '', note: got ? '' : '一般消費', payNote: '' });
    }
    return out;
  }

  function value(o, a) {
    if (o.max) a = Math.min(a, o.max); // 單筆計算上限
    let v = a * o.base;
    for (const b of o.bonus) if (a >= b.min) v += Math.min(b.left, a * b.rate);
    if (o.flat && a >= o.flat[0]) v += o.flat[1];
    return byId[o.id].floor ? Math.floor(v + 1e-9) : Math.round(v);
  }

  // 一張卡在這筆消費最好的刷法
  function best(card, ctx, a, pay) {
    const L = offers(card, ctx, pay).map(o => ({ ...o, v: value(o, a), p: 0 })).sort((x, y) => y.v - x.v || rateNow(y) - rateNow(x) || !!x.plan - !!y.plan);
    if (!L.length) return { id: card.id, v: 0, p: 0, pay: null, same: [], plan: '', note: '沒有查到有回饋', bonus: [], base: 0 };
    const t = L[0], same = [...new Set(L.filter(o => o.v === t.v && o.plan === t.plan).map(o => o.pay))];
    const tried = pay && pay !== 'any' ? [pay] : ctx.cat.pays.filter(p => !SPECIAL_PAYS.includes(p));
    return { ...t, p: a ? t.v / a * 100 : 0, same, anyPay: tried.length > 1 && tried.every(p => same.includes(p)) };
  }
  const rank = (ids, ctx, a, pay) => ids.map(id => best(byId[id], ctx, a, pay)).sort((x, y) => y.v - x.v || room(y) - room(x));

  const rateNow = (o, left) => o.base + o.bonus.reduce((s, b) => s + ((left ? left[b.key] ?? b.left : b.left) > 1e-6 ? b.rate : 0), 0);
  const room = (o, left) => Math.min(Infinity, ...(o.bonus || []).map(b => (left ? left[b.key] ?? b.left : b.left)).map((l, i) => l > 1e-6 ? l / o.bonus[i].rate : Infinity));

  // 換卡順序：每次挑當下回饋率最高的，刷到它的某個上限用完，再挑下一張
  function chain(ids, ctx, pay) {
    const L = ids.flatMap(id => offers(byId[id], ctx, pay)), left = {}, out = [];
    for (let n = 0; n < 30; n++) {
      let t = null;
      for (const o of L) {
        const r = rateNow(o, left), m = room(o, left);
        if (r > 1e-6 && (!t || r > t.r + 1e-9 || (Math.abs(r - t.r) < 1e-9 && m > t.room + 1e-6))) t = { ...o, o, r, room: m };
      }
      if (!t) break;
      t.same = [...new Set(L.filter(o => o.id === t.id && o.plan === t.plan && Math.abs(rateNow(o, left) - t.r) < 1e-9 && (room(o, left) === t.room || Math.abs(room(o, left) - t.room) < 1) || o === t.o).map(o => o.pay))];
      { const P = ctx.cat.pays.filter(p => !SPECIAL_PAYS.includes(p)); t.anyPay = P.length > 1 && P.every(p => t.same.includes(p)); }
      const last = out[out.length - 1];
      if (last && last.id === t.id && Math.abs(last.r - t.r) < 1e-9 && last.plan === t.plan) last.room += t.room; else out.push(t);
      if (t.room === Infinity) break;
      for (const b of t.o.bonus) left[b.key] = (left[b.key] ?? b.left) - t.room * b.rate;
    }
    return out;
  }
  function split(C, a) { let v = 0, n = 0; for (const t of C) { if (a <= 0) break; const x = Math.min(a, t.room); v += x * t.r; a -= x; n++; } return { v, n }; }

  // 整月分配：線性規劃（單形法）。變數是「某類花費用某種刷法刷多少」和「拿到多少加碼」
  function plan(ids, items, ctx) {
    const V = [], caps = {};
    items.forEach((it, i) => {
      if (!it.a) return;
      const seen = new Set();
      for (const id of ids) for (const o of offers(byId[id], { ...ctx, cat: it.cat, q: it.q })) {
        const k = JSON.stringify([id, o.plan, o.base, o.bonus.map(b => [b.rate, b.key])]);
        if (seen.has(k) || (!o.base && !o.bonus.length)) continue;
        seen.add(k);
        V.push({ i, o });
        for (const b of o.bonus) caps[b.key] = b.left;
      }
    });
    const rows = [], cols = V.length + V.reduce((s, v) => s + v.o.bonus.length, 0), obj = Array(cols).fill(0), keys = Object.keys(caps);
    const row = b => { const r = Array(cols).fill(0); r.b = b; rows.push(r); return r; };
    const catRow = items.map(it => row(it.a)), capRow = Object.fromEntries(keys.map(k => [k, row(caps[k])]));
    let c = V.length;
    V.forEach((v, j) => {
      obj[j] = v.o.base; catRow[v.i][j] = 1;
      for (const b of v.o.bonus) { obj[c] = 1; capRow[b.key][c] = 1; const r = row(0); r[c] = 1; r[j] = -b.rate; c++; }
    });
    const x = simplex(rows, obj), out = [];
    let total = 0, k = V.length;
    V.forEach((v, j) => {
      let got = x[j] * v.o.base;
      for (const _ of v.o.bonus) got += x[k++];
      if (x[j] > .5) out.push({ i: v.i, id: v.o.id, o: v.o, a: x[j], v: got });
      total += got;
    });
    return { v: total, out };
  }

  return { cards, cats, byId, other, findCat, payOk, promosOf, promoLine, defaults, offers, value, best, rank, chain, split, plan, capInfo, val };
}

// 標準單形法：max obj·x，rows·x ≤ b，x ≥ 0，b ≥ 0。用 Bland 規則避免繞圈
function simplex(rows, obj) {
  const m = rows.length, n = obj.length, T = rows.map((r, i) => { const t = new Float64Array(n + m + 1); t.set(r); t[n + i] = 1; t[n + m] = r.b; return t; });
  const z = new Float64Array(n + m + 1); obj.forEach((c, j) => z[j] = -c);
  const basis = rows.map((_, i) => n + i);
  for (let it = 0; it < 20000; it++) {
    let e = -1;
    for (let j = 0; j < n + m; j++) if (z[j] < -1e-9) { if (it > 300) { e = j; break; } if (e < 0 || z[j] < z[e]) e = j; }
    if (e < 0) break;
    let l = -1, q = Infinity;
    for (let i = 0; i < m; i++) if (T[i][e] > 1e-9) { const r = T[i][n + m] / T[i][e]; if (r < q - 1e-9 || (r < q + 1e-9 && basis[i] < basis[l])) { q = r; l = i; } }
    if (l < 0) break;
    const p = T[l], d = p[e];
    for (let j = 0; j <= n + m; j++) p[j] /= d;
    for (const t of [...T, z]) if (t !== p && Math.abs(t[e]) > 1e-12) { const f = t[e]; for (let j = 0; j <= n + m; j++) t[j] -= f * p[j]; }
    basis[l] = e;
  }
  const x = Array(n).fill(0);
  basis.forEach((b, i) => { if (b < n) x[b] = T[i][n + m]; });
  return x;
}
if (typeof module !== 'undefined') module.exports = { createEngine, norm, isoDay, simplex };
