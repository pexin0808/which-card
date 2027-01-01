// 回饋計算測試：node --test
const test = require('node:test'), assert = require('node:assert');
const { createEngine } = require('../src/engine.js'), { load } = require('../build.js');
const { cards, cats, site } = load(), E = createEngine(cards, cats), DAY = new Date(2026, 11, 15);
const ctx = (q, o = {}) => ({ cat: E.findCat(q) || E.other, q, date: DAY, ...o });
const best = (id, q, a, pay = 'any', o) => E.best(E.byId[id], ctx(q, o), a, pay);

// 這些數字是 2026 年 12 月的規則。規則真的改了才改這裡，不要為了讓測試通過而改。
test('常見消費的回饋', () => {
  assert.equal(best('ts', '海底撈', 2000).v, 200);
  assert.equal(best('ts', '海底撈', 2000).plan, 'Chill刷');
  assert.equal(best('ts', '海底撈', 2000, 'any', { mall: true }).v, 66, '透過商場收銀不算 Chill刷');
  assert.equal(best('sport', '巷口餐廳', 5000, 'ap').v, 250);
  assert.equal(best('sport', '巷口餐廳', 10000, 'ap').v, 450);
  assert.equal(best('sport', '巷口餐廳', 5000, 'line').v, 100);
  assert.equal(best('dawho', '巷口餐廳', 16000).v, 560);
  assert.equal(best('dawho', '東京', 16000).v, 720);
  const nov = { date: new Date(2026, 10, 15) };
  assert.equal(best('u', '7-11', 500, 'any', nov).v, 50);
  assert.equal(best('u', '7-11', 5000, 'any', nov).v, 100, 'OPEN錢包每月上限 100 點');
  assert.equal(best('u', '7-11', 500).v, 0, '12 月名額已滿');
  assert.equal(best('cube', '蝦皮', 1000).plan, '玩數位');
  assert.equal(best('aov', 'Uber Eats', 500).v, 50);
});
test('店名不會比對錯', () => {
  assert.equal(E.findCat('Uber Eats').id, 'delivery');
  assert.equal(E.findCat('日本全家').id, 'jphot');
  assert.equal(E.findCat('全家').id, 'cvs');
  assert.notEqual(E.findCat('guess')?.id, 'jpbrand');
  assert.equal(best('ts', 'Brunch', 1000).plan, '好饗刷', 'Brunch 不是 BRUN不然');
});
test('機票依各銀行的航空公司名單計算', () => {
  const v = (id, q) => best(id, q, 50000, 'card').v;
  for (const q of ['機票', '中華航空', '長榮航空', '星宇航空', '台灣虎航', '國泰航空', '樂桃航空', '阿聯酋航空', '酷航', '捷星', '日本航空', '亞洲航空', '新加坡航空', '越捷航空']) assert.deepEqual([v('ts', q), v('cube', q)], [1650, 1500], q);
  for (const q of ['ANA', 'ana 全日空', '全日空', '聯合航空', '大韓航空', '達美航空', '土耳其航空', '卡達航空', '法國航空', '法航']) assert.deepEqual([v('ts', q), v('cube', q)], [150, 1500], q);
  for (const q of ['華信航空', '立榮航空', '立榮']) assert.deepEqual([v('ts', q), v('cube', q)], [1650, 150], q);
  for (const q of ['泰國航空', '越南航空', '香港快運']) assert.deepEqual([v('ts', q), v('cube', q)], [150, 150], q);
  assert.equal(best('ts', 'ANA', 50000, 'card', { cat: cats.find(c => c.id === 'fxweb') }).v, 1650, '外幣結帳算海外消費');
  assert.equal(E.findCat('達美樂').id, 'fast', '達美樂不是達美航空');
  for (const q of ['高鐵', 'Uber', '東京', 'Agoda']) assert.equal(best('cube', q, 1000, 'card').v, 30, q);
});
test('電信費和 Costco', () => {
  for (const q of ['中華電信', '台哥大', '遠傳', '電話費']) for (const id of ['sport', 'dawho', 'cube', 'ts', 'j', 'u', 'costco']) assert.equal(best(id, q, 1000, 'card').v, 0, id + ' ' + q);
  assert.equal(best('ileo', '中華電信', 1000, 'card').v, 20);
  assert.equal(best('costco', 'Costco', 1000).v, 20);
  assert.equal(best('costco', 'Costco 線上', 1000).v, 30);
  assert.equal(best('costco', '好市多加油', 1000).v, 30);
  assert.equal(best('costco', '巷口麵店', 1000).v, 10);
  for (const id of ['sport', 'dawho', 'ts', 'cube', 'j', 'u', 'ctbclp']) assert.equal(best(id, 'Costco', 1000).v, 0, '台灣 Costco 只收富邦 Costco 卡：' + id);
  assert.equal(best('ctbclp', '東京', 1000, 'card').v, 28);
  assert.equal(best('ctbclp', '東京', 1000, 'line').v, 10, '國外條碼支付只有 1%');
});
test('限時活動到期後不算', () => {
  const late = { date: new Date(2027, 0, 5) };
  assert.equal(best('ts', '海底撈', 2000, 'any', late).v, 200, 'Chill刷 2.0 到 2027/3/31');
  assert.equal(best('ts', '海底撈', 2000, 'any', { date: new Date(2027, 3, 1) }).v, 66);
  assert.equal(best('u', '7-11', 500, 'any', late).v, 50, '聯邦 OPEN錢包活動延長到 2027/6/30');
  assert.equal(best('u', '7-11', 140, 'any', late).v, 0, '2027 年要單筆滿 150 元');
  assert.equal(best('u', '7-11', 500, 'any', { date: new Date(2027, 6, 1) }).v, 0);
});
test('已刷金額會扣掉額度', () => {
  const C = E.chain(['sport', 'dawho', 'ts'], ctx('巷口餐廳', { used: { 'sport.run': 50, 'sport.pay': 240 } }));
  assert.deepEqual(C.map(t => [t.id, Math.round(t.room)]), [['sport', 2000], ['dawho', 16000], ['ts', Infinity]]);
});
test('換卡順序：回饋率一路往下，最後一張不限', () => {
  const ids = cards.map(c => c.id);
  for (const [nm, q] of site.relay) for (const set of [ids, ids.slice(0, 6), ids.slice(6)]) {
    const C = E.chain(set, ctx(q));
    for (let i = 1; i < C.length; i++) assert.ok(C[i].r <= C[i - 1].r + 1e-9, nm);
  }
});
test('每月分配不會輸給單純照換卡順序刷，總金額也對得上', () => {
  const ids = cards.map(c => c.id);
  for (const set of [ids, ids.slice(0, 6), ids.slice(6, 14)]) for (const [nm, q] of site.relay) for (const a of [3000, 30000]) {
    const it = [{ cat: ctx(q).cat, q, a }], r = E.plan(set, it, { date: DAY }), s = E.split(E.chain(set, ctx(q)), a).v;
    assert.ok(r.v >= s - .5, `${nm} ${a}：分配 ${r.v}，換卡順序 ${s}`);
    assert.ok(r.out.reduce((t, x) => t + x.a, 0) <= a + 1);
  }
});

test('自己選付款方式：這類平常不能用的要能分辨', () => {
  const ai = E.findCat('chatgpt');
  assert.equal(E.payOk(ai, 'any'), true);
  assert.equal(E.payOk(ai, 'card'), true);
  assert.equal(E.payOk(ai, 'ap'), false, 'AI 訂閱平常只能輸卡號');
  assert.equal(E.payOk(E.other, 'ap'), true);
  assert.equal(best('sport', 'chatgpt', 600).v, 12, '幫我選只比較刷卡');
  assert.equal(best('sport', 'app store', 600).v, 30, 'App 內訂閱算 App Store');
});
test('CUBE 2027 年 1 月換通路', () => {
  const jan = { date: new Date(2027, 0, 5) }, jul = { date: new Date(2027, 6, 5) };
  assert.equal(best('cube', '7-11', 1000).plan, '集精選');
  assert.deepEqual([best('cube', '7-11', 1000, 'any', jan).v, best('cube', '7-11', 1000, 'any', jan).plan], [20, '台塑家']);
  assert.equal(best('cube', '全聯', 1000).plan, '集精選');
  assert.equal(best('cube', '全聯', 1000, 'any', jan).plan, '全支付');
  assert.equal(best('cube', '全聯', 1000, 'px', jan).v, 20);
  assert.equal(best('cube', '全聯', 1000, 'ap', jan).v, 0, '2027 年起全聯直接刷 Apple Pay 沒有 2%');
  assert.equal(best('cube', '大全聯', 1000, 'ap').v, 0, '大全聯要用全支付付款');
  assert.equal(best('cube', '大全聯', 1000).v, 20);
  for (const q of ['淘寶', 'Airbnb', 'iRent', 'IKEA', '家樂福']) assert.equal(best('cube', q, 1000, 'card', jan).v, 3, q);
  for (const q of ['momo', '高鐵', '長榮航空']) assert.equal(best('cube', q, 1000, 'card', jan).v, 30, q);
  assert.equal(best('cube', 'momo', 1000, 'card', jul).v, 3, '6/30 之後的規則還沒公告');
});
test('CUBE 2027 年國內飯店只剩指定集團', () => {
  const jan = { date: new Date(2027, 0, 5) };
  for (const q of ['飯店', '福容大飯店', '圓山飯店']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('cube', q, 1000, 'card', jan).v], [30, 3], q);
  for (const q of ['和逸飯店', '煙波大飯店', '晶華酒店', '台北萬豪酒店', '君品酒店', '長榮桂冠酒店', '礁溪老爺酒店', '東橫INN', '東京飯店', '訂房', 'Agoda', '永利旅行社']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('cube', q, 1000, 'card', jan).v], [30, 30], q);
  for (const q of ['燦星旅遊', '長汎假期', '理想旅遊', 'Booking.com']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('cube', q, 1000, 'card', jan).v], [30, 3], q);
  for (const q of ['HBO Max', '小樹購', '六扇門']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('cube', q, 1000, 'card', jan).v], [30, 30], q);
  assert.deepEqual([best('cube', 'Suica', 1000, 'ap', jan).v, best('cube', 'Suica', 1000, 'card', jan).v], [30, 3], 'Suica 要在 Apple 錢包加值');
});
test('不在台新名單的店只有一般回饋', () => {
  for (const q of ['美麗華', '環球購物中心', '星聚點', 'iRent', '和運', '格上']) assert.equal(best('ts', q, 1000, 'card').v, 3, q);
  for (const q of ['新光三越', 'SOGO', '錢櫃', 'yoxi', 'NET']) assert.equal(best('ts', q, 1000, 'card').v, 33, q);
});
test('百貨、旅行社、小吃連鎖依各銀行名單計算', () => {
  for (const q of ['遠東巨城', '南紡購物中心', '中友百貨', '華泰名品城']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('ts', q, 1000, 'card').v], [30, 33], q);
  for (const q of ['台茂購物中心', '大江國際購物中心', '大江', 'CITYLINK', '秀泰生活', '大葉高島屋', '太平洋百貨']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('ts', q, 1000, 'card').v], [30, 3], q);
  for (const q of ['易遊網', '東南旅遊', '五福旅遊', '山富旅遊']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('ts', q, 1000, 'card').v], [30, 33], q);
  for (const q of ['喜鴻假期', 'Hotels.com']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('ts', q, 1000, 'card').v], [3, 33], q);
  for (const q of ['拉亞漢堡', 'SUBWAY', '黑沃咖啡']) assert.deepEqual([best('cube', q, 1000, 'card').v, best('sport', q, 1000).v, best('dawho', q, 1000).v], [30, 0, 0], q);
  for (const q of ['LINE GO', '大買家', '佑全']) assert.deepEqual([best('ts', q, 1000, 'card').v, best('cube', q, 1000, 'card').v], [33, 3], q);
  for (const q of ['U-POWER', 'EVOASIS', '車麻吉']) assert.equal(best('cube', q, 1000, 'card').v, 20, q);
  assert.equal(best('sp55688', '麥當勞', 1000).v, 0, '小額支付平台不算一般消費');
  assert.equal(E.findCat('NET').id, 'other', 'NET 不是 Netflix');
});
test('國外的店不會算成台灣的店，歐洲實體店依各卡規定', () => {
  for (const q of ['日本UNIQLO', '日本松本清', '大國藥妝', '日本無印良品']) { assert.equal(E.findCat(q).id, 'jp', q); assert.equal(best('kuma', q, 1000, 'card').v, 85, q); }
  for (const [q, id] of [['日本全家', 'jphot'], ['日本環球影城', 'jphot'], ['日本航空', 'travel'], ['大葉高島屋', 'dept'], ['台灣唐吉訶德', 'hyper'], ['法國航空', 'travel'], ['法國', 'abroad'], ['德國', 'abroad']]) assert.equal(E.findCat(q).id, id, q);
  for (const id of ['j', 'u', 'linebank']) for (const q of ['歐洲', '法國', '德國']) assert.equal(best(id, q, 1000, 'card').v, 0, id + ' ' + q);
  for (const id of ['aov', 'eco']) assert.deepEqual([best(id, '香港', 1000, 'card').v, best(id, '美國', 1000, 'card').v], [10, 50], id);
});

test('吉鶴日本超商：Apple Pay 的登錄加碼', () => {
  const u = o => ({ opts: { u: o } });
  assert.equal(best('u', '日本超商', 2000, 'card').v, 110, '實體卡：日幣 2.5% + 熱門店 3%');
  assert.equal(best('u', '日本超商', 2000, 'any', u({ reg: true })).v, 140);
  assert.equal(best('u', '日本超商', 2000, 'card', u({ reg: true })).v, 110, '刷實體卡沒有行動支付加碼');
});

test('永豐幣倍卡和聯邦 M 卡', () => {
  assert.equal(best('dual', '東京', 10000).v, 600, '國外 2% + 精選通路 4%');
  assert.equal(best('dual', '東京', 10000, 'any', { opts: { dual: { task: false } } }).v, 200);
  assert.equal(best('dual', '日本超商', 1000).v, 0, '官網排除連鎖超商，先算 0');
  assert.equal(best('dual', '巷口麵店', 1000).v, 10);
  assert.equal(best('dual', '全聯', 1000).v, 0);
  assert.equal(best('ubotm', '台鐵', 1000).v, 60);
  assert.equal(best('ubotm', '台鐵', 10000).v, 400, '6% 每月上限 300 元，之後 1%');
  assert.equal(best('ubotm', '高鐵', 1000).v, 10, '高鐵不在 6% 名單');
  assert.equal(best('ubotm', 'uber eats', 1000).v, 10);
  assert.equal(best('ubotm', '東京', 1000).v, 30);
  assert.equal(best('ubotm', '巷口麵店', 1000, 'any', { opts: { ubotm: { ebill: false } } }).v, 5);
});

test('玉山 Unicard 在小額支付平台的店沒有回饋', () => {
  assert.equal(best('unicard', '麥當勞', 1000).v, 0);
  assert.equal(best('unicard', '麥當勞', 1000, 'line').v, 0, '用 LINE Pay 也不算');
  assert.equal(best('unicard', '巷口麵店', 1000, 'line').v, 35, '一般店家用 LINE Pay 3.5%');
});

test('用全支付付款', () => {
  for (const q of ['全聯', '大全聯']) {
    const r = best('cube', q, 2000, 'px');
    assert.equal(r.v, 40, q);
    assert.equal(r.plan, '全支付');
  }
  assert.equal(best('cube', '巷口麵店', 1000, 'px').v, 20);
  assert.equal(best('cube', '麥當勞', 1000, 'px').v, 0, '小額支付平台的店不算');
  assert.equal(best('cube', 'momo', 1000, 'px').v, 0, '全支付方案限出示付款碼或掃碼');
  assert.equal(best('jcb', '巷口麵店', 1000, 'px').v, 40);
  assert.equal(best('unicard', '巷口麵店', 1000, 'px').v, 35);
  assert.equal(best('ubear', '巷口麵店', 1000, 'px').v, 30);
  for (const id of ['jcb', 'unicard', 'ubear']) assert.equal(best(id, '全聯', 2000, 'px').v, 0, id);
});

test('全聯週三玉山日', () => {
  const wed = { date: new Date(2026, 11, 23) };
  assert.equal(best('unicard', '全聯', 1000, 'px', wed).v, 100);
  assert.equal(best('unicard', '全聯', 2000, 'px', wed).v, 100, '每週三上限 100 點');
  assert.equal(best('unicard', '全聯', 999, 'px', wed).v, 0);
  assert.equal(best('unicard', '全聯', 1000, 'ap', wed).v, 0, '要用全支付或 PX Pay');
  assert.equal(best('unicard', '全聯', 1000, 'px', { date: new Date(2027, 0, 6) }).v, 0, '2027 年沒有');
});

test('12/18 照官網補上的店家', () => {
  assert.equal(best('ts', '茶之魔手', 1000).v, 100, '台新官網：名稱下架但仍照 Chill刷 回饋');
  assert.equal(best('ts', '八曜和茶', 1000).plan, 'Chill刷');
  assert.equal(E.findCat('茶之魔手').id, 'fast');
  assert.equal(best('sp55688', '裕電', 1000).v, 40, '55688 指定充電站 4%');
  assert.equal(best('sp55688', 'EVALUE', 1000).v, 40);
  for (const q of ['BEGIN', 'BEGIN 充電']) assert.equal(best('sp55688', q, 1000).v, 40, q);
  assert.equal(best('sp55688', 'Beginner 咖啡', 1000).v, 10, '不是 BEGIN 充電站');
  assert.equal(best('uniopen', '統一生機', 1000).v, 30, '統一集團 3%');
  assert.equal(best('diamond', 'Selfridges', 1000).v, 30, '匯鑽指定國外網購 3%');
  assert.equal(best('diamond', 'PayPal', 1000).v, 30);
});

test('全聯週末卡友日提醒', () => {
  const at = (q, d, a, pay) => E.promosOf({ ...ctx(q), date: d }, a, pay), sat = new Date(2026, 11, 19), sun = new Date(2026, 11, 27);
  assert.equal(at('全聯', sat, 1200, 'px').length, 1);
  assert.equal(at('全聯', sun, 2000, 'any').length, 1);
  assert.equal(at('全聯', sat, 1199, 'px').length, 0, '沒滿 1,200 元');
  assert.equal(at('全聯', new Date(2026, 11, 18), 2000, 'px').length, 0, '平日');
  assert.equal(at('全聯', new Date(2027, 0, 2), 2000, 'px').length, 0, '活動結束');
  assert.equal(at('全聯', sat, 2000, 'ap').length, 0, '要用全支付或 PX Pay');
  assert.equal(at('大全聯', sat, 2000, 'px').length, 0, '官網只寫全聯');
  assert.equal(at('7-11', sat, 2000, 'px').length, 0);
  const [p] = at('全聯', sat, 2000, 'px');
  assert.match(E.promoLine(p, E.byId.ts), /36 全點/);
  assert.match(E.promoLine(p, E.byId.sport), /360 福利點/);
  assert.equal(E.promoLine(p, E.byId.hsbctravel), '', '滙豐沒有參加');
  assert.equal(best('cube', '全聯', 2000, 'px', { date: sat }).v, 40, '限量活動不算進金額');
});

test('12/21 照官網修正的規則', () => {
  for (const q of ['晶華酒店', '台北君悅酒店', '煙波大飯店', '礁溪老爺酒店', '捷絲旅']) assert.deepEqual([best('ts', q, 1000, 'card').v, best('ts', q, 1000, 'card').plan], [33, '好饗刷'], q);
  for (const q of ['福容大飯店', '圓山飯店', '飯店']) assert.equal(best('ts', q, 1000, 'card').v, 3, q + ' 不在台新指定飯店名單');
  for (const q of ['Agoda', '訂房', 'Agoda 飯店', '東京飯店', '機票', '雄獅旅行社']) assert.equal(best('ts', q, 1000, 'card').v, 33, q);
  assert.equal(best('unicard', '福容大飯店', 1000, 'card').v, 10, '國內飯店不在百大名單');
  assert.equal(best('unicard', 'Booking.com', 1000, 'card').v, 35);
  const jcb = { opts: { cube: { jcb: true } } };
  for (const [q, v] of [['東京', 30], ['日本全家', 30], ['BicCamera', 35], ['日本UNIQLO', 50], ['台灣唐吉訶德', 50]]) assert.equal(best('cube', q, 1000, 'card', jcb).v, v, 'JCB冬日遊 ' + q);
  assert.equal(best('aov', '東京', 12500, 'card', { used: { 'aov.c1': 500 } }).v, 625, '精選通路刷滿，國外的上限另外算');
  assert.equal(best('eslite', '巷口麵店', 20000).v, 460);
  assert.equal(best('eslite', '巷口麵店', 30000).v, 490, '超過上限後還有 0.3%');
  assert.deepEqual([best('sp55688', '巷口餐廳', 1000, 'card').v, best('sp55688', '巷口餐廳', 1000, 'ap').v, best('sp55688', 'foodpanda', 1000, 'ap').v], [40, 10, 40], '餐廳用行動支付不算');
  assert.equal(best('dual', 'AsiaYo', 1000).v, 50);
  assert.equal(best('kuma', '日本東橫INN', 1000, 'card').v, 85);
});

test('滙豐旅人卡三種等級', () => {
  const v = (tier, q, pay = 'card') => best('hsbctravel', q, 9000, pay, { opts: { hsbctravel: { tier } } }).v;
  for (const [tier, abroad, home] of [[1, 135, 135], [2, 180, 150], [3, 270, 150]]) {
    for (const q of ['東京', '德國', '美國', 'Amazon']) assert.equal(v(tier, q), abroad, tier + q);
    for (const q of ['巷口麵店', '全聯', '7-11', '麥當勞', '保費', 'Netflix']) assert.equal(v(tier, q), home, tier + q);
  }
  for (const q of ['繳稅', '中華電信', '悠遊卡', 'Costco']) assert.equal(v(3, q), 0, q);
  assert.equal(v(3, '7-11', 'ic'), 0, 'icash Pay 綁卡沒有積分');
});

test('台新 Chill刷 2.0（2027/1/1 到 3/31）換店家', () => {
  const v = (q, d) => best('ts', q, 1000, 'card', { date: d }).v, dec = new Date(2026, 11, 31), jan = new Date(2027, 0, 1), mar = new Date(2027, 2, 31), apr = new Date(2027, 3, 1);
  for (const q of ['50嵐', '得正']) assert.deepEqual([v(q, dec), v(q, jan), v(q, mar), v(q, apr)], [100, 100, 100, 3], q);
  for (const q of ['壽司郎', '藏壽司', '起家雞', '橋村炸雞']) assert.deepEqual([v(q, dec), v(q, jan)], [33, 100], q);
  for (const q of ['可不可', '一沐日', '路易莎']) assert.deepEqual([v(q, dec), v(q, jan)], [3, 100], q);
  for (const q of ['茶之魔手', '八曜和茶']) assert.deepEqual([v(q, dec), v(q, jan)], [100, 3], q);
  for (const q of ['寵物公園', '東森寵物', 'HAY', '瑪黑家居', 'Nike', 'Netflix']) assert.equal(v(q, jan), 50, q);
  for (const q of ['PUMA', 'HOKA', 'Apple Store']) assert.equal(v(q, jan), 3, q);
  assert.equal(v('淘寶', jan), 33, '淘寶改切數趣刷');
  assert.equal(best('ts', '壽司郎', 1000, 'card', { date: jan, mall: true }).v, 33, '開在商場裡改切好饗刷');
});

test('12/23 照官網修正的規則', () => {
  assert.deepEqual(['日本超商', '日本全家', 'LAWSON', '唐吉訶德', 'Suica'].map(q => best('kuma', q, 1000, 'card').v), [25, 25, 25, 85, 85], '熊本熊指定店沒有日本超商');
  for (const q of ['日本迪士尼', '日本環球影城', 'Xpark', '海底撈']) assert.equal(best('live', q, 1000, 'card').v, 49, 'Live+ ' + q);
  assert.equal(best('live', '東京', 1000, 'card').v, 19);
  assert.equal(best('ctbclp', '全國加油站', 2000).v, 100);
  assert.equal(best('ctbclp', '全國加油站', 3000, 'card').v, 113, '單筆最多算 2,250 元');
  assert.equal(best('ctbclp', '中油', 2000).v, 20);
  assert.equal(best('dual', 'Suica', 1000).v, 60);
  assert.equal(best('lai', '福勝亭', 1000, 'line', { date: new Date(2026, 11, 24) }).v, 70, '三商集團');
  assert.deepEqual([best('jko', '日月亭', 1000, 'jk').v, best('jko', '日月亭', 1000, 'card').v], [35, 25]);
  assert.deepEqual([new Date(2026, 11, 31), new Date(2027, 0, 5), new Date(2027, 6, 1)].map(date => best('jcb', '保費', 1000, 'card', { date }).v), [0, 10, 0], '永豐 JCB 代扣保費 1%');
  const jcb = { opts: { cube: { jcb: true } } };
  for (const q of ['日本松本清', '大國藥妝']) assert.equal(best('cube', q, 1000, 'card', jcb).v, 35, q);
});

test('12/23 補核對：台新 LINE Pay 券、Unicard 百大名單、U Bear', () => {
  const c = { opts: { ts: { coupon: true } } }, d = (y, m, x) => ({ ...c, date: new Date(y, m, x) }), v = o => best('ts', '巷口麵店', 1000, 'line', o).v;
  assert.deepEqual([v(d(2026, 11, 31)), v(d(2027, 0, 1)), v(d(2027, 2, 31)), v(d(2027, 3, 1))], [38, 30, 30, 23]);
  assert.equal(best('ts', '巷口麵店', 100000, 'line', d(2027, 0, 5)).v, 2600, '2027 年券每月上限 300 點');
  for (const q of ['中油', '秀泰生活', '環球購物中心', '紐西蘭', '五福旅遊', '特斯拉']) assert.equal(best('unicard', q, 1000, 'card').v, 35, q);
  for (const q of ['台塑石油', '全國加油站', '漢神巨蛋', '易遊網', '瑞士', '寶雅']) assert.equal(best('unicard', q, 1000, 'card').v, 10, q);
  for (const q of ['台亞', '福懋']) assert.deepEqual([best('unicard', q, 1000, 'card').v, best('unicard', q, 1000, 'line').v], [0, 25], q);
  assert.equal(best('ubear', '巷口麵店', 1000, 'ic').v, 30);
});

test('12/25 照官網修正的規則', () => {
  const v = (id, q, pay = 'card', o) => best(id, q, 1000, pay, o).v;
  for (const q of ['Suica', 'PASMO', 'ICOCA', '雲朗', '台灣Bolt']) assert.equal(v('ts', q), 33, q);
  for (const q of ['肯德基', '必勝客', '摩斯']) assert.deepEqual([v('ts', q, 'line'), v('ts', q, 'line', { opts: { ts: { coupon: true } } }), v('ts', q)], [23, 38, 3], q);
  for (const q of ['LAWSON', 'BicCamera', '韓國 GS25', '韓國 DAISO']) assert.equal(v('ts', q, 'tp'), 38, '台新 Pay+ ' + q);
  assert.equal(v('ts', '日本全家', 'tp'), 0, '不在台新 Pay+ 列出的店');
  assert.equal(E.findCat('韓國 DAISO').id, 'krth', '不是台灣的大創');
  for (const q of ['東南旅遊', '雄獅旅遊', '可樂旅遊']) assert.equal(v('ubotm', q), 60, q);
  for (const q of ['喜鴻假期', '燦星旅遊', '易飛']) assert.equal(v('ubotm', q), 10, q + ' 不在 M卡 6 家旅行社');
  assert.deepEqual([v('ubear', '露天'), v('ubear', 'Google One'), v('ubear', '麥當勞'), v('ubear', '麥當勞', 'line')], [30, 100, 0, 0]);
  assert.deepEqual([v('momo', '法國'), v('momo', '東京'), v('momo', 'TikTok')], [0, 10, 0]);
});

test('聯邦吉鶴 2027 年新制', () => {
  const on = { opts: { u: { auto: true, reg: true } } }, jan = { date: new Date(2027, 0, 5) }, dec = { date: new Date(2026, 11, 31) }, jul = { date: new Date(2027, 6, 1) };
  const v = (q, pay, d, a = 1000) => [best('u', q, a, pay, d).v, best('u', q, a, pay, { ...d, ...on }).v];
  assert.deepEqual([v('巷口麵店', 'card', dec), v('巷口麵店', 'card', jan), v('巷口麵店', 'card', jul)], [[10, 10], [10, 20], [10, 10]], '沒勾扣繳就只有 1%');
  assert.deepEqual([v('東京', 'card', jan), v('東京', 'ap', jan)], [[25, 35], [25, 60]]);
  assert.deepEqual([v('日本7-11', 'card', jan), v('日本7-11', 'ap', jan)], [[55, 65], [55, 90]], '最高 9%');
  assert.deepEqual([v('唐吉訶德', 'card', dec), v('唐吉訶德', 'card', jan)], [[55, 55], [25, 35]], '1/1 起不是熱門店');
  assert.deepEqual([v('哈利波特影城', 'card', dec)[0], v('哈利波特影城', 'card', jan)[0]], [25, 55]);
  for (const q of ['UNIQLO', '大創', 'LOPIA', 'icolor']) assert.deepEqual([v(q, 'card', jan), v(q, 'line', jan)], [[50, 60], [10, 20]], q);
  assert.equal(v('東京', 'ap', jan, 30000)[1], 1650, 'Apple Pay 加碼每月上限 600 元');
  assert.deepEqual([v('保費', 'card', jan), v('全聯', 'card', jan), v('德國', 'card', jan)], [[0, 0], [0, 0], [0, 0]]);
});

test('玉山 2027 年換名單', () => {
  const dec = { date: new Date(2026, 11, 31) }, jan = { date: new Date(2027, 0, 5) }, apr = { date: new Date(2027, 3, 1) };
  const v = (id, q, pay, d, a = 1000) => best(id, q, a, pay, d).v;
  assert.deepEqual([v('unicard', '巷口麵店', 'jk', dec), v('unicard', '巷口麵店', 'jk', jan), v('unicard', '巷口麵店', 'line', jan)], [35, 10, 35], '街口移出百大');
  assert.deepEqual([v('unicard', '屈臣氏', 'card', dec), v('unicard', '屈臣氏', 'card', jan), v('unicard', '屈臣氏', 'line', jan)], [35, 10, 35]);
  for (const q of ['美廉社', '好樂迪', '秀泰影城']) assert.deepEqual([v('unicard', q, 'card', dec), v('unicard', q, 'card', jan)], [10, 35], q);
  assert.deepEqual([v('kuma', '巷口麵店', 'jk', dec), v('kuma', '巷口麵店', 'jk', jan), v('kuma', '巷口麵店', 'jk', apr)], [5, 65, 5], '熊本熊綁街口 6.5% 只到 3/31');
  assert.deepEqual([v('kuma', '日本松本清', 'card', dec, 10000), v('kuma', '日本松本清', 'card', jan, 10000), v('kuma', '日本松本清', 'card', apr, 10000)], [750, 650, 250], '上限 500 降為 400');
  for (const q of ['7-11', '麥當勞', '福懋']) assert.equal(v('kuma', q, 'jk', jan), 0, q);
});

test('永豐幣倍卡延長到 2027/6/30', () => {
  const at = (m, o) => best('dual', '東京', 1000, 'ap', { date: new Date(2027, m, 1), opts: { dual: o || {} } }).v;
  assert.deepEqual([at(0), at(5), at(6)], [60, 60, 20]);
  assert.deepEqual([at(0, { newap27: true }), at(6, { newap27: true })], [80, 20], '新申辦加碼到 6/30');
});

test('只輸入國外店名，不會當成國內店', () => {
  const jan = { date: new Date(2027, 0, 12) };
  assert.deepEqual(['樂天世界', '吉卜力公園', 'Sugi藥妝', '杉藥局', '康是美藥妝'].map(q => E.findCat(q).id), ['krth', 'jp', 'jp', 'jp', 'drug']);
  for (const q of ['樂天世界', '吉卜力公園']) assert.equal(best('live', q, 1000, 'card').v, 49, q);
  assert.equal(best('dual', 'Sugi藥妝', 1000, 'card').v, 60);
  assert.deepEqual([best('kuma', '吉卜力公園', 1000, 'card').v, best('kuma', '吉卜力公園', 1000, 'card', jan).v], [25, 85], '1/1 起才是熊本熊指定店');
  assert.equal(best('ts', 'skm pay', 1000, 'card').v, 33);
});

test('12/28 照官網核對的規則：吉鶴 2027 年名單、餐廳現折、星展小額支付', () => {
  const dec = { date: new Date(2026, 11, 29) }, jan = { date: new Date(2027, 0, 5) }, jul = { date: new Date(2027, 6, 6) };
  const v = (id, q, o = dec, a = 1000, pay = 'card') => best(id, q, a, pay, o).v;
  for (const q of ['松本清', '三友藥妝', "Tomod's", '日藥本舖', '思夢樂', 'GU', 'GLOBAL WORK', 'niko and']) assert.deepEqual([v('u', q), v('u', q, jan)], [50, 50], q);
  for (const q of ['札幌藥妝', '蔦屋']) assert.deepEqual([v('u', q), v('u', q, jan)], [50, 10], q + ' 不在 2027 年名單');
  assert.equal(v('u', 'UNIQLO', jan, 20000), 700, '名店加碼每月上限 500 元');
  for (const o of [dec, jan]) assert.equal(v('u', 'Suica', o, 1000, 'ap'), 0, '日本交通卡儲值不算一般消費');
  assert.deepEqual([v('u', '屋馬', jan), v('u', '屋馬', jan, 2000), v('u', '勝博殿', jan), v('u', '東京油組', jan, 500), v('u', '勝博殿', jul)], [10, 220, 110, 55, 10]);
  assert.equal(v('u', '勝博殿', { date: new Date(2027, 0, 9) }), 10, '週六沒有現折');
  assert.equal(v('u', '日本橋海鮮丼', { date: new Date(2027, 0, 8) }), 10, '只到週四');
  assert.equal(E.findCat('東京油組総本店').id, 'dining', '不是日本的店');
  assert.deepEqual([v('eco', '麥當勞'), v('eco', '保費'), v('eco', '7-11', dec, 1000, 'jk')], [0, 10, 10]);
  assert.deepEqual([v('aov', '星巴克'), v('aov', '麥當勞'), v('aov', '巷口麵店')], [0, 90, 10]);
  assert.deepEqual([v('aov', '法國', dec, 10000), v('aov', '法國', dec, 20000), v('aov', '東京', dec, 20000)], [500, 500, 700], '歐洲沒有基本 1%');
  assert.equal(best('ts', '漢神洲際', 1000, 'card').plan, '大筆刷', '是百貨，不是洲際酒店');
});

test('12/29 照官網比對修正', () => {
  const at = (id, q, a, pay, date, opts = {}) => best(id, q, a, pay, { date, opts: { [id]: opts } }).v;
  const even = new Date(2027, 0, 6), odd = new Date(2027, 0, 5), dec = new Date(2026, 11, 30), auto = { auto: true };
  // 賴點卡 2027：LINE Pay +1% 要扣繳並登錄，偶數日 +5% 每月上限 100 點
  assert.deepEqual([at('lai', '海底撈', 1000, 'line', even), at('lai', '海底撈', 1000, 'line', even, auto), at('lai', '海底撈', 1000, 'line', odd, auto)], [60, 70, 20]);
  assert.equal(at('lai', '海底撈', 3000, 'line', even), 130, '偶數日加碼上限 100 點');
  assert.equal(at('lai', '巷口麵店', 60000, 'line', odd, auto), 1200, 'LINE Pay +1% 上限 600 點');
  for (const q of ['爭鮮', '路易莎', '50嵐', '迪卡儂']) assert.deepEqual([at('lai', q, 1000, 'line', dec), at('lai', q, 1000, 'line', even)], [70, 10], q);
  assert.equal(at('lai', '特力屋', 1000, 'line', even), 60);
  // M卡 2027
  for (const q of ['台鐵', 'Bolt', '加利利旅遊', '旅天下', 'Agoda']) assert.equal(at('ubotm', q, 1000, 'card', odd), 60, q);
  for (const q of ['高鐵', '喜鴻假期', 'Uber Eats']) assert.equal(at('ubotm', q, 1000, 'card', odd), 10, q);
  assert.deepEqual([at('ubotm', 'Amazon', 1000, 'card', dec), at('ubotm', 'Amazon', 1000, 'card', odd), at('ubotm', '德國', 1000, 'card', odd)], [15, 30, 30]);
  for (const id of ['u', 'lai', 'linebank', 'ubotm']) assert.equal(at(id, '7-11', 2000, 'op', odd), 100, id);
  // 漏掉的店
  for (const q of ['六福村', '小人國', '劍湖山', 'eBay']) assert.equal(at('live', q, 1000, 'card', dec), 49, q);
  for (const q of ['bb.q CHICKEN', '平安京茶事']) assert.equal(at('ts', q, 1000, 'card', odd), 100, q);
  assert.deepEqual([at('unicard', '小米', 1000, 'card', dec), at('unicard', '小米粥', 1000, 'card', dec)], [35, 10]);
  assert.equal(at('dual', '歐特儀松山機場停車', 1000, 'card', odd), 50);
});

test('12/30 照官網補上漏掉的店', () => {
  const at = (id, q, a, pay, date) => best(id, q, a, pay, { date }).v, dec = new Date(2026, 11, 31), jan = new Date(2027, 0, 5);
  for (const d of [dec, jan]) assert.deepEqual([at('ts', '不然', 1000, 'card', d), at('ts', 'Brun', 1000, 'card', d), at('ts', '早午餐 brunch', 1000, 'card', d) < 100], [100, 100, true]);
  assert.deepEqual([at('jko', '日月商場', 1000, 'jk', jan), at('jko', '日月商場', 1000, 'card', jan)], [35, 25]);
  // 官網百大名單有的百貨、旅行社
  for (const q of ['統一時代百貨', '環球購物中心', '秀泰生活', '漢神百貨', '漢神洲際', '大巨蛋', '喜鴻', '加利利']) assert.equal(at('unicard', q, 1000, 'card', jan), 35, q);
  assert.equal(at('unicard', '漢神巨蛋', 1000, 'card', jan), 10);
});

test('2027 年第一季新規則（1/1 核對）', () => {
  const at = (id, q, a, pay, date, opts = {}) => best(id, q, a, pay, { date, opts: { [id]: opts } }).v;
  const dec = new Date(2026, 11, 31), jan = new Date(2027, 0, 1), feb = new Date(2027, 1, 1), apr = new Date(2027, 3, 1), jun = new Date(2027, 5, 30);
  // 中信 uniopen：國外實體 11% 降為 6%，統一集團上限 500 降為 300，icash Pay +4% 降為 +3%
  assert.deepEqual([at('uniopen', '東京', 5000, 'card', dec), at('uniopen', '東京', 5000, 'card', jan), at('uniopen', '東京', 5000, 'card', jun)], [550, 300, 300]);
  assert.deepEqual([at('uniopen', '東京', 20000, 'card', dec), at('uniopen', '東京', 20000, 'card', jan)], [1100, 1000], '加碼上限 500 降為 400');
  assert.deepEqual([at('uniopen', '康是美', 30000, 'card', dec), at('uniopen', '康是美', 30000, 'card', jan)], [800, 600], '統一集團加碼上限 500 降為 300');
  assert.deepEqual([at('uniopen', '7-11', 1000, 'ic', dec), at('uniopen', '7-11', 1000, 'ic', jan), at('uniopen', '7-11', 100, 'ic', jan)], [70, 60, 3], 'icash Pay 單筆滿 199 元才加碼');
  // 富邦 J：登錄加碼到 3/31，澳洲、紐西蘭沒有回饋
  assert.deepEqual([jan, apr].map(d => at('j', '東京', 10000, 'card', d, { reg: true })), [600, 300]);
  assert.deepEqual([at('j', '澳洲', 1000, 'card', jan), at('j', '紐西蘭', 1000, 'card', jan), at('j', '美國', 1000, 'card', jan)], [0, 0, 10]);
  // 富邦 momo：每期上限 2,000 mo 幣只到 1 月結帳的帳單
  assert.deepEqual([at('momo', 'momo', 100000, 'card', jan), at('momo', 'momo', 100000, 'card', feb)], [2333, 1667]);
  // 街口聯名卡：Apple 媒體服務要綁街口支付付款才有 1%
  assert.deepEqual([at('jko', 'App Store', 1000, 'card', jan), at('jko', 'App Store', 1000, 'jk', jan)], [0, 10]);
  // 官網名單有、原本漏掉的店
  for (const q of ['永樂酒店', '了了礁溪', '寶桑町屋']) assert.equal(best('ts', q, 1000, 'card', { date: jan }).plan, '好饗刷', q);
  for (const q of ['Brisé', '海上', '如嬌']) assert.equal(at('cube', q, 1000, 'card', jan, { birthday: true }), 100, q);
  assert.ok(at('cube', '海上樂園', 1000, 'card', jan, { birthday: true }) < 100);
});
