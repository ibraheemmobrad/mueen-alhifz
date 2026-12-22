import { $, esc, AR, today, addDays, shuffle, bare, loadQuran, Q, sname, wordsOf, KIND, METHODS, DEF_FL, stepsFromDoc, plan, unitTitle, unitWhere, player, IC, SURAH_ORDER, uid, installCard } from './core.js';
import * as D from './data.js';

const sid = (() => {
  // The installed app opens without ?id=, so remember the student's id on this device.
  const q = new URLSearchParams(location.search).get('id');
  try { if (q) localStorage.setItem('mueen:sid', q); else return localStorage.getItem('mueen:sid'); } catch (e) { }
  return q;
})();
let cfg = null, steps = [], P = null, screen = 'home', ui = {}, ses = null, lastAct = 0, saveT = 0;
const app = $('#app');
const rec = () => cfg?.rec || 'husary_m';
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ar', { granularity: 'grapheme' }) : null;
const firstG = w => SEG ? ([...SEG.segment(w)][0]?.segment || w) : w.slice(0, 2);
const blank = w => `<span class="blank" style="width:${Math.max(1.2, w.length * .34)}em"></span>`;

/* ---------- saving + activity ---------- */
function touch() {
  const now = Date.now(), d = today();
  const dt = lastAct ? Math.min(now - lastAct, 120000) / 1000 : 0; lastAct = now;
  if (!ses) ses = { id: d + '-' + uid(6), start: now, sec: 0, steps: 0, reps: 0, errs: 0, helps: 0, rev: [], fin: 0, errAyat: {} };
  ses.last = now; ses.sec = Math.round(ses.sec + dt); ses.ward = P.ward || null;
  P.log = P.log || {}; const L = P.log[d] = P.log[d] || { sec: 0, steps: 0, errs: 0, rev: 0 };
  L.sec = Math.round(L.sec + dt);
  P.last = now;
  const keys = Object.keys(P.log).sort(); while (keys.length > 60) delete P.log[keys.shift()];
}
const logDay = () => P.log[today()];
function persist(now) {
  clearTimeout(saveT);
  const go = () => { D.saveState(sid, P).catch(() => { }); if (ses) D.saveSession(sid, ses.id, ses).catch(() => { }); };
  if (now) go(); else saveT = setTimeout(go, 1200);
}
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && P) persist(true); });
addEventListener('pagehide', () => { if (P) persist(true); });
function markErr(u) {
  P.errs = (P.errs || 0) + 1; logDay().errs++; if (ses) ses.errs++;
  if (u && P.ward) { const k = P.ward.s + ':' + u.a; P.errAyat = P.errAyat || {}; P.errAyat[k] = (P.errAyat[k] || 0) + 1; if (ses) ses.errAyat[k] = (ses.errAyat[k] || 0) + 1; }
}

/* ---------- text renderers ---------- */
const ayahText = (s, a) => esc(Q[s - 1].v[a - 1]) + ` <span class="num">${AR(a)}</span>`;
function rangeText(s, f, t) { let h = ''; for (let a = f; a <= t; a++) h += ayahText(s, a) + ' '; return h; }
function pointerText(s, f, t) { let h = '', i = 0; for (let a = f; a <= t; a++) h += wordsOf(s, a).map(w => `<span class="wd${i++ === ui.pi ? ' on' : ''}">${esc(w)}</span>`).join(' ') + ` <span class="num">${AR(a)}</span> `; return h; }
function fadeText(s, f, t, st) {
  let h = ''; for (let a = f; a <= t; a++) h += wordsOf(s, a).map((w, i) => {
    if (st === 1 && i % 2) return blank(w);
    if (st === 2 && i > 0) return `<span>${esc(firstG(w))}</span><span class="blank" style="width:1em"></span>`;
    if ((st === 3 && i > 0) || st === 4) return blank(w);
    return esc(w);
  }).join(' ') + ` <span class="num">${AR(a)}</span> `; return h;
}
function cueText(s, f, t) { let h = ''; for (let a = f; a <= t; a++) { const w = wordsOf(s, a); h += `<span>${esc(w[0])}</span> ` + w.slice(1).map(blank).join(' ') + ` <span class="num">${AR(a)}</span> `; } return h; }
function hiddenBox(s, f, t) {
  if (ui.show) return rangeText(s, f, t);
  if (ui.help) { let left = ui.help, h = ''; for (let a = f; a <= t && left > 0; a++) { const w = wordsOf(s, a), k = Math.min(left, w.length); h += `<span class="peek">${esc(w.slice(0, k).join(' '))}</span>` + (k === w.length ? ` <span class="num">${AR(a)}</span> ` : ' …'); left -= k; } return h; }
  let chips = ''; for (let a = f; a <= t; a++) chips += `<span>${AR(a)}</span>`;
  return `<div class="hid">${IC.eye}<p>${f === t ? 'الآية مخفية' : 'الآيات مخفية'}، سمّعها من حفظك</p><div class="chips">${chips}</div></div>`;
}
function beads(n, of) { if (of > 12) return ''; let h = ''; for (let i = 0; i < of; i++) h += `<i class="${i < n ? 'f' : ''}"></i>`; return `<div class="beads" aria-hidden="true">${h}</div>`; }

/* ---------- reviews: sabaq / sabqi / manzil ---------- */
function dueReviews() {
  const t = today(), Dn = (P.done || []).map((d, i) => ({ ...d, i })), sq = cfg.rv?.sq ?? 7;
  const sabqi = Dn.filter(d => d.at > addDays(t, -sq) && d.at < t && d.last < t);
  const old = Dn.filter(d => d.at <= addDays(t, -sq));
  const doneToday = old.filter(d => d.last === t).length;
  const manzil = old.filter(d => d.last < t).sort((x, y) => x.last < y.last ? -1 : 1).slice(0, Math.max(0, (cfg.rv?.mz ?? 1) - doneToday));
  return [...sabqi.map(d => ({ ...d, kind: 'السبقي' })), ...manzil.map(d => ({ ...d, kind: 'المنزل' }))];
}

/* ---------- screens ---------- */
const U = () => plan(steps, P.ward);
function sHome() {
  const w = P.ward, L = U(), u = L[P.u];
  let stones = ''; for (let a = w.f; a <= w.t; a++) { const li = L.findIndex(x => x.last && x.a === a); const d = P.fin || (li >= 0 && li < P.u); const now = !P.fin && u && u.a === a && u.sc !== 'w' && u.sc !== 'b'; stones += `<div class="${d ? 'd' : now ? 'c' : ''}">${d ? IC.starS : AR(a)}</div>`; }
  stones += `<div class="end ${P.fin ? 'd' : ''}">${IC.starS}<span>الورد كاملًا</span></div>`;
  const due = dueReviews();
  return `<div class="hero"><h1>أهلًا يا ${esc(cfg.n)}</h1><div class="pills"><span class="pill gold">${IC.starS}معك ${AR(P.stars || 0)} نجمة</span><span class="pill">طريقتك: ${esc(METHODS[cfg.p]?.t || 'طريقة خاصة من معلمك')}</span></div></div>
  <div class="ward"><small>وردي</small><h2>سورة ${esc(sname(w.s))}</h2><div class="range">من الآية ${AR(w.f)} إلى الآية ${AR(w.t)}</div>${!P.fin && P.u ? `<div class="prog"><i style="width:${Math.round(100 * P.u / L.length)}%"></i></div>` : ''}
  ${P.fin ? `<button class="go green" id="newWard">اختر وردًا جديدًا</button>` : `<button class="go" id="start">${P.u ? 'أكمل' : 'ابدأ'}</button><div class="cnt">${AR(L.length)} خطوة في هذا الورد${P.u ? `، أنجزت ${AR(P.u)}` : ''}</div>`}
  ${P.fin ? '' : `<div class="center"><button class="link" id="changeWard">تغيير الورد</button></div>`}</div>
  ${ui.flash ? `<div class="msg pop" role="status">${esc(ui.flash)}</div>` : ''}
  ${due.map(d => `<div class="rev">${IC.m}<div class="grow"><b>مراجعة ${d.kind}</b><span class="note">سورة ${esc(sname(d.s))} ${AR(d.f)}–${AR(d.t)}</span></div><button class="go blue" data-rv="${d.i}">راجع</button></div>`).join('')}
  <div class="path" aria-hidden="true">${stones}</div>${installCard()}`;
}
function sWardForm(first) {
  const w = P.ward || { s: 78, f: 1, t: 5 };
  return `${first ? `<div class="hero"><h1>أهلًا يا ${esc(cfg.n)}</h1><p>أرسل لك معلمك هذه الصفحة. اختر وردك لتبدأ.</p></div><div class="ward">` : `<div class="top"><h2 class="ttl">اختر وردك</h2><button class="x" id="home" aria-label="رجوع">${IC.close}</button></div><div class="card">`}
  <form id="wf"><label for="w-s">السورة</label><select id="w-s">${SURAH_ORDER.map(i => `<option value="${i}"${i === w.s ? ' selected' : ''}>${AR(i)}. ${esc(Q[i - 1].n)}</option>`).join('')}</select>
  <div class="grid2"><div><label for="w-f">من الآية</label><input id="w-f" type="number" inputmode="numeric" min="1" value="${w.f}"></div><div><label for="w-t">إلى الآية</label><input id="w-t" type="number" inputmode="numeric" min="1" value="${w.t}"></div></div>
  <p class="note" id="w-hint"></p><p class="note err" id="w-err"></p>
  ${!first && P.u ? '<p class="note">تغيير الورد يبدأ الحفظ من أول الورد الجديد.</p>' : ''}
  <button class="go blue" type="submit">احفظ الورد</button></form></div>`;
}
function tipFor(u) {
  const rng = u.f === u.t ? 'الآية' : 'الآيات من ' + AR(u.f) + ' إلى ' + AR(u.t);
  const streak = u.fl & 1 ? ` ${AR(u.n)} مرات متتالية بلا خطأ؛ إن أخطأت يبدأ العدّ من جديد.` : ` ${AR(u.n)} مرات.`;
  return {
    h: u.sc === 'b' ? 'استمع إلى الورد كاملًا قبل أن تبدأ الحفظ، وأنت تنظر إلى آياته.' : `استمع إلى القارئ وأنت تنظر إلى ${rng}.`,
    r: 'اسمع القارئ، فإذا سكت فردّد بصوتك.',
    a: `اقرأ ${rng} بصوتك مع صوت القارئ في الوقت نفسه.`,
    l: `اقرأ ${rng} بصوت مسموع وأنت تنظر إليها.`,
    p: 'اضغط «ابدأ» واقرأ مع الكلمة المضاءة.',
    f: `اقرأ ${rng} كاملة من حفظك مع ما بقي ظاهرًا. (المرحلة ${AR(ui.fs || 1)} من ٤)`,
    c: `تظهر أول كلمة من كل آية. أكمل ${rng} من حفظك` + streak,
    m: `سمّع ${rng} من حفظك` + streak,
    t: `سمّع ${rng} لوليّ أمرك أو زميلك، وهو يضغط «صحيح» أو «أخطأ».` + (u.fl & 1 ? ' يلزم ' + AR(u.n) + ' مرات متتالية.' : ''),
    o: 'رتّب كلمات الآية بالضغط عليها بالترتيب الصحيح.',
    q: 'اختر الكلمة الناقصة.',
    y: 'اضغط على بدايات الآيات بترتيبها في السورة.'
  }[u.k];
}
function prepQuiz(u) {
  const s = P.ward.s;
  if (u.k === 'o' && !ui.o) { const a = u.f + ((ui.oa || 0) % (u.t - u.f + 1)); const w = wordsOf(s, a); ui.o = { a, w, pool: shuffle(w.map((x, i) => i)), got: 0, err: 0, used: [] }; }
  if (u.k === 'q' && !ui.q) {
    const a = u.f + Math.floor(Math.random() * (u.t - u.f + 1)), w = wordsOf(s, a);
    let c = w.map((x, i) => i).filter(i => bare(w[i]).length >= 3); if (!c.length) c = w.map((x, i) => i);
    const wi = c[Math.floor(Math.random() * c.length)];
    const all = [...new Set(Q[s - 1].v.flatMap(v => v.split(/\s+/)).filter(x => bare(x) !== bare(w[wi]) && bare(x).length >= 2))];
    ui.q = { a, wi, w, opts: shuffle([w[wi], ...shuffle(all).slice(0, 2)]), ans: w[wi], picked: 0, miss: 0 };
  }
  if (u.k === 'y' && !ui.y) { const L = []; for (let a = u.f; a <= u.t; a++) L.push(a); ui.y = { pool: shuffle(L), got: 0, err: 0 }; }
}
function quizBody(u) {
  const s = P.ward.s;
  if (u.k === 'o') { const o = ui.o; return { paper: `<div>${o.w.slice(0, o.got).map(esc).join(' ')}${o.got < o.w.length ? ' <span class="blank" style="width:2em"></span>' : ` <span class="num">${AR(o.a)}</span>`}</div>`,
    act: `<div class="pool">${o.pool.map(i => `<button class="wchip${ui.wrong === i ? ' no' : ''}" data-w="${i}"${o.used.includes(i) ? ' disabled' : ''}>${esc(o.w[i])}</button>`).join('')}</div>` }; }
  if (u.k === 'q') { const q = ui.q; return { paper: q.w.map((x, i) => i === q.wi ? (q.picked ? `<span class="okw">${esc(q.ans)}</span>` : '<span class="blank" style="width:2.5em"></span>') : esc(x)).join(' ') + ` <span class="num">${AR(q.a)}</span>`,
    act: q.picked ? `<button class="go blue" id="qNext">التالي</button>` : `<div class="opts">${q.opts.map((x, i) => `<button class="wchip big" data-op="${i}">${esc(x)}</button>`).join('')}</div>` }; }
  if (u.k === 'y') { const y = ui.y, order = []; for (let a = u.f; a < u.f + y.got; a++) order.push(a);
    return { paper: `<div class="hid vorder">${order.length ? order.map(a => `<div style="font:var(--qs)/1.8 'Amiri Quran',serif;color:var(--ink)">${esc(wordsOf(s, a).slice(0, 4).join(' '))}… <span class="num">${AR(a)}</span></div>`).join('') : 'أيّ آية تأتي أولًا؟'}</div>`,
      act: `<div class="pool">${y.pool.filter(a => a >= u.f + y.got).map(a => `<button class="wchip vchip${ui.wrong === a ? ' no' : ''}" data-v="${a}">${esc(wordsOf(s, a).slice(0, 4).join(' '))}…</button>`).join('')}</div>` }; }
}
function sSession() {
  const w = P.ward, L = U(); if (P.u >= L.length) P.u = L.length - 1; const u = L[P.u];
  const pct = Math.round(100 * P.u / L.length), K = KIND[u.k];
  const msg = ui.msg ? `<div class="msg ${ui.bad ? 'bad' : ''} pop" role="status">${esc(ui.msg)}</div>` : '';
  let paper, act; const small = [];
  if (K.quiz) { prepQuiz(u); const qb = quizBody(u); paper = qb.paper; act = qb.act; }
  else if (ui.turn) paper = `<div class="hid yourturn">دورك الآن، ردّد</div>`;
  else if (u.k === 'p') paper = pointerText(w.s, u.f, u.t);
  else if (u.k === 'f') paper = ui.show ? rangeText(w.s, u.f, u.t) : fadeText(w.s, u.f, u.t, ui.fs || 1);
  else if (u.k === 'c') paper = ui.show ? rangeText(w.s, u.f, u.t) : ui.help ? hiddenBox(w.s, u.f, u.t) : cueText(w.s, u.f, u.t);
  else if (u.k === 'm' || u.k === 't') paper = hiddenBox(w.s, u.f, u.t);
  else paper = rangeText(w.s, u.f, u.t);
  if (!act) {
    if (K.audio) act = ui.playing || ui.turn ? `<button class="go red" id="stopB">إيقاف</button>` : `<button class="go" id="playB">${P.c ? 'تابع' : 'شغّل التلاوة'}</button>`;
    else if (u.k === 'l') act = `<button class="go" id="cntB">قرأتها ✓</button>`;
    else if (u.k === 'p') act = ui.ptr ? `<button class="go red" id="stopB">إيقاف</button>` : `<button class="go" id="ptrB">${P.c ? 'ابدأ القراءة التالية' : 'ابدأ'}</button>`;
    else act = ui.show && ui.bad ? `<button class="go blue" id="hideB">أخفِها وحاول من جديد</button>` : `<div class="two"><button class="go green" id="okB">${u.k === 't' ? 'سمّع صحيحًا ✓' : 'صحيحة ✓'}</button><button class="go red" id="badB">${u.k === 't' ? 'أخطأ' : 'أخطأت'}</button></div>`;
  }
  if (!K.audio && !K.quiz && u.k !== 'p') small.push(`<button id="hearB">${ui.playing ? 'إيقاف الصوت' : 'اسمع القارئ'}</button>`);
  if (K.rec && u.k !== 'f' && !ui.show && (u.fl & 2)) small.push(`<button id="helpB">ساعدني بكلمة</button>`);
  if (u.k === 'f' && !ui.show && (u.fl & 2)) small.push(`<button id="showB">اعرض النص</button>`);
  const cnt = u.k === 'f' ? `<div class="cnt">المرحلة ${AR(ui.fs || 1)} من ٤ · ${AR(P.c)} من ${AR(u.n)}</div>` : `${beads(P.c, u.n)}<div class="cnt">${AR(P.c)} من ${AR(u.n)}</div>`;
  return `<div class="top"><button class="x" id="home" aria-label="رجوع للرئيسية">${IC.close}</button><div class="bar"><i style="width:${pct}%"></i></div><span class="stepno">${AR(P.u + 1)}/${AR(L.length)}</span></div>
  <div class="stepbadge">${IC[u.f !== u.t && K.rec ? 'k' : u.k]}<div><small>${unitWhere(u)}</small><h2>${unitTitle(u)}</h2></div></div>
  <div class="tip">${tipFor(u)}</div>${msg}
  <div class="paper ${ui.playing ? 'play' : ''} ${ui.turn ? 'turn' : ''}"><div>${paper}</div></div>
  ${cnt}
  <div class="act">${act}${small.length ? `<div class="small">${small.join('')}</div>` : ''}</div>`;
}
function sReview() {
  const d = P.done[ui.rv], msg = ui.msg ? `<div class="msg ${ui.bad ? 'bad' : ''} pop">${esc(ui.msg)}</div>` : '';
  return `<div class="top"><button class="x" id="home" aria-label="رجوع">${IC.close}</button><div class="grow"></div></div>
  <div class="stepbadge">${IC.m}<div><small>مراجعة</small><h2>سورة ${esc(sname(d.s))}</h2></div></div>
  <div class="tip">سمّع من الآية ${AR(d.f)} إلى الآية ${AR(d.t)} من حفظك.</div>${msg}
  <div class="paper"><div>${hiddenBox(d.s, d.f, d.t)}</div></div>
  <div class="act">${ui.show && ui.bad ? `<button class="go blue" id="rdone">انتهيت، رجوع</button>` : `<div class="two"><button class="go green" id="rok">أتقنتها ✓</button><button class="go red" id="rbad">تعثّرت</button></div>`}
  <div class="small"><button id="rhear">${ui.playing ? 'إيقاف الصوت' : 'اسمع القارئ'}</button>${ui.show ? '' : `<button id="helpB">ساعدني بكلمة</button>`}</div></div>`;
}
const sParty = () => { const w = P.ward; return `<div class="party pop"><div class="medal">${IC.star}</div><h2>ما شاء الله يا ${esc(cfg.n)}!</h2><p>أتقنت سورة ${esc(sname(w.s))} من الآية ${AR(w.f)} إلى ${AR(w.t)}.</p><p class="note">سمّعه لمعلمك في الحلقة. سيظهر لك في المراجعة.</p></div><button class="go" id="home">إلى الرئيسية</button>`; };

function draw() {
  if (!cfg) return;
  document.documentElement.style.setProperty('--qs', (steps.some(x => x[0] === 'r' || x[0] === 'p') ? 36 : 32) + 'px');
  if (!P.ward || screen === 'ward') app.innerHTML = sWardForm(!P.ward);
  else app.innerHTML = screen === 'session' ? sSession() : screen === 'review' ? sReview() : screen === 'party' ? sParty() : sHome();
  if ($('#w-s')) wardHint();
}
function wardHint() { const s = +$('#w-s').value, n = Q[s - 1].v.length; $('#w-hint').textContent = `في السورة ${AR(n)} آية.`; }

/* ---------- progress ---------- */
function setCur() { const L = U(), u = L[P.u]; P.cur = u ? { a: u.a, title: unitTitle(u), u: P.u, total: L.length } : null; }
function resetQuiz() { ui.o = null; ui.q = null; ui.y = null; ui.wrong = null; }
function count(u) { P.c++; if (ses) ses.reps++; resetQuiz(); ui.fs = 1; if (P.c >= u.n) return advance(); ui.msg = P.c === u.n - 1 ? 'بقيت مرة واحدة!' : 'أحسنت! مرة أخرى.'; ui.bad = false; setCur(); persist(); draw(); }
function advance() {
  const L = U(), u = L[P.u]; player.stop(); ui = {};
  if (u.last) P.stars = (P.stars || 0) + 1;
  P.u++; P.c = 0; logDay().steps++; if (ses) ses.steps++;
  if (P.u >= L.length) {
    P.fin = 1; P.stars += 3; P.done = P.done || []; P.done.push({ s: P.ward.s, f: P.ward.f, t: P.ward.t, at: today(), last: today() });
    if (ses) ses.fin = 1; setCur(); persist(true); screen = 'party'; return draw();
  }
  const n = L[P.u]; ui.msg = (u.last ? `نجمة جديدة! ★ حفظت الآية ${AR(u.a)}. ` : ['أحسنت! ', 'رائع! ', 'ممتاز! ', 'بارك الله فيك! '][P.u % 4]) + 'التالي: ' + unitTitle(n);
  setCur(); persist(); draw();
}
function miss(u) {
  player.stop(); ui.playing = false; ui.turn = false; markErr(u); ui.help = 0;
  if (u.k === 'f') { ui.fs = Math.max(1, (ui.fs || 1) - 1); ui.msg = 'لا بأس، نُظهر كلمات أكثر حتى تثبت.'; ui.bad = true; if (u.fl & 8) ui.show = true; persist(); draw(); if (u.fl & 8) hear(P.ward.s, u.f, u.t); return; }
  if (u.fl & 1) P.c = 0;
  if (u.fl & 8) { ui.show = true; ui.bad = true; ui.msg = 'لا بأس، الخطأ يعلّمنا. انظر إلى موضع الخطأ واسمعه من القارئ، ثم أخفِها' + (u.fl & 1 ? ' وابدأ العدّ من جديد.' : ' وحاول.'); persist(); draw(); hear(P.ward.s, u.f, u.t); }
  else { ui.bad = true; ui.msg = u.fl & 1 ? 'أخطأت، فيبدأ العدّ من جديد. حاول مرة أخرى.' : 'أخطأت، حاول مرة أخرى.'; persist(); draw(); }
}
async function audioStep(u) {
  const t = player.next(), s = P.ward.s; ui.playing = true; ui.msg = ''; draw();
  try {
    while (P.c < u.n) {
      for (let a = u.f; a <= u.t; a++) {
        ui.turn = false; ui.playing = true; draw();
        if (a < u.t) player.preload(rec(), s, a + 1);
        const dur = await player.play(rec(), s, a, t);
        if (u.k === 'r') { ui.playing = false; ui.turn = true; draw(); await player.wait(Math.max(2500, dur * 1000 * (u.fl & 4 ? 1.5 : 1.1)), t); }
      }
      if (u.k !== 'r') await player.wait(700, t);
      P.c++; if (ses) ses.reps++; touch(); persist();
    }
    ui.playing = false; ui.turn = false; advance();
  } catch (e) { if (e !== 'stop') { ui.playing = false; ui.turn = false; ui.msg = 'تعذّر تشغيل الصوت. تأكد من الاتصال بالإنترنت ثم اضغط مرة أخرى.'; ui.bad = true; draw(); } }
}
function startPtr(u) {
  const s = P.ward.s; let n = 0; for (let a = u.f; a <= u.t; a++) n += wordsOf(s, a).length;
  ui.ptr = true; ui.pi = 0; draw();
  ui.pt = setInterval(() => { ui.pi++; if (ui.pi >= n) { clearInterval(ui.pt); ui.ptr = false; ui.pi = -1; touch(); count(u); return; } document.querySelectorAll('.paper .wd').forEach((e, i) => e.classList.toggle('on', i === ui.pi)); }, u.fl & 16 ? 1400 : 850);
}
async function hear(s, f, t) {
  if (ui.playing) { player.stop(); ui.playing = false; return draw(); }
  const k = player.next(); ui.playing = true; draw();
  try { for (let a = f; a <= t; a++) { if (a < t) player.preload(rec(), s, a + 1); await player.play(rec(), s, a, k); } } catch (e) { }
  if (k === player.tok) { ui.playing = false; draw(); }
}
function stopAll() { player.stop(); clearInterval(ui.pt); }

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !cfg || !P) return;
  const id = b.id, w = P.ward; touch();
  if (id === 'home') { stopAll(); ui = {}; screen = 'home'; persist(); return draw(); }
  if (id === 'start') { ui = {}; screen = 'session'; return draw(); }
  if (id === 'newWard' || id === 'changeWard') { ui = {}; screen = 'ward'; return draw(); }
  if (b.dataset.rv != null) { ui = { rv: +b.dataset.rv }; screen = 'review'; return draw(); }
  if (screen === 'session') {
    const u = U()[P.u];
    if (id === 'playB') audioStep(u);
    else if (id === 'stopB') { stopAll(); ui.playing = false; ui.turn = false; ui.ptr = false; draw(); }
    else if (id === 'cntB') count(u);
    else if (id === 'ptrB') startPtr(u);
    else if (id === 'okB') {
      if (ui.help) { ui.msg = 'استعنت بكلمة، فلا تُحسب هذه المرة. أعدها من حفظك.'; ui.bad = true; ui.help = 0; return draw(); }
      if (u.k === 'f') { if ((ui.fs || 1) < 4) { ui.fs = (ui.fs || 1) + 1; ui.msg = 'ممتاز، نُخفي أكثر.'; ui.bad = false; return draw(); } return count(u); }
      count(u);
    }
    else if (id === 'badB') miss(u);
    else if (id === 'hideB') { stopAll(); ui.playing = false; ui.show = false; ui.bad = false; ui.msg = ''; draw(); }
    else if (id === 'helpB') { ui.help = (ui.help || 0) + 1; if (ses) ses.helps++; draw(); }
    else if (id === 'showB') { ui.show = true; ui.bad = true; ui.msg = 'اقرأها نظرًا ثم أخفِها وحاول من المرحلة نفسها.'; draw(); }
    else if (id === 'hearB') hear(w.s, u.f, u.t);
    else if (b.dataset.w != null) {
      const o = ui.o, i = +b.dataset.w;
      if (o.w[i] === o.w[o.got] || bare(o.w[i]) === bare(o.w[o.got])) {
        o.used.push(i); o.got++; ui.wrong = null;
        if (o.got >= o.w.length) {
          ui.oa = (ui.oa || 0) + 1; ui.o = null;
          if (o.err && (u.fl & 1)) { P.c = 0; ui.msg = 'رتّبتها، لكن مع خطأ، فيبدأ العدّ من جديد.'; ui.bad = true; persist(); return draw(); }
          return count(u);
        }
      } else { o.err++; ui.wrong = i; markErr({ a: o.a }); }
      draw();
    }
    else if (b.dataset.op != null) { const q = ui.q; const pick = q.opts[+b.dataset.op]; q.picked = 1; if (pick === q.ans) { ui.msg = 'صحيح!'; ui.bad = false; } else { ui.msg = 'الكلمة الصحيحة باللون الأخضر.'; ui.bad = true; markErr({ a: q.a }); if (u.fl & 1) P.c = 0; q.miss = 1; } draw(); }
    else if (id === 'qNext') { const ok = !ui.q.miss; ui.q = null; ui.msg = ''; if (ok) return count(u); draw(); }
    else if (b.dataset.v != null) {
      const y = ui.y, a = +b.dataset.v;
      if (a === u.f + y.got) { y.got++; ui.wrong = null; if (y.got > u.t - u.f) { const bad = y.err && (u.fl & 1); ui.y = null; if (bad) { P.c = 0; ui.msg = 'رتّبتها مع خطأ، فيبدأ العدّ من جديد.'; ui.bad = true; persist(); return draw(); } return count(u); } }
      else { y.err++; ui.wrong = a; markErr({ a }); }
      draw();
    }
  }
  if (screen === 'review') {
    const d = P.done[ui.rv];
    if (id === 'helpB') { ui.help = (ui.help || 0) + 1; draw(); }
    else if (id === 'rhear') hear(d.s, d.f, d.t);
    else if (id === 'rok') { if (ui.help) { ui.msg = 'استعنت بكلمة، فلا تُحسب. أعد التسميع من حفظك.'; ui.bad = true; ui.help = 0; return draw(); } d.last = today(); P.stars = (P.stars || 0) + 1; logDay().rev++; if (ses) ses.rev.push({ s: d.s, f: d.f, t: d.t, ok: 1 }); stopAll(); ui = {}; screen = 'home'; persist(true); draw(); }
    else if (id === 'rbad') { d.last = today(); markErr(null); logDay().rev++; if (ses) ses.rev.push({ s: d.s, f: d.f, t: d.t, ok: 0 }); ui.show = true; ui.bad = true; ui.help = 0; ui.msg = 'لا بأس. اقرأه الآن نظرًا، واطلب من معلمك أن يسمعه منك.'; persist(true); draw(); hear(d.s, d.f, d.t); }
    else if (id === 'rdone') { stopAll(); ui = {}; screen = 'home'; draw(); }
  }
});
document.addEventListener('mueen-install', () => { if (cfg && P && screen === 'home') draw(); });
document.addEventListener('change', e => { if (e.target.id === 'w-s') { $('#w-f').value = 1; $('#w-t').value = Math.min(5, Q[e.target.value - 1].v.length); wardHint(); } });
document.addEventListener('submit', e => {
  e.preventDefault(); if (e.target.id !== 'wf') return;
  const s = +$('#w-s').value, n = Q[s - 1].v.length, f = +$('#w-f').value, t = +$('#w-t').value;
  if (!(f >= 1 && t >= f && t <= n)) return $('#w-err').textContent = `اختر آيات بين ١ و${AR(n)}، و«إلى» لا تقل عن «من».`;
  touch(); P.ward = { s, f, t }; P.u = 0; P.c = 0; P.fin = 0; setCur(); ui = {}; screen = 'home'; persist(true); draw();
});

/* ---------- boot ---------- */
function msgPage(h, p) { app.innerHTML = `<div class="hero"><h1>معين الحفظ</h1></div><div class="ward"><h2>${h}</h2><p>${p}</p></div>`; }
(async () => {
  if (!sid) return msgPage('اطلب رابطك من معلمك', 'لكل طالب رابط خاص يفتح صفحته بالطريقة التي اختارها له معلمه. افتح الرابط الذي أرسله لك كما هو.');
  try { await Promise.all([loadQuran(), D.init()]); } catch (e) { return msgPage('تعذّر التحميل', 'تأكد من الاتصال بالإنترنت ثم أعد فتح الصفحة.'); }
  let first = true;
  D.watchStudent(sid, async c => {
    if (!c) return msgPage('الرابط غير صحيح', 'لم نجد صفحة بهذا الرابط. اطلب من معلمك أن يرسله مرة أخرى.');
    const prevV = cfg?.updated;
    cfg = c; steps = stepsFromDoc(c.s);
    if (first) {
      first = false;
      P = (await D.loadState(sid).catch(() => null)) || { ward: null, u: 0, c: 0, fin: 0, done: [], stars: 0, errs: 0, log: {} };
    }
    if (P.ward && P.cfgv && P.cfgv !== c.updated) {
      // the teacher changed the steps: continue from the same ayah in the new plan
      const a = P.cur?.a ?? P.ward.f, L = U(); let i = L.findIndex(u => u.a >= a && u.sc !== 'b'); if (i < 0) i = 0;
      if (!P.fin) { P.u = i; P.c = 0; }
      if (prevV) { stopAll(); ui = { flash: 'عدّل معلمك خطواتك، فتابعنا من الآية ' + AR(a) + '.' }; screen = 'home'; }
    }
    P.cfgv = c.updated;
    if (P.ward) { const L = U(); if (P.u >= L.length && !P.fin) { P.u = 0; P.c = 0; } setCur(); }
    draw();
  }, () => msgPage('تعذّر الاتصال', 'تأكد من الاتصال بالإنترنت ثم أعد فتح الصفحة.'));
})();
