import { $, esc, AR, today, addDays, shuffle, bare, loadQuran, Q, sname, wordsOf, KIND, METHODS, stepsFromDoc, plan, unitTitle, unitWhere, player, IC, SURAH_ORDER, uid, installCard, times, wardKey, stepsPlain, estSec, aboutMin, dsOf, dsKey, doseEnd, stepsN } from './core.js';
import * as D from './data.js';

const sid = (() => {
  // The installed app opens without ?id=, so remember the student's id on this device.
  const q = new URLSearchParams(location.search).get('id');
  try { if (q) localStorage.setItem('mueen:sid', q); else return localStorage.getItem('mueen:sid'); } catch (e) { }
  return q;
})();
let cfg = null, steps = [], P = null, screen = 'home', ui = {}, ses = null, lastAct = 0, saveT = 0, after = null;
const app = $('#app');
const rec = () => cfg?.rec || 'husary_m';
const SEG = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('ar', { granularity: 'grapheme' }) : null;
const firstG = w => SEG ? ([...SEG.segment(w)][0]?.segment || w) : w.slice(0, 2);
const blank = w => `<span class="blank" style="width:${Math.max(1.2, w.length * .34)}em"></span>`;
const approved = w => !!(w && cfg?.ap?.[wardKey(w)]);
const nWords = (s, f, t) => { let n = 0; for (let a = f; a <= t; a++) n += wordsOf(s, a).length; return n; };

/* ---------- saving + activity ---------- */
function touch() {
  const now = Date.now(), d = today();
  const dt = lastAct ? Math.min(now - lastAct, 120000) / 1000 : 0;
  if (ses && lastAct && now - lastAct > 120000) ses.gaps = (ses.gaps || 0) + 1;
  lastAct = now;
  if (!ses) {
    // one sitting = visits on the same day less than an hour apart; it continues the same session record
    const c = P.cs;
    if (c && c.day === d && now - (c.last || 0) < 3600000) { ses = c; ses.rescue = ses.rescue || { hear: 0, cue: 0, brk: 0, stop: 0 }; if (now - (c.last || 0) > 120000) ses.gaps = (ses.gaps || 0) + 1; }
    else ses = { id: d + '-' + uid(6), day: d, start: now, sec: 0, steps: 0, reps: 0, errs: 0, helps: 0, rev: [], fin: 0, errAyat: {}, end: 'left', resets: {}, rescue: { hear: 0, cue: 0, brk: 0, stop: 0 }, brk: 0, gaps: 0 };
    P.cs = ses;
  }
  ses.last = now; ses.sec = Math.round(ses.sec + dt); ses.ward = P.ward || null;
  P.log = P.log || {}; const L = P.log[d] = P.log[d] || { sec: 0, steps: 0, errs: 0, rev: 0 };
  L.sec = Math.round(L.sec + dt);
  P.last = now;
  const keys = Object.keys(P.log).sort(); while (keys.length > 60) delete P.log[keys.shift()];
}
const logDay = () => { P.log = P.log || {}; return P.log[today()] = P.log[today()] || { sec: 0, steps: 0, errs: 0, rev: 0 }; };
function persist(now) {
  clearTimeout(saveT);
  // remember exactly where the student is, for resuming and for the teacher's "where do students stop"
  if (P.ward && !P.fin) { const u = U()[P.u]; if (u) { const lu = { i: P.u, k: u.k, sc: u.sc, a: u.a, c: P.c }; if (ses) ses.lastU = lu; if (P.log?.[today()]) P.log[today()].lu = lu; } }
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
// the full text with every word tappable, used after "اكشف" so the student can mark where he slipped
function tapText(s, f, t) {
  let h = ''; for (let a = f; a <= t; a++) h += wordsOf(s, a).map((w, i) => { const k = s + ':' + a + ':' + i; return `<button class="tw${ui.ew?.includes(k) ? ' on' : ''}" data-ew="${k}">${esc(w)}</button>`; }).join(' ') + ` <span class="num">${AR(a)}</span> `;
  return h;
}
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
function hiddenBox(s, f, t, listener) {
  if (ui.help) { let left = ui.help, h = ''; for (let a = f; a <= t && left > 0; a++) { const w = wordsOf(s, a), k = Math.min(left, w.length); h += `<span class="peek">${esc(w.slice(0, k).join(' '))}</span>` + (k === w.length ? ` <span class="num">${AR(a)}</span> ` : ' …'); left -= k; } return h; }
  let chips = ''; for (let a = f; a <= t; a++) chips += `<span>${AR(a)}</span>`;
  if (listener) return `<div class="hid">${IC.k.replace('<svg', '<svg width="56" height="56"')}<p>أعطِ الجوال لوليّ أمرك أو زميلك.<br>هو يرى النص، وأنت تسمّع من حفظك.</p><div class="chips">${chips}</div></div>`;
  return `<div class="hid">${IC.eye}<p>${f === t ? 'الآية مخفية' : 'الآيات مخفية'}. سمّعها بصوت مسموع</p><div class="chips">${chips}</div></div>`;
}
function beads(n, of) { if (of > 12) return ''; let h = ''; for (let i = 0; i < of; i++) h += `<i class="${i < n ? 'f' : ''}"></i>`; return `<div class="beads" aria-hidden="true">${h}</div>`; }

/* ---------- reviews: sabaq / sabqi / manzil ---------- */
function reviewsToday() {
  const t = today(), Dn = (P.done || []).map((d, i) => ({ ...d, i })), sq = cfg.rv?.sq ?? 7;
  const sabqi = Dn.filter(d => d.at > addDays(t, -sq) && d.at < t);
  const old = Dn.filter(d => d.at <= addDays(t, -sq));
  const oldDone = old.filter(d => d.last === t);
  const manzil = old.filter(d => d.last < t).sort((x, y) => x.last < y.last ? -1 : 1).slice(0, Math.max(0, (cfg.rv?.mz ?? 1) - oldDone.length));
  const due = [...sabqi.filter(d => d.last < t).map(d => ({ ...d, kind: 'السبقي' })), ...manzil.map(d => ({ ...d, kind: 'المنزل' }))];
  const done = [...sabqi.filter(d => d.last === t).map(d => ({ ...d, kind: 'السبقي' })), ...oldDone.map(d => ({ ...d, kind: 'المنزل' }))];
  return { due, done, sq };
}

/* ---------- plan helpers ---------- */
const U = () => plan(steps, P.ward);
const ayahOf = (L, i) => L[i]?.a;
function remaining(L) { return estSec(L.slice(P.u), P.ward.s); }
// a gentle floor so a tap cannot count before the ayat could have been read aloud (about a quarter second a word)
const minSec = u => Math.max(1.5, nWords(P.ward.s, u.f, u.t) * .25);
function tooFast(u) {
  if (ui.warned || !ui.t0) return false;
  if ((Date.now() - ui.t0) / 1000 >= minSec(u)) return false;
  ui.warned = 1; ui.msg = 'تمهّل قليلًا: ' + (KIND[u.k].rec ? 'سمّع' : 'اقرأ') + (u.f === u.t ? ' الآية كاملة' : ' الآيات كاملة') + ' بصوت مسموع، ثم اضغط.'; ui.bad = true; draw(); return true;
}
// "listen first" (a teacher option): before the first step of each new ayah the student hears it once from the reciter
function needGate(L, u) {
  if (!cfg.lf || KIND[u.k].audio || u.sc === 'b' || u.sc === 'w' || P.c) return false;
  if (L.findIndex(x => x.a === u.a && x.sc !== 'b') !== P.u) return false;
  return P.hd !== P.ward.s + ':' + u.a;
}

/* ---------- today's session (dose) ---------- */
// The ward is split into daily sessions with a clear finish line. An unfinished session is carried to the next day
// as it is (never added on top of a new one).
function ensureDose() {
  if (!P.ward || P.fin) return null;
  const L = U(), t = today(), dk = dsKey(dsOf(cfg)) + (cfg.lk ? 'L' : ''), wk = wardKey(P.ward);
  let d = P.dose;
  const valid = d && d.wk === wk && d.v === P.cfgv && d.dk === dk && d.to < L.length && d.from <= L.length;
  if (!valid || (d.done && d.day !== t)) d = { day: t, wk, v: P.cfgv, dk, from: P.u, to: doseEnd(L, P.u, P.ward.s, dsOf(cfg), cfg.lk), done: 0 };
  else if (d.day !== t) { d.day = t; d.from = P.u; } // yesterday's remainder becomes today's session
  if (!d.done && d.to < P.u) d.to = doseEnd(L, P.u, P.ward.s, dsOf(cfg), cfg.lk);
  P.dose = d; if (ses) ses.dose = { from: d.from, to: d.to };
  return d;
}
const inDose = () => P.dose && !P.dose.done && P.u <= P.dose.to;
function doseAyat(L, d) {
  const out = [];
  for (let i = d.from; i <= d.to; i++) { const u = L[i]; if (u.sc === 'w' || u.sc === 'b') continue; const nx = L[i + 1]; if (i === d.to || !nx || nx.a !== u.a || nx.sc === 'w') { if (!out.some(x => x.a === u.a)) out.push({ a: u.a, i }); else out.find(x => x.a === u.a).i = i; } }
  if (L[d.to]?.sc === 'w') out.push({ w: 1, i: d.to });
  return out;
}
function doseChips(L, d) {
  return `<div class="dchips" aria-label="محطات جلسة اليوم">${doseAyat(L, d).map((x, j) => `<span class="${x.i < P.u || d.done ? 'd' : (j === 0 || doseAyat(L, d)[j - 1].i < P.u) ? 'c' : ''}">${x.w ? 'الورد كاملًا' : 'الآية ' + AR(x.a)}</span>`).join('<b aria-hidden="true"></b>')}<span class="fin">${IC.flag}النهاية</span></div>`;
}

// a short honest banner before a long linking step (several ayat, many times)
function needLinkBanner(L, u) { return KIND[u.k].rec && u.f !== u.t && P.c === 0 && P.lkb !== P.ward.s + ':' + P.u && (u.n >= 10 || estSec([u], P.ward.s) >= 120); }
// active minutes in this sitting since the last break, for a gentle break offer at checkpoints only
const activeMin = () => ses ? ((ses.sec || 0) - (ses.brkSec || 0)) / 60 : 0;

/* ---------- screens ---------- */
function weekStrip() {
  const t = today(), names = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
  let h = '', streak = 0, broken = false;
  for (let i = 0; i < 60 && !broken; i++) { const L = P.log?.[addDays(t, -i)]; const on = L && (L.steps || L.rev || L.sec > 30); if (on) streak++; else if (i > 0) broken = true; }
  for (let i = 6; i >= 0; i--) { const d = addDays(t, -i), L = P.log?.[d], on = L && (L.steps || L.rev || L.sec > 30); const [y, m, dd] = d.split('-').map(Number); h += `<div class="${on ? 'on' : ''}${i === 0 ? ' now' : ''}"><i>${on ? IC.check : ''}</i><span>${i === 0 ? 'اليوم' : names[new Date(y, m - 1, dd).getDay()]}</span></div>`; }
  return `<div class="card week"><div class="week-h"><b>أيام حفظك هذا الأسبوع</b>${streak >= 2 ? `<span class="pill-s">${AR(streak)} أيام متتالية</span>` : ''}</div><div class="wk" aria-label="الأيام التي حفظت فيها هذا الأسبوع">${h}</div></div>`;
}
function wardTask(L) {
  const w = P.ward, u = L[P.u];
  if (P.fin) {
    const ok = approved(w), lastI = (P.done || []).findIndex(d => wardKey(d) === wardKey(w));
    const tw = cfg.tw && wardKey(cfg.tw) !== wardKey(w) ? cfg.tw : null;
    const blocked = cfg.ga && !ok;
    return `<div class="ward task ${ok ? 'ok' : 'wait'}"><small>${ok ? 'سمّعته لمعلمك واعتمده' : 'أتممت حفظه'}</small><h2>سورة ${esc(sname(w.s))}</h2><div class="range">من الآية ${AR(w.f)} إلى الآية ${AR(w.t)}</div>
    ${ok ? `<div class="stamp">${IC.check}اعتمد معلمك تسميعك، بارك الله فيك</div>` : `<div class="next-h"><b>الخطوة الأخيرة:</b> سمّعه لمعلمك في الحلقة من حفظك.${blocked ? ' سيفتح لك معلمك الورد الجديد بعد أن يعتمد تسميعك.' : ''}</div>`}
    ${tw && !blocked ? `<button class="go" data-pick="${wardKey(tw)}">ابدأ وردك القادم من معلمك: ${esc(sname(tw.s))} ${AR(tw.f)}–${AR(tw.t)}</button>` : ''}
    ${!ok && lastI >= 0 ? `<button class="go ${tw && !blocked ? 'blue' : ''}" data-rv="${lastI}">راجعه حتى تسمّعه</button>` : ''}
    ${!blocked ? `<div class="center"><button class="${!tw && ok ? 'go green' : 'link'}" id="newWard">اختر وردًا جديدًا</button></div>` : ''}</div>`;
  }
  const a = u.a, unitsA = L.filter(x => x.a === a && x.sc !== 'b' && x.sc !== 'w'), k = unitsA.indexOf(u) + 1;
  const d = ensureDose(), leftAll = remaining(L);
  const mid = P.u > d.from || P.c || (P.u > 0 && !L[P.u - 1].last && L[P.u - 1].a === u.a && u.sc !== 'w');
  const resume = mid ? `<p class="resume">نكمل من حيث وقفت: ${esc(unitTitle(u))}${u.sc !== 'w' && u.sc !== 'b' ? `، الآية ${AR(a)}` : ''}${k > 0 && unitsA.length > 1 ? `، الخطوة ${AR(k)} من ${AR(unitsA.length)}` : ''}${P.c ? ` (${AR(P.c)} من ${AR(u.n)})` : ''}.</p>` : '';
  const wardLine = `<p class="note wline">الورد كله: سورة ${esc(sname(w.s))} ${AR(w.f)}–${AR(w.t)}، بقي ${aboutMin(leftAll)}</p>`;
  if (d.done) {
    const nx = L[P.u];
    return `<div class="ward task today done"><small>جلسة اليوم</small><h2>${IC.check}أنهيت جلسة اليوم</h2>
    <p class="lead-s">بارك الله فيك. ${nx ? `غدًا بإذن الله نبدأ ${nx.sc === 'w' ? 'بتسميع الورد كاملًا' : 'من الآية ' + AR(nx.a)}.` : ''}</p>${wardLine}
    <button class="btn-soft wide" id="start">أريد أن أكمل الآن (اختياري)</button>
    <div class="center"><button class="link" id="changeWard">تغيير الورد</button></div></div>`;
  }
  const secT = estSec(L.slice(P.u, d.to + 1), w.s), ay = doseAyat(L, d).filter(x => !x.w);
  return `<div class="ward task today"><small>جلسة اليوم</small><h2>${ay.length ? (ay.length === 1 ? 'الآية ' + AR(ay[0].a) : `الآيات ${AR(ay[0].a)}–${AR(ay[ay.length - 1].a)}`) : 'تسميع الورد كاملًا'} <span class="sname">من سورة ${esc(sname(w.s))}</span></h2>
  <div class="meta"><span>${IC.clock}${aboutMin(secT)}</span><span>${stepsN(d.to - P.u + 1)}</span></div>
  ${doseChips(L, d)}
  ${resume}
  <button class="go" id="start">${mid ? 'أكمل جلسة اليوم' : 'ابدأ جلسة اليوم'}</button>
  ${secT > 300 ? `<div class="center"><button class="link" id="lightB">يومي صعب؟ جلسة قصيرة (نحو ٣ دقائق)</button></div>` : ''}${wardLine}
  <div class="center"><button class="link" id="changeWard">تغيير الورد</button></div></div>`;
}
function sHome() {
  const w = P.ward, L = U(), u = L[P.u], R = reviewsToday();
  let stones = ''; for (let a = w.f; a <= w.t; a++) { const li = L.findIndex(x => x.last && x.a === a); const d = P.fin || (li >= 0 && li < P.u); const now = !P.fin && u && u.a === a && u.sc !== 'w' && u.sc !== 'b'; stones += `<div class="${d ? 'd' : now ? 'c' : ''}">${d ? IC.starS : AR(a)}</div>`; }
  stones += `<div class="end ${P.fin ? 'd' : ''}">${IC.starS}<span>الورد كاملًا</span></div>`;
  const tasks = 1 + R.due.length + R.done.length, doneT = (P.fin ? 1 : 0) + R.done.length;
  const note = cfg.nt?.t ? `<div class="tnote"><b>رسالة من معلمك</b><p>${esc(cfg.nt.t)}</p></div>` : '';
  return `<div class="hero"><h1>أهلًا يا ${esc(cfg.n)}</h1><div class="pills"><span class="pill gold">${IC.starS}${AR(P.stars || 0)} نجمة</span><span class="pill">مهام اليوم: ${AR(doneT)} من ${AR(tasks)}</span></div></div>
  ${wardTask(L)}
  ${ui.flash ? `<div class="msg pop" role="status">${esc(ui.flash)}</div>` : ''}${note}
  ${R.due.length || R.done.length ? `<h3 class="sec-h">مراجعة اليوم</h3><p class="note sec-p">«السبقي» ما حفظته في آخر ${AR(R.sq)} أيام، و«المنزل» من محفوظك القديم. سمّعه من حفظك حتى لا يتفلّت.</p>
  ${R.due.map(d => `<div class="rev">${IC.m}<div class="grow"><b>${d.kind}</b><span class="note">سورة ${esc(sname(d.s))} ${AR(d.f)}–${AR(d.t)}</span></div><button class="go blue" data-rv="${d.i}">راجع</button></div>`).join('')}
  ${R.done.map(d => `<div class="rev done">${IC.m}<div class="grow"><b>${d.kind}</b><span class="note">سورة ${esc(sname(d.s))} ${AR(d.f)}–${AR(d.t)}</span></div><span class="okmark">${IC.check}راجعته</span></div>`).join('')}` : ''}
  ${!P.fin || R.due.length ? '' : `<div class="alldone">${IC.check}<b>أنهيت مهام اليوم، بارك الله فيك.</b></div>`}
  ${weekStrip()}
  <div class="path" aria-hidden="true">${stones}</div>
  <div class="center"><button class="link" id="howB">كيف أحفظ في هذا التطبيق؟</button></div>${installCard()}`;
}
function suggestions() {
  const out = [], cur = wardKey(P.ward), doneK = new Set((P.done || []).map(wardKey));
  if (cfg.tw && Q[cfg.tw.s - 1] && wardKey(cfg.tw) !== cur && !doneK.has(wardKey(cfg.tw))) out.push({ w: cfg.tw, t: 'وردك من معلمك' });
  const last = P.fin && P.ward ? P.ward : (P.done || []).slice(-1)[0];
  if (last) {
    const len = last.t - last.f + 1, n = Q[last.s - 1].v.length; let nx;
    if (last.t < n) nx = { s: last.s, f: last.t + 1, t: Math.min(n, last.t + len) };
    else if (last.s < 114) nx = { s: last.s + 1, f: 1, t: Math.min(Q[last.s].v.length, len) };
    if (nx && wardKey(nx) !== cur && !out.some(o => wardKey(o.w) === wardKey(nx))) out.push({ w: nx, t: 'أكمل بعد وردك السابق' });
  }
  return out;
}
function sWardForm(first) {
  const sg = suggestions(), w = ui.wf || sg[0]?.w || P.ward || { s: 78, f: 1, t: 5 };
  return `${first ? `<div class="hero"><h1>أهلًا يا ${esc(cfg.n)}</h1><p>ما الورد الذي ستحفظه؟ اختر الآيات التي طلبها منك معلمك.</p></div><div class="ward">` : `<div class="top"><h2 class="ttl">اختر وردك</h2><button class="x" id="home" aria-label="رجوع">${IC.close}</button></div><div class="card">`}
  ${sg.length ? `<div class="sugs">${sg.map(o => `<button class="sug" data-pick="${wardKey(o.w)}"><small>${o.t}</small><b>سورة ${esc(sname(o.w.s))}</b><span>الآيات ${AR(o.w.f)}–${AR(o.w.t)}</span></button>`).join('')}</div><p class="or"><span>أو اختر بنفسك</span></p>` : ''}
  <form id="wf"><label for="w-s">السورة</label><select id="w-s">${SURAH_ORDER.map(i => `<option value="${i}"${i === w.s ? ' selected' : ''}>${AR(i)}. ${esc(Q[i - 1].n)} (${AR(Q[i - 1].v.length)} آية)</option>`).join('')}</select>
  <div class="grid2"><div><label for="w-f">من الآية</label><input id="w-f" type="number" inputmode="numeric" min="1" value="${w.f}"></div><div><label for="w-t">إلى الآية</label><input id="w-t" type="number" inputmode="numeric" min="1" value="${w.t}"></div></div>
  <div class="sz" role="group" aria-label="عدد الآيات"><span class="note">عدد الآيات:</span>${[1, 3, 5, 10].map(n => `<button type="button" data-sz="${n}">${AR(n)}</button>`).join('')}</div>
  <div id="w-pv" class="wpv" aria-live="polite"></div><p class="note err" id="w-err" role="alert"></p>
  ${!first && (P.u || P.c) && !P.fin ? '<p class="note warnline">تغيير الورد يبدأ الحفظ من أول الورد الجديد.</p>' : ''}
  <button class="go blue" type="submit">هذا وردي</button></form></div>`;
}
function wardPreview() {
  const s = +$('#w-s').value, n = Q[s - 1].v.length, f = +$('#w-f').value, t = +$('#w-t').value, box = $('#w-pv');
  if (!(f >= 1 && t >= f && t <= n)) { box.innerHTML = ''; $('#w-err').textContent = `اختر آيات بين ١ و${AR(n)}، و«إلى» لا تقل عن «من».`; return; }
  $('#w-err').textContent = '';
  const L = plan(steps, { s, f, t }), fw = wordsOf(s, f), tw = wordsOf(s, t);
  box.innerHTML = `<div class="wq"><span class="note">يبدأ بـ</span><p>${esc(fw.slice(0, 5).join(' '))}${fw.length > 5 ? ' …' : ''}</p>${t > f ? `<span class="note">وينتهي بـ</span><p>${tw.length > 5 ? '… ' : ''}${esc(tw.slice(-5).join(' '))}</p>` : ''}</div>
  <div class="meta"><span>${AR(t - f + 1)} ${t - f + 1 <= 10 && t > f ? 'آيات' : 'آية'}، ${AR(L.length)} خطوة</span><span>${IC.clock}${aboutMin(estSec(L, s))} تقريبًا</span></div>`;
}
function sIntro() {
  const sp = stepsPlain(steps, true), per = sp.filter(x => x.sc === 'a'), link = sp.filter(x => x.sc !== 'a');
  return `<div class="top"><h2 class="ttl">كيف تحفظ هنا</h2>${P.ob ? `<button class="x" id="home" aria-label="رجوع">${IC.close}</button>` : ''}</div>
  <ol class="intro">
  <li><b>معلمك رتّب لك خطوات الحفظ</b><p>تحفظ وردك آيةً آية. ${per.length ? 'لكل آية:' : ''}</p>
   ${per.length ? `<ul class="plain">${per.map(x => `<li>${IC[x.k]}<span>${x.text}</span></li>`).join('')}</ul>` : ''}
   ${link.length ? `<p>وبعدها:</p><ul class="plain">${link.map(x => `<li>${IC[x.k]}<span>${x.text}: ${x.where}</span></li>`).join('')}</ul>` : ''}</li>
  <li><b>سمّع بصوت مسموع، ثم اكشف وتحقّق</b><p>إذا كانت الآية مخفية فسمّعها من حفظك، ثم اضغط «اكشف» وقارن بالنص قبل أن تقول «صحيحة».</p></li>
  <li><b>كن أمينًا مع نفسك</b><p>اضغط «أخطأت» إذا نسيت كلمة، أو بدّلت كلمة بأخرى، أو قدّمت وأخّرت، أو احتجت أن تنظر. الخطأ ليس عيبًا؛ إعادة العدّ هي التي تثبّت الحفظ.</p></li>
  <li><b>في الختام سمّع لمعلمك</b><p>إذا أتممت الورد فسمّعه لمعلمك في الحلقة، ويبقى لك في المراجعة حتى لا تنساه.</p></li></ol>
  <button class="go" id="introOK">${P.ob ? 'رجوع' : 'فهمت، لنبدأ'}</button>`;
}
function tipFor(u) {
  const rng = u.f === u.t ? 'الآية' : 'الآيات من ' + AR(u.f) + ' إلى ' + AR(u.t);
  const streak = u.fl & 1 ? ` المطلوب ${times(u.n)} متتالية بلا خطأ، والخطأ يعيد العدّ.` : ` المطلوب ${times(u.n)}.`;
  if (ui.chk && !ui.show) return u.k === 't' ? 'أيها المستمع: تابع النص، فإذا انتهى من التسميع فاضغط «صحيح» أو «أخطأ». أي كلمة ناقصة أو مبدّلة خطأ.' : 'قارن ما سمّعته بالنص كلمةً كلمة. هل كان صحيحًا كله؟';
  if (ui.show && ui.bad && KIND[u.k].rec && !ui.peek) return 'اقرأ الموضع الذي أخطأت فيه واسمعه. إن شئت فاضغط على الكلمة التي أخطأت فيها ليعرفها معلمك.';
  return {
    h: u.sc === 'b' ? 'استمع إلى الورد كاملًا قبل أن تبدأ الحفظ، وأنت تنظر إلى آياته.' : `استمع إلى القارئ وأنت تنظر إلى ${rng}.`,
    r: 'اسمع القارئ، فإذا سكت فردّد بصوتك.',
    a: `اقرأ ${rng} بصوتك مع صوت القارئ في الوقت نفسه.`,
    l: `اقرأ ${rng} بصوت مسموع وأنت تنظر إليها، ثم اضغط «قرأتها».`,
    p: 'اضغط «ابدأ» واقرأ مع الكلمة المضاءة.',
    f: `سمّع ${rng} كاملة من حفظك مع ما بقي ظاهرًا، ثم اكشف وتحقّق.`,
    c: `تظهر أول كلمة من كل آية. أكمل ${rng} من حفظك، ثم اكشف وتحقّق.` + streak,
    m: `سمّع ${rng} من حفظك بصوت مسموع، ثم اكشف وتحقّق.` + streak,
    t: `سمّع ${rng} لوليّ أمرك أو زميلك، وهو يتابع النص ويحكم.` + (u.fl & 1 ? ` المطلوب ${times(u.n)} متتالية.` : ''),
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
function sessionTop(L, u) {
  const w = P.ward, d = P.dose, dz = inDose();
  // inside today's session the bar and the clock count down to today's finish line; after it (optional extra), to the end of the ward
  const mini = P.mini && P.mini.day === today() ? P.mini : null;
  const from = dz ? d.from : 0, to = mini ? mini.to : dz ? d.to : L.length - 1, pct = Math.round(100 * (P.u - from) / Math.max(1, to - from + 1));
  const left = estSec(L.slice(P.u, to + 1), w.s);
  let dots = '';
  if (dz) dots = doseAyat(L, d).map(x => `<i class="${x.i < P.u ? 'd' : (u.a === x.a && !x.w && u.sc !== 'w') || (x.w && u.sc === 'w') ? 'c' : ''}">${x.w ? IC.starS : AR(x.a)}</i>`).join('') + `<i class="fin">${IC.flag}</i>`;
  return `<div class="top"><button class="pausebtn" id="home" aria-label="توقف مؤقت، ويُحفظ تقدّمك">${IC.pause}<span>توقف مؤقت</span></button><div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${dz ? 'إنجاز جلسة اليوم' : 'إنجاز الورد'}"><i style="width:${pct}%"></i></div><span class="stepno">${IC.clock}${aboutMin(left).replace('نحو ', '')}</span></div>
  ${dots ? `<div class="adots" aria-label="محطات جلسة اليوم">${dots}</div>` : P.dose?.done ? '<p class="note center xtra">زيادة اختيارية بعد جلسة اليوم</p>' : ''}`;
}
function sSession() {
  const w = P.ward, L = U(); if (P.u >= L.length) P.u = L.length - 1; const u = L[P.u];
  const K = KIND[u.k]; if (!ui.t0) ui.t0 = Date.now();
  const msg = ui.msg ? `<div class="msg ${ui.bad ? 'bad' : ''} pop" role="status">${esc(ui.msg)}</div>` : '';
  const unitsA = L.filter(x => x.a === u.a && x.sc !== 'b' && x.sc !== 'w'), k = unitsA.indexOf(u) + 1;
  const sub = `${unitWhere(u)}${k > 0 && unitsA.length > 1 ? `، الخطوة ${AR(k)} من ${AR(unitsA.length)} لهذه الآية` : ''}`;
  if (needLinkBanner(L, u)) {
    const R5 = Math.ceil(u.n / 5);
    return sessionTop(L, u) + `<div class="stepbadge">${IC.k}<div><small>${unitWhere(u)}</small><h2>الآن خطوة الربط</h2></div></div>
    <div class="banner-l card"><p>تسمّع ${u.sc === 'w' ? 'الورد كاملًا' : `الآيات ${AR(u.f)}–${AR(u.t)} معًا`}، ${times(u.n)}${u.n > 12 ? `، على ${AR(R5)} جولات` : ''}. خذ نفسًا، وابدأ.</p></div>
    <div class="act"><button class="go" id="lkGo">ابدأ</button><div class="small"><button id="brk1">استراحة دقيقة أولًا</button></div></div>`;
  }
  if (needGate(L, u)) {
    return sessionTop(L, u) + `<div class="stepbadge">${IC.h}<div><small>${unitWhere(u)}، قبل أن تبدأ</small><h2>اسمع الآية أولًا</h2></div></div>
    <div class="tip">اسمعها من القارئ وأنت تنظر إليها، لتقرأها صحيحة من أول مرة.</div>${msg}
    <div class="paper ${ui.playing ? 'play' : ''}"><div>${rangeText(w.s, u.a, u.a)}</div></div>
    <div class="act">${ui.playing ? `<button class="go red" id="stopB">إيقاف</button>` : `<button class="go" id="gateB">${IC.play}اسمع الآية</button>`}${ui.gateFail ? `<div class="small"><button id="gateSkip">تابع بلا صوت</button></div>` : ''}</div>`;
  }
  let paper, act; const small = [];
  const rz = P.rz && P.rz.i === P.u ? P.rz : null;
  if (ui.practice) {
    return sessionTop(L, u) + `<div class="stepbadge">${IC.c}<div><small>${unitWhere(u)}، تدريب لا يُحسب</small><h2>جرّب بأول كلمة</h2></div></div>
    <div class="tip">تظهر أول كلمة من كل آية. سمّعها كاملة من حفظك لتتدرّب، وهذه المحاولة لا تُحسب في العدّ.</div>${msg}
    <div class="paper">${ui.prShow ? `<div>${rangeText(w.s, u.f, u.t)}</div>` : `<div>${cueText(w.s, u.f, u.t)}</div>`}</div>
    <div class="act">${ui.prShow ? `<button class="go" id="prDone">انتهيت من التدريب</button>` : `<button class="go" id="prShow">سمّعت، اكشف لأتحقّق</button>`}</div>`;
  }
  if (K.quiz) { prepQuiz(u); const qb = quizBody(u); paper = qb.paper; act = qb.act; }
  else if (ui.turn) paper = `<div class="hid yourturn">دورك يا ${esc(cfg.n)}، ردّد</div>`;
  else if (u.k === 'p') paper = pointerText(w.s, u.f, u.t);
  else if (K.rec && ui.show && ui.bad) paper = ui.peek ? rangeText(w.s, u.f, u.t) : tapText(w.s, u.f, u.t);
  else if (K.rec && ui.chk && ui.ra) { paper = rangeText(w.s, u.f, ui.ra) + (ui.ra < u.t ? `<div class="hid small-h">${IC.eye}<p>الآيات ${AR(ui.ra + 1)}–${AR(u.t)} لم تُكشف بعد</p></div>` : ''); }
  else if (K.rec && ui.chk) paper = rangeText(w.s, u.f, u.t);
  else if (u.k === 'f') paper = fadeText(w.s, u.f, u.t, P.fs || 1);
  else if (u.k === 'c') paper = ui.help ? hiddenBox(w.s, u.f, u.t) : cueText(w.s, u.f, u.t);
  else if (u.k === 'm' || u.k === 't') paper = hiddenBox(w.s, u.f, u.t, u.k === 't');
  else paper = rangeText(w.s, u.f, u.t);
  if (!act) {
    if (K.audio && ui.heard) act = `<button class="go green" id="heardB">${IC.check}سمعتها، التالية</button>`;
    else if (K.audio) act = ui.playing || ui.turn ? `<button class="go red" id="stopB">إيقاف</button>` : `<button class="go" id="playB">${IC.play}${P.c ? 'تابع' : 'شغّل التلاوة'}</button>`;
    else if (u.k === 'l') act = `<button class="go" id="cntB">${IC.check}قرأتها</button>`;
    else if (u.k === 'p') act = ui.ptr ? `<button class="go red" id="stopB">إيقاف</button>` : `<button class="go" id="ptrB">${P.c ? 'ابدأ القراءة التالية' : 'ابدأ'}</button>`;
    else if (ui.show && ui.bad) act = `<button class="go blue" id="hideB">أخفِها وحاول من جديد</button>`;
    else if (!ui.chk) act = `<button class="go" id="chkB">${u.k === 't' ? 'أنا المستمع: أظهر النص' : 'سمّعت، اكشف لأتحقّق'}</button>`;
    else if (ui.ra) act = `<p class="note center">الآية ${AR(ui.ra)}: هل سمّعتها صحيحة؟</p><div class="two"><button class="go green" id="okB">${IC.check}صحيحة</button><button class="go red" id="badB">فيها خطأ</button></div>`;
    else act = `<div class="two"><button class="go green" id="okB">${IC.check}${u.k === 't' ? 'صحيح' : 'صحيحة'}</button><button class="go red" id="badB">${u.k === 't' ? 'أخطأ' : 'أخطأت'}</button></div>`;
  }
  if (ui.backHear && !ui.playing) small.push(`<button id="backHearB">${IC.play}اسمع الآية ثم أكمل</button>`);
  if (!K.audio && !K.quiz && u.k !== 'p' && (!K.rec || ui.chk || ui.show)) small.push(`<button id="hearB">${ui.playing ? 'إيقاف الصوت' : 'اسمع القارئ'}</button>`);
  if (K.rec && u.k !== 'f' && u.k !== 't' && !ui.chk && !ui.show && (u.fl & 2)) small.push(`<button id="helpB">ساعدني بكلمة</button>`);
  if (u.k === 'f' && !ui.chk && !ui.show && (u.fl & 2)) small.push(`<button id="showB">اعرض النص</button>`);
  // long runs (more than 12) are shown as rounds of 5, so the next goal is always close
  const R5 = Math.ceil(u.n / 5), r5 = Math.min(R5, Math.floor(P.c / 5) + 1), inR = P.c - (r5 - 1) * 5, rLen = Math.min(5, u.n - (r5 - 1) * 5);
  const cnt = u.k === 'f' ? `<div class="cnt">المرحلة ${AR(P.fs || 1)} من ٤، المرة ${AR(P.c + 1)} من ${AR(u.n)}</div>`
    : u.n > 12 ? `${beads(inR, rLen)}<div class="cnt">الجولة ${AR(r5)} من ${AR(R5)} (${AR(P.c)} من ${AR(u.n)}${u.fl & 1 && K.rec ? ' متتالية' : ''})</div>`
    : `${beads(P.c, u.n)}<div class="cnt">${AR(P.c)} من ${AR(u.n)}${u.fl & 1 && K.rec ? ' متتالية' : ''}</div>`;
  const best = rz && rz.best && ui.bad && K.rec ? `<p class="best">أفضل ما وصلت إليه: ${AR(rz.best)} متتالية. أنت قريب.</p>` : '';
  let ladder = '';
  if (rz && rz.n >= 2 && ui.bad && K.rec && (u.fl & 1) && cfg.rz !== 0 && !ui.chk) {
    const hadith = !ses?.hd || ses.hd === 'u' + P.u; if (ses && !ses.hd) ses.hd = 'u' + P.u; // the hadith appears once per session
    ladder = `<div class="ladder card"><b>هذا الموضع صعب، وهذا طبيعي.</b>${hadith ? '<p class="hq">«الذي يقرأ القرآن ويتتعتع فيه وهو عليه شاقّ له أجران»</p>' : ''}<p class="note">اختر ما يساعدك:</p>
    <div class="lbtns"><button class="btn-soft" id="rsHear">${IC.play}اسمعها مرتين من القارئ ثم حاول</button><button class="btn-soft" id="rsCue">جرّب مرة بأول كلمة (تدريب لا يُحسب)</button><button class="btn-soft" id="rsBrk">استراحة دقيقتين، وتقدّمك محفوظ</button></div>
    ${rz.n >= 4 ? `<div class="gentle"><p>أحسنت في محاولاتك. ربما يكفي هذا اليوم، وغدًا يكون الموضع أسهل بإذن الله، وسنبدأ منه.</p><button class="link" id="rsStop">أنهِ جلستي هنا</button></div>` : ''}</div>`;
  }
  return sessionTop(L, u) + `
  <div class="stepbadge">${IC[u.f !== u.t && K.rec ? 'k' : u.k]}<div><small>${sub}</small><h2>${unitTitle(u)}</h2></div></div>
  <div class="tip">${tipFor(u)}</div>${msg}
  <div class="paper ${ui.playing ? 'play' : ''} ${ui.turn ? 'turn' : ''} ${ui.chk && !ui.show ? 'chk' : ''}"><div>${paper}</div></div>
  ${cnt}${best}
  <div class="act">${act}${small.length ? `<div class="small">${small.join('')}</div>` : ''}</div>${ladder}${ui.brkOffer ? `<div class="card offer"><p>ما شاء الله، ${AR(Math.round(activeMin()))} دقائق من التركيز. استراحة دقيقة؟ اشرب ماءً وتحرّك.</p><div class="row"><button class="btn-soft" id="brk1">استراحة دقيقة</button><button class="link" id="brkNo">أكمل</button></div></div>` : ''}${ui.over ? `<div class="card offer"><p>أنت تجتهد اليوم. تستطيع أن تكمل إلى خط النهاية، أو تنهي هنا ونكمل غدًا من حيث وقفت.</p><div class="row"><button class="link" id="overNo">أكمل</button><button class="btn-soft" id="endHere">أنهِ هنا</button></div></div>` : ''}`;
}
function sBreak() {
  const left = Math.max(0, Math.ceil((ui.brkEnd - Date.now()) / 1000));
  return `<div class="brk pop"><div class="medal sm">${IC.clock.replace('width="18" height="18"', 'width="56" height="56"')}</div><h2>استراحة قصيرة</h2>
  <p>اشرب ماءً، وتحرّك قليلًا. تقدّمك محفوظ.</p><p class="cd" id="cd">${left ? `${AR(Math.floor(left / 60))}:${AR(String(left % 60).padStart(2, '0'))}` : 'جاهز؟'}</p>
  <button class="go" id="brkDone">${left ? 'أنا جاهز، نكمل' : 'نكمل'}</button></div>`;
}
function sClose() {
  const L = U(), d = P.dose, stop = ui.ck === 'stop' || ui.ck === 'tired' || ui.ck === 'mini', nx = L[P.u], Lg = P.log?.[today()] || {};
  const ay = d ? doseAyat(L, d).filter(x => !x.w && x.i < P.u).map(x => x.a) : [];
  return `<div class="party close pop"><div class="medal sm">${stop ? IC.check : IC.star}</div>
  <h2>${ui.ck === 'mini' ? `أحسنت يا ${esc(cfg.n)}` : stop ? `أحسنت في محاولاتك يا ${esc(cfg.n)}` : `أحسنت يا ${esc(cfg.n)}، أنهيت جلسة اليوم`}</h2>
  ${ui.ck === 'mini' ? '<p>حافظت على عادتك في يوم صعب، وهذا من المداومة. نكمل غدًا جلستك المعتادة بإذن الله.</p>' : ui.ck === 'tired' ? '<p>اجتهدت اليوم، بارك الله فيك. نكمل غدًا من حيث وقفت.</p>' : stop ? '<p>ربما يكفي هذا اليوم. غدًا يكون الموضع أسهل بإذن الله، وسنبدأ منه.</p>' : `<p>${ay.length ? `حفظت اليوم ${ay.length === 1 ? 'الآية ' + AR(ay[0]) : 'الآيات ' + AR(ay[0]) + '–' + AR(ay[ay.length - 1])} من سورة ${esc(sname(P.ward.s))}` : 'أتممت خطوات اليوم'}، في ${aboutMin(Lg.sec || 60).replace('نحو ', '')}${ses?.reps ? `، و${AR(ses.reps)} قراءة وتسميعًا` : ''}.</p>`}
  ${nx ? `<p class="note">غدًا بإذن الله: ${nx.sc === 'w' ? 'تسميع الورد كاملًا' : 'نبدأ من الآية ' + AR(nx.a)}.</p>` : ''}
  <p class="ayah-c">﴿وَقُل رَّبِّ زِدْنِي عِلْمًا﴾</p></div>
  <button class="go" id="home">إلى الرئيسية</button>
  ${!stop && nx ? `<div class="center"><button class="link" id="moreB">أريد أن أكمل الآن</button><p class="note">الحفظ الموزّع على الأيام أثبت، فلا بأس أن تكتفي.</p></div>` : ''}`;
}
function sReview() {
  const d = P.done[ui.rv], msg = ui.msg ? `<div class="msg ${ui.bad ? 'bad' : ''} pop">${esc(ui.msg)}</div>` : '';
  const paper = ui.show || ui.chk ? rangeText(d.s, d.f, d.t) : hiddenBox(d.s, d.f, d.t);
  return `<div class="top"><button class="x" id="home" aria-label="رجوع">${IC.close}</button><div class="grow"></div></div>
  <div class="stepbadge">${IC.m}<div><small>مراجعة</small><h2>سورة ${esc(sname(d.s))} ${AR(d.f)}–${AR(d.t)}</h2></div></div>
  <div class="tip">${ui.chk && !ui.show ? 'قارن ما سمّعته بالنص. هل كان صحيحًا كله؟' : `سمّع من الآية ${AR(d.f)} إلى الآية ${AR(d.t)} من حفظك بصوت مسموع، ثم اكشف وتحقّق.`}</div>${msg}
  <div class="paper ${ui.chk && !ui.show ? 'chk' : ''}"><div>${paper}</div></div>
  <div class="act">${ui.show && ui.bad ? `<button class="go blue" id="rdone">انتهيت، رجوع</button>` : !ui.chk ? `<button class="go" id="rchk">سمّعت، اكشف لأتحقّق</button>` : `<div class="two"><button class="go green" id="rok">${IC.check}صحيحة</button><button class="go red" id="rbad">تعثّرت</button></div>`}
  <div class="small">${ui.chk || ui.show ? `<button id="rhear">${ui.playing ? 'إيقاف الصوت' : 'اسمع القارئ'}</button>` : `<button id="helpB">ساعدني بكلمة</button>`}</div></div>`;
}
const sParty = () => { const w = P.ward; return `<div class="party pop"><div class="medal">${IC.star}</div><h2>ما شاء الله يا ${esc(cfg.n)}!</h2><p>أتممت حفظ سورة ${esc(sname(w.s))} من الآية ${AR(w.f)} إلى ${AR(w.t)}.</p></div>
  <ol class="nextsteps"><li><b>سمّعه لمعلمك في الحلقة</b><span class="note">من حفظك، فإذا اعتمده ظهر لك هنا.</span></li><li><b>يأتيك في المراجعة</b><span class="note">يظهر في «مراجعة اليوم» كل يوم في أيام السبقي، ثم في المنزل.</span></li></ol>
  <button class="go" id="home">إلى الرئيسية</button>`; };

function draw() {
  if (!cfg) return;
  document.documentElement.style.setProperty('--qs', (steps.some(x => x[0] === 'r' || x[0] === 'p') ? 36 : 32) + 'px');
  if (screen === 'intro') app.innerHTML = sIntro();
  else if (!P.ward || screen === 'ward') app.innerHTML = sWardForm(!P.ward);
  else app.innerHTML = screen === 'session' ? sSession() : screen === 'review' ? sReview() : screen === 'party' ? sParty() : screen === 'close' ? sClose() : screen === 'brk' ? sBreak() : sHome();
  if ($('#w-s')) wardPreview();
}

/* ---------- progress ---------- */
function setCur() { const L = U(), u = L[P.u]; P.cur = u ? { a: u.a, title: unitTitle(u), u: P.u, total: L.length } : null; }
function resetQuiz() { ui.o = null; ui.q = null; ui.y = null; ui.wrong = null; }
function fresh() { ui.ra = 0; ui.chk = false; ui.show = false; ui.peek = 0; ui.help = 0; ui.ew = null; ui.warned = 0; ui.t0 = 0; }
function count(u) {
  P.c++; if (ses) ses.reps++; resetQuiz(); fresh(); P.fs = 1; if (P.c >= u.n) return advance();
  const R5 = Math.ceil(u.n / 5), r5 = Math.floor(P.c / 5) + 1;
  ui.msg = P.c === u.n - 1 ? 'بقيت مرة واحدة!' : u.n > 12 && P.c % 5 === 0 ? (r5 === R5 ? 'أتممت جولة. الجولة الأخيرة!' : `أتممت جولة، ${R5 - r5 + 1 === 2 ? 'بقيت جولتان' : 'بقيت ' + AR(R5 - r5 + 1) + ' جولات'}.`) : 'أحسنت! مرة أخرى.';
  ui.bad = false; setCur(); persist(); draw();
}
function advance() {
  const L = U(), u = L[P.u]; player.stop(); ui = {};
  if (u.last) P.stars = (P.stars || 0) + 1;
  P.u++; P.c = 0; P.fs = 1; P.rz = null; logDay().steps++; if (ses) ses.steps++;
  if (P.mini && P.mini.day === today() && P.u > P.mini.to) { P.mini = null; logDay().lt = 1; if (ses) { ses.kind = 'mini'; ses.end = 'line'; } if (P.u < L.length) { setCur(); persist(true); screen = 'close'; ui = { ck: 'mini' }; draw(); return scrollTo(0, 0); } }
  const line = P.dose && !P.dose.done && P.u > P.dose.to;
  if (line || P.u >= L.length) { if (P.dose) P.dose.done = 1; if (ses) ses.end = 'line'; logDay().ln = 1; }
  if (P.u < L.length && line) { setCur(); persist(true); screen = 'close'; ui = {}; draw(); return scrollTo(0, 0); }
  if (P.u >= L.length) {
    P.fin = 1; P.stars += 3; P.done = P.done || []; if (!P.done.some(d => wardKey(d) === wardKey(P.ward))) P.done.push({ s: P.ward.s, f: P.ward.f, t: P.ward.t, at: today(), last: today() });
    if (ses) ses.fin = 1; setCur(); persist(true); screen = 'party'; return draw();
  }
  if (u.last && inDose() && activeMin() >= 10 && !ses?.brkOff) { ui.brkOffer = 1; if (ses) ses.brkOff = 1; }
  const dsn = dsOf(cfg); if (inDose() && dsn.m === 't' && ses && (ses.sec || 0) > dsn.n * 90 && !ses.overShown) { ui.over = 1; ses.overShown = 1; }
  const n = L[P.u]; ui.msg = (u.last ? `نجمة جديدة! حفظت الآية ${AR(u.a)}. ` : ['أحسنت! ', 'رائع! ', 'ممتاز! ', 'بارك الله فيك! '][P.u % 4]) + 'التالي: ' + unitTitle(n);
  setCur(); persist(); draw();
}
function miss(u) {
  player.stop(); ui.playing = false; ui.turn = false; markErr(u); ui.help = 0; ui.chk = false; ui.peek = 0; ui.ew = [];
  if (u.k === 'f') { P.fs = Math.max(1, (P.fs || 1) - 1); ui.msg = 'لا بأس، نُظهر كلمات أكثر حتى تثبت.'; ui.bad = true; if (u.fl & 8) ui.show = true; persist(); draw(); if (u.fl & 8) hear(P.ward.s, u.f, u.t); return; }
  if (u.fl & 1) {
    // a reset of the consecutive count: remember the best run and how often it happened here
    if (!P.rz || P.rz.i !== P.u) P.rz = { i: P.u, n: 0, best: 0 };
    P.rz.best = Math.max(P.rz.best, P.c); P.rz.n++;
    const k = P.ward.s + ':' + u.a; P.rzA = P.rzA || {}; P.rzA[k] = (P.rzA[k] || 0) + 1; logDay().rs = (logDay().rs || 0) + 1;
    if (ses) { ses.resets = ses.resets || {}; ses.resets[u.a] = (ses.resets[u.a] || 0) + 1; }
    P.c = cfg.hz ? Math.floor(P.c / 2) : 0; // halving instead of zero is only ever the teacher's choice
  }
  if (u.fl & 8) { ui.show = true; ui.bad = true; ui.msg = 'لا بأس، الخطأ يعلّمنا. انظر إلى موضع الخطأ واسمعه من القارئ، ثم أخفِها' + (u.fl & 1 ? (P.c ? ' ونكمل العدّ من ' + AR(P.c) + '.' : ' وابدأ العدّ من جديد.') : ' وحاول.'); persist(); draw(); hear(P.ward.s, u.f, u.t); }
  else { ui.bad = true; ui.show = false; ui.t0 = 0; ui.msg = u.fl & 1 ? 'أخطأت، فيبدأ العدّ من جديد. حاول مرة أخرى.' : 'أخطأت، حاول مرة أخرى.'; persist(); draw(); }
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
      if (cfg.hc && u.k === 'h' && P.c < u.n) { ui.playing = false; ui.turn = false; ui.heard = 1; draw(); await new Promise((res, rej) => { ui.heardGo = () => { ui.heard = 0; res(); }; ui.heardStop = () => rej('stop'); }); if (t !== player.tok) throw 'stop'; }
    }
    ui.playing = false; ui.turn = false; advance();
  } catch (e) { if (e !== 'stop') { ui.playing = false; ui.turn = false; ui.msg = navigator.onLine === false ? 'لا يوجد اتصال بالإنترنت، والتلاوة تحتاجه. اتصل ثم اضغط «تابع»؛ تقدّمك محفوظ.' : 'تعذّر تشغيل الصوت. تأكد من الاتصال ثم اضغط مرة أخرى؛ تقدّمك محفوظ.'; ui.bad = true; draw(); } }
}
function startPtr(u) {
  const s = P.ward.s; let n = 0; for (let a = u.f; a <= u.t; a++) n += wordsOf(s, a).length;
  ui.ptr = true; ui.pi = 0; draw();
  ui.pt = setInterval(() => { ui.pi++; if (ui.pi >= n) { clearInterval(ui.pt); ui.ptr = false; ui.pi = -1; touch(); count(u); return; } document.querySelectorAll('.paper .wd').forEach((e, i) => e.classList.toggle('on', i === ui.pi)); }, u.fl & 16 ? 1400 : 850);
}
async function hear(s, f, t, done) {
  if (ui.playing) { player.stop(); ui.playing = false; return draw(); }
  const k = player.next(); ui.playing = true; draw(); let ok = true;
  try { for (let a = f; a <= t; a++) { if (a < t) player.preload(rec(), s, a + 1); await player.play(rec(), s, a, k); } } catch (e) { ok = e === 'stop' ? null : false; }
  if (k === player.tok) { ui.playing = false; if (done) done(ok); draw(); }
}
function stopAll() { player.stop(); clearInterval(ui.pt); if (ui.heardStop) { const f = ui.heardStop; ui.heardStop = null; try { f(); } catch (e) { } } }
function startCountdown() {
  ui.cdT = setInterval(() => {
    if (screen !== 'brk') return clearInterval(ui.cdT);
    const el = $('#cd'), left = Math.max(0, Math.ceil((ui.brkEnd - Date.now()) / 1000));
    if (el) el.textContent = left ? `${AR(Math.floor(left / 60))}:${AR(String(left % 60).padStart(2, '0'))}` : 'جاهز؟';
    if (!left) { clearInterval(ui.cdT); const bt = $('#brkDone'); if (bt) bt.textContent = 'نكمل'; }
  }, 1000);
}
function setWard(w) {
  touch(); P.ward = w; P.u = 0; P.c = 0; P.fin = 0; P.fs = 1; P.rz = null; P.dose = null; setCur(); ui = {}; screen = 'home'; persist(true); draw(); scrollTo(0, 0);
}

/* ---------- events ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || !cfg || !P) return;
  const id = b.id, w = P.ward; touch();
  if (id === 'home') {
    const fromSes = screen === 'session' || screen === 'brk';
    stopAll(); clearInterval(ui.cdT); ui = {}; screen = 'home';
    if (fromSes && P.ward && !P.fin) { const u = U()[P.u]; P.pauseAt = Date.now(); if (u) ui.flash = `حُفظ تقدّمك: ${u.sc === 'w' ? 'تسميع الورد كاملًا' : 'الآية ' + AR(u.a)}${P.c ? `، ${AR(P.c)} من ${AR(u.n)}` : ''}. تكمل من هنا متى شئت.`; }
    persist(true); draw(); return scrollTo(0, 0);
  }
  if (id === 'brk1') { if (ses) { ses.brk = (ses.brk || 0) + 1; ses.brkSec = ses.sec || 0; } stopAll(); clearInterval(ui.cdT); ui = { brkEnd: Date.now() + 60000 }; screen = 'brk'; persist(); draw(); startCountdown(); return; }
  if (id === 'brkNo' || id === 'overNo') { ui.brkOffer = 0; ui.over = 0; return draw(); }
  if (id === 'endHere') { stopAll(); P.pauseAt = Date.now(); ui = { ck: 'tired' }; screen = 'close'; persist(true); draw(); return scrollTo(0, 0); }
  if (id === 'lkGo') { P.lkb = P.ward.s + ':' + P.u; ui.t0 = 0; persist(); return draw(); }
  if (id === 'lightB') {
    // a short session for hard days: about three minutes from where the student is, ending at a step boundary. It keeps the habit; today's session stays as it is for tomorrow.
    const L = U(); let sec = 0, to = P.u; for (let i = P.u; i < L.length; i++) { sec += estSec([L[i]], P.ward.s); to = i; if (sec >= 150) break; }
    P.mini = { day: today(), to }; logDay().dz = 1; if (ses) ses.kind = 'mini';
    ui = { msg: 'جلسة قصيرة اليوم، وهذا يحفظ عادتك. بارك الله فيك.' }; if (!P.ob) { screen = 'intro'; after = 'session'; } else screen = 'session'; persist(); draw(); return scrollTo(0, 0);
  }
  if (id === 'moreB') { ui = { msg: 'زيادة اختيارية، بارك الله فيك. توقف متى شئت.' }; screen = 'session'; draw(); return scrollTo(0, 0); }
  if (id === 'brkDone') { clearInterval(ui.cdT); ui = { msg: 'أهلًا بعودتك. سمّعها من حفظك.' }; screen = 'session'; draw(); return scrollTo(0, 0); }
  if (id === 'howB') { ui = {}; screen = 'intro'; after = 'home'; draw(); return scrollTo(0, 0); }
  if (id === 'introOK') { const first = !P.ob; P.ob = 1; persist(true); ui = {}; screen = first ? after || 'home' : 'home'; after = null; draw(); return scrollTo(0, 0); }
  if (id === 'start') {
    ui = {}; ensureDose(); logDay().dz = 1;
    const u = U()[P.u];
    if (P.ob && u && (P.u > (P.dose?.from ?? 0) || P.c) && !P.dose?.done) {
      const long = P.pauseAt && Date.now() - P.pauseAt > 3600000 && KIND[u.k].rec;
      ui.msg = `أهلًا بعودتك. كنت في ${u.sc === 'w' ? 'تسميع الورد كاملًا' : 'الآية ' + AR(u.a)}، ${unitTitle(u)}${P.c ? `، ${AR(P.c)} من ${AR(u.n)}` : ''}.${long ? ' مرّ وقت، فاسمع الآية مرة قبل أن تكمل إن شئت.' : ''}`;
      ui.backHear = long ? 1 : 0;
    }
    // fetch today's recitation in advance while online (audio steps and the reciter button)
    try { const L = U(), d = P.dose, seen = new Set(); for (let i = P.u; i <= (d && !d.done ? d.to : P.u); i++) for (let a = L[i].f; a <= L[i].t; a++) if (!seen.has(a) && seen.size < 12) { seen.add(a); player.preload(rec(), P.ward.s, a); } } catch (e) { }
    if (!P.ob) { screen = 'intro'; after = 'session'; } else screen = 'session'; draw(); return scrollTo(0, 0);
  }
  if (id === 'newWard' || id === 'changeWard') { ui = {}; screen = 'ward'; draw(); return scrollTo(0, 0); }
  if (b.dataset.pick) { const [s, f, t] = b.dataset.pick.split(':').map(Number); return setWard({ s, f, t }); }
  if (b.dataset.sz) { const s = +$('#w-s').value, n = Q[s - 1].v.length, f = Math.max(1, Math.min(n, +$('#w-f').value || 1)); $('#w-f').value = f; $('#w-t').value = Math.min(n, f + +b.dataset.sz - 1); return wardPreview(); }
  if (b.dataset.rv != null) { ui = { rv: +b.dataset.rv }; screen = 'review'; draw(); return scrollTo(0, 0); }
  if (screen === 'session') {
    const L = U(), u = L[P.u];
    if (id === 'gateB') { ui.gateFail = false; hear(w.s, u.a, u.a, ok => { if (ok) { P.hd = w.s + ':' + u.a; ui.t0 = 0; persist(); } else if (ok === false) { ui.gateFail = true; ui.msg = 'تعذّر تشغيل الصوت. تأكد من الاتصال وحاول مرة أخرى، أو تابع بلا صوت.'; ui.bad = true; } }); }
    else if (id === 'gateSkip') { P.hd = w.s + ':' + u.a; ui = {}; persist(); draw(); }
    else if (id === 'playB') audioStep(u);
    else if (id === 'heardB') { if (ui.heardGo) ui.heardGo(); draw(); }
    else if (id === 'stopB') { if (ui.heardStop) ui.heardStop(); ui.heard = 0; stopAll(); ui.playing = false; ui.turn = false; ui.ptr = false; draw(); }
    else if (id === 'cntB') { if (!tooFast(u)) count(u); }
    else if (id === 'ptrB') startPtr(u);
    else if (id === 'chkB') { if (u.k !== 't' && tooFast(u)) return; ui.chk = true; ui.msg = ''; ui.warned = 0; ui.chkAt = Date.now(); if ((u.k === 'm' || u.k === 'c') && u.t > u.f) ui.ra = u.f; draw(); }
    else if (id === 'okB') {
      // honesty nudge: five "correct" taps in a row too quickly after revealing, once per session
      if (ui.chkAt && Date.now() - ui.chkAt < 1200) P.fastOk = (P.fastOk || 0) + 1; else P.fastOk = 0;
      if (P.fastOk >= 5 && ses && !ses.rushW) { ses.rushW = 1; P.fastOk = 0; ui.msg = 'أمانتك في التحقق هي التي تثبّت حفظك. إذا شككت في كلمة فاضغط «أخطأت»، فهذا ليس عيبًا.'; ui.bad = true; return draw(); }
      if (ui.ra && ui.ra < u.t) { ui.ra++; ui.chkAt = Date.now(); ui.msg = ''; return draw(); }
      if (ui.help) { ui.msg = 'استعنت بكلمة، فلا تُحسب هذه المرة. أعدها من حفظك.'; ui.bad = true; fresh(); return draw(); }
      if (u.k === 'f') { if ((P.fs || 1) < 4) { P.fs = (P.fs || 1) + 1; fresh(); ui.msg = 'ممتاز، نُخفي أكثر.'; ui.bad = false; return draw(); } return count(u); }
      count(u);
    }
    else if (id === 'badB') { if (ui.ra) { const a = ui.ra; ui.ra = 0; return miss({ ...u, a }); } miss(u); }
    else if (id === 'hideB') { stopAll(); ui.playing = false; fresh(); ui.bad = false; ui.msg = ''; draw(); }
    else if (id === 'helpB') { ui.help = (ui.help || 0) + 1; if (ses) ses.helps++; draw(); }
    else if (id === 'showB') { ui.show = true; ui.bad = true; ui.peek = 1; ui.msg = 'اقرأها نظرًا ثم أخفِها وحاول من المرحلة نفسها.'; draw(); }
    else if (id === 'hearB' || id === 'backHearB') { ui.backHear = 0; hear(w.s, u.f, u.t); }
    else if (id === 'rsHear') { ses.rescue.hear++; fresh(); ui.bad = false; ui.msg = 'استمع وأنت تنظر إلى الآية…'; hear(w.s, u.f, u.t, ok => { if (ok) setTimeout(() => hear(w.s, u.f, u.t, ok2 => { if (ok2 !== null) { ui.msg = 'الآن سمّعها من حفظك.'; ui.t0 = 0; } }), 400); }); }
    else if (id === 'rsCue') { ses.rescue.cue++; fresh(); ui.bad = false; ui.msg = ''; ui.practice = 1; draw(); }
    else if (id === 'prShow') { ui.prShow = 1; draw(); }
    else if (id === 'prDone') { ui.practice = 0; ui.prShow = 0; ui.msg = 'جيد. الآن سمّعها من حفظك، وهذه تُحسب.'; ui.bad = false; ui.t0 = 0; draw(); }
    else if (id === 'rsBrk') { ses.rescue.brk++; ses.brk = (ses.brk || 0) + 1; ses.brkSec = ses.sec || 0; stopAll(); ui = { brkEnd: Date.now() + 120000 }; screen = 'brk'; persist(); draw(); startCountdown(); }
    else if (id === 'rsStop') { ses.rescue.stop++; stopAll(); P.pauseAt = Date.now(); ui = { ck: 'stop' }; screen = 'close'; persist(true); draw(); scrollTo(0, 0); }
    else if (b.dataset.ew) {
      // mark the word he slipped on (optional), so the teacher sees exact weak words
      const k = b.dataset.ew; ui.ew = ui.ew || [];
      if (!ui.ew.includes(k)) { ui.ew.push(k); P.errW = P.errW || {}; P.errW[k] = (P.errW[k] || 0) + 1; persist(); }
      b.classList.add('on');
    }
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
    else if (id === 'rchk') { ui.chk = true; ui.msg = ''; draw(); }
    else if (id === 'rok') { if (ui.help) { ui.msg = 'استعنت بكلمة، فلا تُحسب. أعد التسميع من حفظك.'; ui.bad = true; ui.help = 0; ui.chk = false; return draw(); } d.last = today(); P.stars = (P.stars || 0) + 1; logDay().rev++; if (ses) ses.rev.push({ s: d.s, f: d.f, t: d.t, ok: 1 }); stopAll(); ui = { flash: 'أحسنت! راجعت سورة ' + sname(d.s) + ' ' + AR(d.f) + '–' + AR(d.t) + '.' }; screen = 'home'; persist(true); draw(); scrollTo(0, 0); }
    else if (id === 'rbad') { d.last = today(); markErr(null); logDay().rev++; if (ses) ses.rev.push({ s: d.s, f: d.f, t: d.t, ok: 0 }); ui.show = true; ui.bad = true; ui.help = 0; ui.msg = 'لا بأس. اقرأه الآن نظرًا مع القارئ، وأعد مراجعته غدًا، واطلب من معلمك أن يسمعه منك.'; persist(true); draw(); hear(d.s, d.f, d.t); }
    else if (id === 'rdone') { stopAll(); ui = {}; screen = 'home'; draw(); }
  }
});
document.addEventListener('mueen-install', () => { if (cfg && P && screen === 'home') draw(); });
document.addEventListener('change', e => { if (e.target.id === 'w-s') { $('#w-f').value = 1; $('#w-t').value = Math.min(5, Q[e.target.value - 1].v.length); wardPreview(); } });
document.addEventListener('input', e => { if (e.target.id === 'w-f' || e.target.id === 'w-t') wardPreview(); });
document.addEventListener('submit', e => {
  e.preventDefault(); if (e.target.id !== 'wf') return;
  const s = +$('#w-s').value, n = Q[s - 1].v.length, f = +$('#w-f').value, t = +$('#w-t').value;
  if (!(f >= 1 && t >= f && t <= n)) return $('#w-err').textContent = `اختر آيات بين ١ و${AR(n)}، و«إلى» لا تقل عن «من».`;
  setWard({ s, f, t });
});

/* ---------- boot ---------- */
function msgPage(h, p) { app.innerHTML = `<div class="hero"><h1>معين الحفظ</h1></div><div class="ward"><h2>${h}</h2><p>${p}</p></div>`; }
(async () => {
  if (!sid) return msgPage('اطلب رابطك من معلمك', 'لكل طالب رابط خاص يفتح صفحته بالطريقة التي اختارها له معلمه. افتح الرابط الذي أرسله لك كما هو.');
  try { await Promise.all([loadQuran(), D.init()]); } catch (e) { return msgPage('تعذّر التحميل', 'تأكد من الاتصال بالإنترنت ثم أعد فتح الصفحة.'); }
  let first = true;
  D.watchStudent(sid, async c => {
    if (!c) return msgPage('الرابط غير صحيح', 'لم نجد صفحة بهذا الرابط. اطلب من معلمك أن يرسله مرة أخرى.');
    const had = !!cfg, prevAp = cfg?.ap || {};
    cfg = c; steps = stepsFromDoc(c.s);
    if (first) {
      first = false;
      P = (await D.loadState(sid).catch(() => null)) || { ward: null, u: 0, c: 0, fin: 0, done: [], stars: 0, errs: 0, log: {} };
      if (!P.ward && !P.ob) screen = 'intro', after = 'ward';
    }
    // Steps version: `sv` is set only when the teacher edits steps; older docs fall back to `updated`.
    const ver = c.sv ?? c.updated;
    if (P.ward && P.cfgv && P.cfgv !== ver) {
      // the teacher changed the steps: continue from the same ayah in the new plan
      const a = P.cur?.a ?? P.ward.f, L = U(); let i = L.findIndex(u => u.a >= a && u.sc !== 'b'); if (i < 0) i = 0;
      if (!P.fin) { P.u = i; P.c = 0; }
      if (had) { stopAll(); ui = { flash: 'عدّل معلمك خطواتك، فتابعنا من الآية ' + AR(a) + '.' }; screen = 'home'; }
    }
    P.cfgv = ver;
    // The teacher asked to restart a ward (e.g. it was not recited well in class).
    if (c.rs?.at && c.rs.at !== P.rsv && P.ward && wardKey(c.rs.w) === wardKey(P.ward)) {
      P.rsv = c.rs.at; P.u = 0; P.c = 0; P.fin = 0; P.hd = null;
      P.done = (P.done || []).filter(d => wardKey(d) !== wardKey(P.ward));
      stopAll(); ui = { flash: 'طلب منك معلمك أن تعيد حفظ هذا الورد من أوله ليثبت.' }; screen = 'home'; persist(true);
    } else if (c.rs?.at && !P.rsv) P.rsv = c.rs.at;
    // the approval stamp on the ward card already announces a new approval on the home screen
    if (P.ward) { const L = U(); if (P.u >= L.length && !P.fin) { P.u = 0; P.c = 0; } setCur(); }
    if (had && (screen === 'session' || screen === 'review') && !ui.flash) return; // do not interrupt a recitation for a note or approval
    draw();
  }, () => msgPage('تعذّر الاتصال', 'تأكد من الاتصال بالإنترنت ثم أعد فتح الصفحة.'));
})();
