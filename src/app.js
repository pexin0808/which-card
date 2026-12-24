// 畫面。資料在 DATA（data/ 的內容），計算在 engine.js，這裡只負責顯示和記住使用者的設定。
const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const n = v => Math.round(v).toLocaleString(), pc = p => p.toFixed(1).replace('.0', '') + '%', num = v => Math.max(0, parseInt(String(v).replace(/[^\d]/g, ''), 10) || 0);
const PAY = { ap: 'Apple Pay', card: '實體卡或輸卡號', line: 'LINE Pay', jk: '街口支付', tp: '台新 Pay', ic: 'icash Pay', op: 'OPEN錢包', px: '全支付' };
const PERIOD = [['month', '每月 1 日重算'], ['bill', '每期帳單重算'], ['quarter', '每季重算'], ['once', '整個活動只有一次'], ['unknown', '官網沒寫多久重算']];
const { cards, cats, site } = DATA, E = createEngine(cards, cats), ALL = E.byId, now = new Date(), today = isoDay(now);
for (const c of cards) { // 沒有畫圖案的新卡，用名稱算出一個固定底色
  ART[c.id] ??= [`hsl(${[...c.id].reduce((s, x) => s + x.charCodeAt(0) * 37, 0) % 200 + 10} 38% 36%)`, 'rgba(0,0,0,.28)', ''];
  c.col = ART[c.id][0]; c.full = `${c.bank} ${c.name}`;
}

// ---- 記住的設定（只在這台裝置）
const KEY = 'which-card-v1', IK = 'card-pick-img-v1';
let S = {}, IMG = {};
try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) {}
try { IMG = JSON.parse(localStorage.getItem(IK)) || {}; } catch (e) {}
const first = !S.owned;
// 舊版網頁（只有六張卡）留下的設定，搬過來一次
try {
  const o = first && DATA.owned && JSON.parse(localStorage.getItem('card-pick-v1'));
  if (o) {
    S.opts = { cube: { level: +o.cube || 2, jcb: !!o.jcb }, ts: { level: +o.ts || 2, coupon: !!o.cp }, j: { reg: !!o.reg }, u: { reg: !!o.reg } };
    const m = today.slice(0, 7), same = o.mon === now.getFullYear() + '-' + (now.getMonth() + 1), put = (k, v, s) => { if (v > 0) (S.used ??= {})[k] = { v, s }; };
    if (same) { put('sport.run', o.su * .01, m); put('sport.pay', o.su * .03, m); put('u.jpb', o.uu * .04, m); put('@ubot-op', o.ou * .1, m); }
    put('dawho.bonus', o.du * .025, '');
  }
} catch (e) {}
S.owned = (S.owned || DATA.owned || []).filter(id => ALL[id]); S.opts ??= {}; S.used ??= {}; S.budget ??= {};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
const stamp = p => p === 'month' ? today.slice(0, 7) : p === 'quarter' ? now.getFullYear() + 'q' + Math.floor(now.getMonth() / 3) : '';
const PER = {}; for (const c of cards) for (const k in c.caps) PER[k[0] === '@' ? k : `${c.id}.${k}`] = c.caps[k].period;
for (const k in S.used) if (!PER[k] || S.used[k].s !== stamp(PER[k])) delete S.used[k];
for (const c of cards) for (const o of c.options || []) if (o.reset && S.opts[c.id]?.[o.key] && S.opts[c.id]._s !== stamp(o.reset)) delete S.opts[c.id][o.key];
const own = id => S.owned.includes(id), mine = () => cards.filter(c => own(c.id)), rest = () => cards.filter(c => !own(c.id)), ids = L => L.map(c => c.id);
const optOf = c => ({ ...E.defaults(c), ...S.opts[c.id] });
const usedMap = () => Object.fromEntries(Object.entries(S.used).map(([k, v]) => [k, v.v]));
// 查詢條件。fresh＝從零開始算，不扣已刷金額
const ctx = (name, o = {}) => ({ cat: E.findCat(name) || E.other, q: name, date: now, opts: Object.fromEntries(S.owned.map(id => [id, S.opts[id] || {}])), used: o.fresh ? {} : usedMap(), ...o });

const gapName = s => /^[A-Za-z@]/.test(s) ? ' ' + s : s; // 中文後面接英文時空一格
// ---- 共用小元件
const art = id => {
  if (/^data:image\/jpeg;base64,[\w+/=]+$/.test(IMG[id] || '')) return `<img src="${IMG[id]}" alt="">`;
  const a = ART[id];
  return `<svg viewBox="0 0 320 202" preserveAspectRatio="none" aria-hidden="true">${R(0, 0, 320, 202, a[0])}${a[2]}${R(0, 150, 320, 52, a[1])}${R(22, 62, 44, 33, '#ead9a4', 6)}${R(22, 76, 44, 2, '#c9b26e')}${R(43, 62, 2, 33, '#c9b26e')}</svg>`;
};
const face = (c, tag = 'span', x = '') => `<${tag} class="face" style="--c:${c.col}" ${x}>${art(c.id)}${IMG[c.id] ? `<span class="vh">${c.full}</span>` : `<i>${c.bank}</i><b>${c.name}</b>`}</${tag}>`;
const mf = id => `<span class="face mf" style="--c:${ALL[id].col}">${art(id)}</span>`;
const go = id => `data-go="card-${id}"`;
const payText = r => { if (r.anyPay) return '付款方式不限'; const L = r.same && r.same.length ? r.same : [r.pay], t = L.map(p => L.length > 1 ? PAY[p].replace('或輸卡號', '') : PAY[p]).join('、'); return (/^[A-Zi]/.test(t) ? '用 ' : '用') + t; };
const planText = r => r.plan ? `先切「${r.plan}」` : '';
const why = r => [planText(r), r.payNote, r.note].filter(Boolean).join('，');
const line = (r, P = []) => { const pm = P.map(p => E.promoLine(p, ALL[r.id])).filter(Boolean); return `<button type="button" class="li${r.v || pm.length ? '' : ' z'}" ${go(r.id)}>${mf(r.id)}<b>${ALL[r.id].full}</b><strong>${r.v ? n(r.v) + ' 元' : '0'}</strong><small>${r.v ? pc(r.p) + '，' + payText(r) + '。' : ''}${esc(why(r))}</small>${pm.map(t => `<small class="pm">${esc(t)}</small>`).join('')}</button>`; };
const steps = C => { const seen = {}; return C.map(s => { const c = ALL[s.id], x = seen[s.id]; seen[s.id] = 1; const w = [s.anyPay ? '' : payText(s).replace(/^用 ?/, ''), planText(s), s.payNote].filter(Boolean).join('，') || '付款方式不限'; return `<li style="--c:${c.col}"><b>${pc(s.r * 100)}</b><em>${s.room === Infinity ? '不限' : (x ? '再刷 ' : '刷 ') + n(s.room) + ' 元'}</em><span>${c.full}<small>${esc(w)}</small></span></li>`; }).join(''); };

// ---- 查一筆
let pay = 'any', cat = E.other, miss = false, picked = false, bestA = null; // picked＝已經知道要查哪一類（有店名，或自己選了類別）
const match = () => { $('mall').checked = false; const m = E.findCat($('q').value); picked = !!$('q').value.trim(); miss = !m && picked; cat = m || E.other; $('cat').value = picked ? cat.id : ''; draw(); };
const side = (t, r, empty) => `<p>${t}</p>` + (r && r.v ? face(ALL[r.id], 'button', 'type="button" ' + go(r.id)) + `<p class="num">${pc(r.p)}</p><p class="how">拿回 ${n(r.v)} 元<br>${payText(r)}</p>` : `${S.owned.length ? '<p class="num">0%</p>' : ''}<p class="how">${empty}</p>`);
function draw() {
  const a = num($('a').value), q = $('q').value, M = ids(mine()), O = ids(rest()), c = { ...ctx(q), cat };
  $('pkl').textContent = M.length ? `我有 ${M.length} 張卡，修改` : '選我有的卡';
  $('pkl').className = 'btn ' + (M.length ? 'ghost' : 'hot');
  // 有「限獨立店」的方案時，才問是不是開在百貨裡
  const mallRule = cat.pays.length > 1 && M.some(id => ALL[id].rules.some(r => r.noMall && r.stores && !(r.until < today) && anyHit(r.stores, norm(q))));
  $('mallw').hidden = !mallRule || ['shop', 'delivery'].includes(cat.id); c.mall = !$('mallw').hidden && $('mall').checked;
  const wait = !picked || !a; // 還沒填完就收起結果，不留上一筆的
  for (const i of ['duel', 'ls']) $(i).hidden = wait;
  if (wait) { for (const i of ['log', 'nx', 'tip']) $(i).hidden = true; $('say').textContent = picked ? '再輸入金額，就會告訴你刷哪張。' : a ? '再輸入店家，就會告訴你刷哪張。' : '輸入店家和金額，就會告訴你刷哪張。'; return; }
  const A = E.rank(M, c, a, pay), B = E.rank(O, c, a, pay).filter(r => r.v), x = A[0] && A[0].v ? A[0] : null, y = B[0], d = (y ? y.v : 0) - (x ? x.v : 0);
  bestA = x;
  $('dA').innerHTML = side('我手上最好的', x, M.length ? '你的卡在這裡沒有回饋' : '先選你有的卡，才能比較');
  $('dB').innerHTML = side('市面上最高的', y, '沒有查到有回饋的卡');
  const sw = x && x.plan ? `先切「${x.plan}」，再刷` : '';
  $('say').textContent = !M.length ? (y ? `先選你有的卡。市面上這筆最高是${ALL[y.id].full}，${n(y.v)} 元。` : '先選你有的卡。')
    : !x && !y ? '這個組合基本上沒有回饋，可以換付款方式試試。'
    : !x ? `你的卡在這裡沒有回饋，${ALL[y.id].full}可以拿 ${n(y.v)} 元。`
    : d <= 0 ? `${sw || '刷'}${ALL[x.id].full}就好，這裡收錄的卡沒有更高的。`
    : `${sw || '先刷'}${ALL[x.id].full}。如果有${ALL[y.id].full}，這筆可以多拿 ${n(d)} 元${ALL[y.id].but ? '，但' + ALL[y.id].but : ''}。`;
  // 選了這類平常不能用的付款方式：數字照算，但要講清楚，否則會比「幫我選」還高
  if (!E.payOk(cat, pay)) $('say').textContent += `「${cat.name}」通常不能用「${PAY[pay]}」付，「幫我選付款方式」不會算這種。結帳頁真的有「${PAY[pay]}」才拿得到。`;
  $('log').hidden = !x || !x.bonus.length; $('log').textContent = `刷了，記下這 ${n(a)} 元`;
  const C = E.chain(M, c, pay), sp = E.split(C, a), gain = Math.round(sp.v) - (x ? x.v : 0);
  $('nx').hidden = !C.length; $('nxs').innerHTML = steps(C);
  $('nxt').textContent = C.length < 2 ? (C[0] && C[0].room === Infinity ? '這張在這裡幾乎刷不滿，不用換。' : '') : sp.n > 1 && gain >= 1 ? `這筆 ${n(a)} 元如果能分開刷，照這個順序共拿 ${n(sp.v)} 元，比只刷一張多 ${n(gain)} 元。` : Object.keys(S.used).length ? '已經扣掉你記下的已刷金額。' : '';
  const P = E.promosOf(c, a, pay);
  $('lA').innerHTML = A.map(r => line(r, P)).join('') || '<p>還沒有選卡。</p>'; $('lB').innerHTML = B.slice(0, 6).map(r => line(r, P)).join('') || '<p>沒有查到有回饋的卡。</p>';
  const T = cat.tips.filter(([id]) => !id || own(id)).map(t => t[1]);
  if (miss) T.unshift('沒有收錄這家店，先當一般國內店家算，可以自己改類別。');
  if (cat.foreignFee) T.push('國外交易另收約 1.5% 手續費，這裡沒有扣。');
  if (y && ALL[y.id].need !== '無') T.push(`${ALL[y.id].full}的條件：${ALL[y.id].need}。`);
  $('tips').innerHTML = P.map(p => `<p>${esc(p.tip)}<a href="${esc(p.link[1])}" target="_blank" rel="noopener">${esc(p.link[0])}</a></p>`).join('') + T.map(t => `<p>${esc(t)}</p>`).join(''); $('tip').hidden = !T.length && !P.length;
}
$('log').addEventListener('click', () => {
  const a = num($('a').value);
  for (const b of bestA.bonus) if (a >= b.min) S.used[b.key] = { v: (S.used[b.key]?.v || 0) + a * b.rate, s: stamp(PER[b.key]) };
  save(); draw(); drawLimits(); $('log').textContent = '記好了，換卡順序已更新';
});

// ---- 選卡
const reset = () => { save(); draw(); drawPick(); drawRelay(); drawCompare(); };
function drawPick() {
  $('pk').innerHTML = cards.map(c => `<button type="button" class="pk" data-own="${c.id}" aria-pressed="${own(c.id)}">${face(c)}<span class="t">${c.full}</span></button>`).join('');
  const L = mine().filter(c => c.options?.length);
  $('opw').hidden = !S.owned.length; $('opw').querySelector('p').hidden = $('opw').querySelector('h2').hidden = !L.length;
  $('ops').innerHTML = L.map(c => { const v = optOf(c); return `<div class="op">${mf(c.id)}<div><b>${c.full}</b>${c.options.map(o => o.type === 'bool' ? `<label class="chk"><input type="checkbox" data-c="${c.id}" data-k="${o.key}" ${v[o.key] ? 'checked' : ''}>${o.label}</label>` : `<label>${o.label}<select data-c="${c.id}" data-k="${o.key}">${o.choices.map(([k, t]) => `<option value="${k}" ${String(v[o.key]) === String(k) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`).join('')}</div></div>`; }).join('');
}
const toggle = id => { S.owned = own(id) ? S.owned.filter(x => x !== id) : [...S.owned, id]; reset(); };
$('pk').addEventListener('click', e => { const b = e.target.closest('[data-own]'); if (!b) return; toggle(b.dataset.own); $('pk').querySelector(`[data-own="${b.dataset.own}"]`).focus({ preventScroll: true }); });
$('ops').addEventListener('change', e => { const t = e.target, o = ALL[t.dataset.c].options.find(o => o.key === t.dataset.k), v = S.opts[t.dataset.c] ??= {}; v[o.key] = o.type === 'bool' ? t.checked : +t.value; if (o.reset) v._s = stamp(o.reset); save(); draw(); drawRelay(); drawCompare(); });
$('cp').addEventListener('click', async () => { const u = location.href.split('#')[0] + '#set-' + S.owned.join('-'); try { await navigator.clipboard.writeText(u); $('cpm').textContent = '複製好了。在另一台裝置打開，就會帶入同樣的卡。'; } catch (e) { $('cpm').textContent = '沒辦法自動複製，請手動複製：' + u; } });

// ---- 刷滿換卡
function drawLimits() {
  const G = {};
  for (const c of mine()) for (const k in c.caps) {
    const d = c.caps[k], o = optOf(c), i = E.capInfo(c, k, { opts: S.opts, used: usedMap() }), rate = E.val(d.rate, o);
    if (d.hide || !rate || !i.amount || (d.until && d.until < today) || (d.from && d.from > today)) continue;
    const plus = (d.plus || []).map(p => ({ key: E.capInfo(c, p, {}).key, rate: E.val(c.caps[p].rate, o), amount: E.val(c.caps[p].amount, o) })), base = d.base || 0, sp = i.amount / rate;
    if ((G[d.period] ??= []).some(x => x.key === i.key)) continue;
    G[d.period].push({ key: i.key, id: c.id, d, sp, rate, base, plus, top: base + rate + plus.reduce((s, p) => s + p.rate, 0), get: sp * base + i.amount + plus.reduce((s, p) => s + p.amount, 0), used: (S.used[i.key]?.v || 0) / rate });
  }
  LIM = Object.fromEntries(Object.values(G).flat().map(x => [x.key, x]));
  $('lmt').innerHTML = PERIOD.filter(([p]) => G[p]).map(([p, t]) => `<h3>${t}</h3>` + G[p].map(x => `<div class="lm">${mf(x.id)}<div class="n"><b>${ALL[x.id].name}：${x.d.name} ${pc(x.top * 100)}</b><small>${x.d.detail || ''}</small></div><div class="s"><small>刷到</small><strong>${n(x.sp)} 元</strong></div><div class="g"><small>拿滿</small><strong>${n(x.get)} 元</strong></div><div class="e"><small>滿了之後</small>${x.base ? '剩 ' + pc(x.base * 100) : '沒有回饋'}</div><div class="u"><label><small>已刷</small><input inputmode="numeric" data-cap="${x.key}" value="${Math.round(x.used)}" aria-label="${ALL[x.id].name}${x.d.name}已刷金額"></label><progress max="${x.sp}" value="${Math.min(x.used, x.sp)}"></progress></div></div>`).join('')).join('')
    + (mine().some(c => c.unlimited || !Object.keys(c.caps).length) ? '<h3>幾乎刷不滿</h3>' + mine().filter(c => c.unlimited || !Object.keys(c.caps).length).map(c => `<div class="lm">${mf(c.id)}<div class="n" style="grid-column:2/-1"><b>${c.full}</b><small>${c.unlimited || '沒有查到加碼上限。'}</small></div></div>`).join('') : '') || '<p>先選你有的卡。</p>';
}
let LIM = {};
$('lmt').addEventListener('change', e => { const x = LIM[e.target.dataset.cap]; if (!x) return; const v = num(e.target.value); for (const t of [{ key: x.key, rate: x.rate }, ...x.plus]) if (v) S.used[t.key] = { v: v * t.rate, s: stamp(PER[t.key]) }; else delete S.used[t.key]; save(); drawLimits(); draw(); });
const merge = C => C.reduce((L, t) => { const k = L[L.length - 1]; if (k && k.id === t.id && t.room !== Infinity) { k.room += t.room; k.v += t.room * t.r; k.lo = t.r; } else L.push({ id: t.id, room: t.room, v: t.room * t.r, hi: t.r, lo: t.r, t }); return L; }, []);
function drawRelay() {
  const M = ids(mine());
  drawLimits();
  const top = merge(E.chain(M, ctx('巷口餐廳', { fresh: true }))).slice(0, 3), fin = top.filter(x => x.room !== Infinity), sum = fin.reduce((s, x) => [s[0] + x.room, s[1] + x.v], [0, 0]);
  $('rv').innerHTML = !M.length ? '<h1>先選你有的卡</h1><p>選好之後，這裡會列出每張卡刷多少會滿、滿了換哪張。</p><div class="btns"><a class="btn hot" href="#pick">選我有的卡</a></div>'
    : `<h1>${fin.length ? `吃一般餐廳，先把${gapName(ALL[fin[0].id].name)}刷滿 ${n(fin[0].room)} 元` : `吃一般餐廳，一直刷${top[0] ? gapName(ALL[top[0].id].name) : '任何一張'}就好`}</h1><p>${fin.length ? `照下面的順序，前 ${n(sum[0])} 元共拿 ${n(sum[1])} 元。其他店家的順序在下面。` : '這張在餐廳沒有加碼上限。其他店家的順序在下面。'}</p><div class="tri">${top.map((x, i) => `<div>${face(ALL[x.id], 'button', 'type="button" ' + go(x.id))}<h3>${x.room === Infinity ? (i ? '之後都刷這張' : '都刷這張') : `${i ? '再刷' : '先刷'} ${n(x.room)} 元`}</h3><strong>${x.room === Infinity ? pc(x.hi * 100) + '，不用換' : `拿滿 ${n(x.v)} 元`}</strong><p>${x.room === Infinity ? '' : (x.hi === x.lo ? pc(x.hi * 100) : `${pc(x.hi * 100)} 降到 ${pc(x.lo * 100)}`) + '。'}${[x.t.anyPay ? '' : payText(x.t), planText(x.t)].filter(Boolean).join('，')}</p></div>`).join('')}</div>`;
  // 順序完全一樣的店家合併成一列
  const g = new Map();
  for (const [nm, q] of site.relay) { const h = steps(E.chain(M, ctx(q, { fresh: true }))); g.set(h, [...(g.get(h) || []), nm]); }
  $('rrs').innerHTML = M.length ? [...g].map(([h, L]) => `<div class="rr"><b>${L.join('、')}</b>${h ? `<ol class="st">${h}</ol>` : '<span>你的卡在這裡沒有回饋</span>'}</div>`).join('') : '<p>先選你有的卡。</p>';
  $('rtp').innerHTML = site.relayTips.filter(([need]) => need.every(own)).map(t => `<li>${t[1]}</li>`).join('');
  drawBudget();
}
$('pig').innerHTML = site.budget.map(([nm, , d], i) => `<label for="g${i}">${nm}<input id="g${i}" inputmode="numeric" value="${S.budget[nm] ?? d}"></label>`).join('');
function drawBudget() {
  const it = site.budget.map(([nm, q], i) => ({ nm, q, cat: E.findCat(q) || E.other, a: num($('g' + i).value) })), sum = it.reduce((s, x) => s + x.a, 0);
  const r = E.plan(ids(mine()), it, ctx('', { fresh: true })), by = {};
  for (const x of r.out) { const c = by[x.id] ??= { v: 0, a: 0, L: [] }; c.v += x.v; c.a += x.a; c.L.push(x); }
  $('ptt').textContent = !S.owned.length ? '先選你有的卡。' : sum ? `這個月刷 ${n(sum)} 元，最多拿 ${n(r.v)} 元，平均 ${pc(r.v / sum * 100)}。` : '填入金額就會計算。';
  $('pot').innerHTML = Object.entries(by).sort((x, y) => y[1].v - x[1].v).map(([id, c]) => `<div class="pc">${mf(id)}<div><b>${ALL[id].full}，刷 ${n(c.a)} 元</b>${c.L.map(x => `<p>${it[x.i].nm} ${n(x.a)} 元<small>，${[PAY[x.o.pay].replace('或輸卡號', ''), planText(x.o), x.o.payNote].filter(Boolean).join('，')}</small></p>`).join('')}</div><strong>${n(c.v)} 元</strong></div>`).join('');
}
$('pig').addEventListener('input', () => { S.budget = Object.fromEntries(site.budget.map(([nm], i) => [nm, num($('g' + i).value)])); save(); drawBudget(); });

// ---- 卡片頁
const CMP = site.compare.map(([t, q, a]) => ({ t, q, a, L: null }));
function page(id) {
  const c = ALL[id], L = own(id) ? mine() : rest(), i = L.indexOf(c), P = L[(i + L.length - 1) % L.length], N = L[(i + 1) % L.length];
  $('rt').textContent = own(id) ? `我的 ${L.length} 張卡` : `市面的卡，收錄 ${L.length} 張`;
  $('mini').innerHTML = L.map(x => face(x, 'button', `type="button" role="tab" aria-selected="${x === c}" ${go(x.id)}`)).join('');
  const B = CMP.map(r => ({ t: r.t, x: E.best(c, ctx(r.q, { fresh: true }), r.a) })).filter(r => r.x.p > 1.05).sort((x, y) => y.x.p - x.x.p).slice(0, 8), mx = B[0] ? B[0].x.p : 1;
  $('page').innerHTML = `<div class="top"><div class="pic">${face(c)}<div class="pb"><label class="pl">換成我的卡片照片<input type="file" accept="image/*" id="pf" data-id="${id}"></label>${IMG[id] ? `<button type="button" id="px" data-id="${id}">還原圖案</button>` : ''}</div><p id="pm">圖片只存在這台裝置。請先遮住卡號、有效期限和姓名。</p></div><div><h2>${c.full}${c.alias ? `（${c.alias}）` : ''}</h2><p class="hd">${c.head}</p><dl class="meta"><dt>條件</dt><dd>${c.need}</dd><dt>適用到</dt><dd>${c.till}</dd></dl><div class="btns"><button type="button" class="btn ${own(id) ? 'ghost' : ''}" id="tg" data-id="${id}">${own(id) ? '我沒有這張卡了' : '我有這張卡'}</button>${c.links.map(u => `<a class="btn ghost" href="${u[1]}" target="_blank" rel="noopener">${u[0]}</a>`).join('')}</div></div></div><div class="cols"><div><h3>回饋規則</h3><ul>${c.facts.map(f => `<li>${f}</li>`).join('')}</ul></div><div><h3>刷在哪裡最好</h3>${B.map(r => `<div class="bar" style="--c:${c.col}"><span>${r.t}</span><b>${pc(r.x.p)}</b><i style="width:${r.x.p / mx * 100}%"></i></div>`).join('') || '<p>沒有特別強的通路。</p>'}</div></div>${L.length > 1 ? `<div class="pn"><button type="button" ${go(P.id)}>上一張：${P.name}</button><button type="button" ${go(N.id)}>下一張：${N.name}</button></div>` : ''}`;
  const s = $('mini').querySelector('[aria-selected=true]'), m = $('mini'); m.scrollLeft = s.offsetLeft - m.offsetLeft - (m.clientWidth - s.clientWidth) / 2;
}
const keep = (id, v) => { const old = IMG[id]; if (v) IMG[id] = v; else delete IMG[id]; let ok = true; try { localStorage.setItem(IK, JSON.stringify(IMG)); } catch (e) { ok = false; if (old) IMG[id] = old; else delete IMG[id]; } reset(); page(id); if (!ok) $('pm').textContent = '這台裝置存不下這張圖，所以沒有換。'; };
$('page').addEventListener('change', async e => {
  if (e.target.id !== 'pf' || !e.target.files[0]) return;
  const id = e.target.dataset.id, u = URL.createObjectURL(e.target.files[0]);
  try { const m = new Image(); m.src = u; await m.decode(); const w = m.naturalWidth, h = m.naturalHeight, c = document.createElement('canvas'); c.width = 640; c.height = 404; const x = c.getContext('2d'), r = Math.max(640 / w, 404 / h); x.fillStyle = '#fff'; x.fillRect(0, 0, 640, 404); x.drawImage(m, (640 - w * r) / 2, (404 - h * r) / 2, w * r, h * r); keep(id, c.toDataURL('image/jpeg', .82)); } catch (_) { $('pm').textContent = '這個檔案讀不出來，請改用 JPG 或 PNG。'; }
  URL.revokeObjectURL(u);
});
$('page').addEventListener('click', e => { if (e.target.id === 'px') keep(e.target.dataset.id); if (e.target.id === 'tg') { toggle(e.target.dataset.id); page(e.target.dataset.id); } });

// ---- 要不要辦
function drawCompare() {
  const M = ids(mine()), O = rest(), free = ids(O.filter(c => !c.but));
  const D = site.compare.map(([t, q, a]) => { const x = ctx(q, { fresh: true }); return { t, a, A: E.rank(M, x, a)[0] || { v: 0, p: 0 }, B: E.rank(free, x, a) }; });
  const gap = (r, b) => (b ? b.p : 0) - r.A.p;
  // 推薦：依序挑「補上之後，進步最多」的卡，已經被前一張補到的通路不重複算
  const cov = D.map(r => r.A.p), pick = [];
  for (let k = 0; k < 3; k++) {
    let t = null;
    for (const id of free) { const W = D.map((r, i) => ({ t: r.t, b: r.B.find(x => x.id === id), g: (r.B.find(x => x.id === id)?.p || 0) - cov[i], i })).filter(x => x.g >= .9).sort((x, y) => y.g - x.g), s = W.reduce((s, x) => s + x.g, 0); if (s && (!t || s > t.s)) t = { id, s, W }; }
    if (!t) break; pick.push(t); for (const w of t.W) cov[w.i] = w.b.p;
  }
  $('vd').innerHTML = !M.length ? '<h1>先選你有的卡</h1><p>選好之後，這裡會告訴你補哪張最有差。</p><div class="btns"><a class="btn hot" href="#pick">選我有的卡</a></div>' : pick.length ? `<h1>如果要再辦一張，${ALL[pick[0].id].full}補得最多</h1><p>依各通路比你現在高多少排序，第二張之後只算前面還沒補到的通路。</p><div class="two">${pick.map(p => `<div>${face(ALL[p.id], 'button', 'type="button" ' + go(p.id))}<h3>${p.W.slice(0, 3).map(w => `${w.t} ${pc(w.b.p)}`).join('、')}</h3><p>條件：${ALL[p.id].need}。適用到 ${ALL[p.id].till}。</p></div>`).join('')}</div>` : '<h1>你手上的卡已經夠強，不用再辦</h1>';
  const hard = O.filter(c => c.but).map(c => c.full);
  $('cmn').textContent = `額度都從零開始算，不算新戶禮和要搶登錄的活動。只和這裡收錄的 ${O.length} 張比，不是全市場。${hard.length ? hard.join('、') + ' 有年費或申辦限制，沒有放進來。' : ''}`;
  const cell = (x, l) => `<span data-l="${l}">${x && x.v ? `<strong>${pc(x.p)}</strong> ${ALL[x.id].name}<small>${payText(x)}</small>` : '沒有回饋'}</span>`;
  $('crs').innerHTML = '<div class="cr hd"><span>通路</span><span>我手上最好的</span><span>市面最高的</span><span style="text-align:right">市面多</span></div>' + D.sort((x, y) => gap(y, y.B[0]) - gap(x, x.B[0])).map(r => { const d = gap(r, r.B[0]); return `<div class="cr"><b>${r.t}<small>刷 ${n(r.a)} 元</small></b>${cell(r.A, '我的')}${cell(r.B[0], '市面')}<span class="df${d > .05 ? ' up' : ''}">${d > .05 ? '+' + pc(d) : d > -.05 ? '一樣' : '你的較高'}</span></div>`; }).join('');
}

// ---- 固定內容、事件、換頁
$('cat').innerHTML = '<option value="">自動判斷</option>' + cats.map(c => `<option value="${c.id}">${c.name}</option>`).join('');
$('chips').innerHTML = site.chips.map(x => `<button type="button">${x}</button>`).join('');
$('pay').innerHTML = [['any', '幫我選付款方式'], ['ap', 'Apple Pay'], ['card', '實體卡'], ['line', 'LINE Pay'], ['jk', '街口'], ['tp', '台新 Pay'], ['op', 'OPEN錢包'], ['ic', 'icash Pay'], ['px', '全支付']].map(([k, t]) => `<button type="button" data-p="${k}" aria-pressed="${k === 'any'}">${t}</button>`).join('');
$('nl').innerHTML = site.news.map(([d, x]) => `<div><dt>${d.replace(/-/g, '/')}</dt><dd>${esc(x)}</dd></div>`).join('');
$('chg').innerHTML = site.changes.map(x => `<li>${esc(x)}</li>`).join('');
$('ck').textContent = `規則查證日 ${site.checked.replace(/-/g, '/')}，收錄 ${cards.length} 張卡。`;
if (site.repo) $('gh').innerHTML = `資料有錯或想加卡：<a href="${site.repo}" target="_blank" rel="noopener">到 GitHub 修改</a>`;
$('q').addEventListener('input', match); $('a').addEventListener('input', draw); $('mall').addEventListener('input', draw);
$('cat').addEventListener('change', () => { const c = cats.find(c => c.id === $('cat').value); picked = !!c; cat = c || E.other; $('q').value = ''; miss = false; draw(); });
$('pay').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; pay = b.dataset.p; for (const x of $('pay').children) x.setAttribute('aria-pressed', x === b); draw(); });
$('chips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { $('q').value = b.textContent; match(); } });
$('f').addEventListener('submit', e => { e.preventDefault(); $('q').blur(); });
const VIEWS = ['find', 'pick', 'relay', 'cards', 'compare'];
function route(top) {
  let [v, id] = location.hash.slice(1).split('-');
  if (v === 'set') { const L = location.hash.slice(5).split('-').filter(x => ALL[x]); if (L.length) { S.owned = L; reset(); } history.replaceState(null, '', '#pick'); v = 'pick'; }
  if (v === 'mine' && !S.owned.length) v = 'pick';
  if (v === 'mine' || v === 'market') id = (v === 'mine' ? mine() : rest())[0]?.id;
  const V = ['mine', 'market', 'card'].includes(v) && ALL[id] ? 'cards' : VIEWS.includes(v) && v !== 'cards' ? v : 'find';
  for (const x of VIEWS) $('v-' + x).hidden = x !== V;
  if (V === 'cards') page(id);
  const tab = V === 'cards' ? (own(id) ? 'mine' : 'market') : V === 'pick' ? 'mine' : V;
  for (const a of document.querySelectorAll('nav a')) if (a.hash === '#' + tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  if (top) scrollTo(0, 0);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) location.hash = b.dataset.go; });
$('mini').addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const T = [...$('mini').children], t = T[(T.indexOf(document.activeElement) + d + T.length) % T.length]; e.preventDefault(); t.click(); setTimeout(() => $('mini').querySelector('[aria-selected=true]')?.focus(), 60); });
addEventListener('hashchange', () => route(true));
drawPick(); drawRelay(); drawCompare(); match(); route();
