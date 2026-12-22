import { $, esc, AR, today, addDays, ago, mins, uid, loadQuran, Q, sname, wordsOf, KIND, SCOPE, NEEDN, DEF_FL, S, METHODS, REVIEW_SRC, RECITERS, stepsToDoc, stepsFromDoc, plan, unitTitle, IC, installCard, SURAH_ORDER, times, wardKey, stepsPlain, estSec, aboutMin, dsOf, dsKey, dsFromKey, DS_OPTS, dsText, stopLabel } from './core.js';
import * as D from './data.js';

const app = $('#app');
let me = null, list = [], states = {}, unsub = {}, ui = {}, view = 'home', sel = null;
const studentUrl = id => new URL('./?id=' + id, location.href).href;
const SAMPLE = { s: 78, f: 1, t: 5 }; // a 5-ayah sample ward (An-Naba 1–5) for previews and time estimates

/* ---------- levels: the first question when adding a student ---------- */
// Each level only pre-selects one of the four sourced methods plus teacher options; nothing here is a new method.
const LEVELS = {
  none: { t: 'لا يقرأ من المصحف', d: 'صغير أو لا يعرف القراءة. يحفظ بالسماع والترديد خلف القارئ (التلقين).', p: 'talqeen', lf: 0, rec: 'husary_m', ic: 'h', rc: ['talqeen'] },
  weak: { t: 'يقرأ بضعف', d: 'يتعثّر أو يخطئ في القراءة. يسمع كل آية من القارئ قبل أن يقرأها، حتى لا يحفظها خطأ.', p: 'm6446', lf: 1, ic: 'p', rc: ['m6446', 'talqeen'] },
  good: { t: 'يقرأ جيدًا', d: 'يقرأ من المصحف بلا تعثّر. يحفظ بالتكرار نظرًا ثم غيبًا ثم يربط.', p: 'm6446', lf: 0, ic: 'l', rc: ['m6446', 'takrar', 'qasim'] }
};

/* ---------- small pieces ---------- */
const flowHTML = s => s.map(([k, n, sc, N]) => `<span>${KIND[k].t} ${times(n)}، ${SCOPE[sc]}${NEEDN[sc] ? ' (' + AR(N || 4) + ')' : ''}</span>`).join('<b aria-hidden="true">←</b>');
const wardTxt = w => w ? `سورة ${esc(sname(w.s))} ${AR(w.f)}–${AR(w.t)}` : '';
function wardPct(st) { if (!st?.ward) return 0; if (st.fin) return 100; return Math.round(100 * (st.cur?.u || 0) / Math.max(1, st.cur?.total || 1)); }
function dueCount(stu, st) {
  if (!st?.done?.length) return { due: 0, doneToday: 0 };
  const t = today(), sq = stu.rv?.sq ?? 7, mz = stu.rv?.mz ?? 1;
  const sabqi = st.done.filter(d => d.at > addDays(t, -sq) && d.at < t);
  const old = st.done.filter(d => d.at <= addDays(t, -sq));
  const due = sabqi.filter(d => d.last < t).length + Math.max(0, Math.min(old.filter(d => d.last < t).length, mz - old.filter(d => d.last === t).length));
  return { due, doneToday: st.done.filter(d => d.last === t && d.at < t).length };
}
const worked = st => { const L = st?.log?.[today()]; return !!(L && (L.sec || L.steps || L.errs || L.rev)); };
const daysAway = st => st?.last ? Math.floor((Date.now() - st.last) / 86400000) : 0;
const isApproved = (s, w) => !!(w && s.ap?.[wardKey(w)]);
function group(s, st) {
  if (st?.fin && st.ward && !isApproved(s, st.ward)) return 'wait';
  if (!st?.last) return 'new';
  if (daysAway(st) >= 2) return 'away';
  if (!st.ward) return 'noward';
  return worked(st) ? 'today' : 'notyet';
}
function statusBadge(s, st) {
  const g = group(s, st);
  return { wait: '<span class="badge gold">ينتظر التسميع</span>', new: '<span class="badge">لم يفتح رابطه</span>', away: `<span class="badge warn">غائب ${AR(daysAway(st))} أيام</span>`, noward: '<span class="badge">لم يختر وردًا</span>', today: '<span class="badge good">حفظ اليوم</span>', notyet: '<span class="badge">لم يحفظ اليوم</span>' }[g];
}
const wa = text => 'https://wa.me/?text=' + encodeURIComponent(text);
const linkMsg = s => `السلام عليكم، هذا رابط ${s.n} في «معين الحفظ»:\n${studentUrl(s.id)}\nافتحه، واختر وردك، واتبع الخطوات خطوة خطوة. ويمكن تثبيته على الشاشة الرئيسية ليفتح كتطبيق.`;
const remindMsg = (s, st) => `السلام عليكم يا ${s.n}، لا تنسَ وردك اليوم${st?.ward && !st.fin ? ` (سورة ${sname(st.ward.s)} ${st.ward.f}–${st.ward.t})` : ''} في «معين الحفظ»:\n${studentUrl(s.id)}`;
async function saveStu(s, patch) {
  const { id, isNew, ...rest } = s;
  const doc = JSON.parse(JSON.stringify({ ...rest, ...patch }));
  if (doc.sv == null) doc.sv = rest.updated || Date.now(); // keep the steps version so the student's page does not think steps changed
  await D.saveStudent(id, doc);
}

/* ---------- views ---------- */
function header() {
  return `<header class="appbar"><div class="brand">${IC.logo}<div><h1>معين الحفظ</h1><p>صفحة المعلم${me?.displayName ? ': ' + esc(me.displayName) : ''}</p></div></div><button id="out">تسجيل الخروج</button></header>
  ${D.mode === 'demo' ? '<div class="banner">وضع تجريبي: البيانات محفوظة في هذا المتصفح فقط حتى يُربط التطبيق بقاعدة البيانات.</div>' : ''}`;
}
function rowHTML(s) {
  const st = states[s.id], g = group(s, st), L = st?.log?.[today()];
  let line = '', acts = '';
  if (g === 'wait') { line = `أتمّ ${wardTxt(st.ward)} ${ago(st.last)}`; acts = `<button class="mini ok" data-ap="${s.id}">${IC.check}سُمّع واعتمدته</button><button class="mini${ui.rd === s.id ? ' warn' : ''}" data-rd="${s.id}">${ui.rd === s.id ? 'اضغط للتأكيد: يعيده' : 'يعيده'}</button>`; }
  else if (g === 'new') { line = 'لم يفتح رابطه بعد'; acts = `<a class="mini wa" href="${wa(linkMsg(s))}" target="_blank" rel="noopener">${IC.wa}أرسل رابطه</a>`; }
  else if (g === 'away') { line = `آخر دخول ${ago(st.last)}${st.ward ? '، ' + wardTxt(st.ward) : ''}`; acts = `<a class="mini wa" href="${wa(remindMsg(s, st))}" target="_blank" rel="noopener">${IC.wa}ذكّره</a>`; }
  else if (g === 'noward') { line = 'فتح رابطه ولم يختر وردًا بعد'; acts = `<button class="mini" data-open="${s.id}">حدّد له وردًا</button>`; }
  else {
    const fin = st.fin && isApproved(s, st.ward);
    line = fin ? `اعتمدت تسميعه، ولم يبدأ وردًا جديدًا` : `${wardTxt(st.ward)}: ${st.cur ? `الخطوة ${AR((st.cur.u || 0) + 1)} من ${AR(st.cur.total)}، الآية ${AR(st.cur.a)}` : 'لم يبدأ'}`;
    if (g === 'today') line += `<br>اليوم ${mins(L?.sec || 0)}، ${AR(L?.steps || 0)} خطوة، ${AR(L?.errs || 0)} خطأ`;
    else acts = `<a class="mini wa" href="${wa(remindMsg(s, st))}" target="_blank" rel="noopener">${IC.wa}ذكّره</a>`;
  }
  const dc = dueCount(s, st).due;
  return `<div class="srow g-${g}"><button class="srow-main" data-open="${s.id}"><span class="av">${esc([...s.n][0] || '')}</span><span class="grow"><b>${esc(s.n)}</b><span class="note">${line}${dc ? ` <span class="due">، ${AR(dc)} مراجعة مستحقة</span>` : ''}</span></span>${!st?.ward || g === 'wait' ? '' : `<span class="ring" style="--p:${wardPct(st)}" aria-label="${AR(wardPct(st))}٪ من الورد">${AR(wardPct(st))}٪</span>`}${IC.chev}</button>${acts ? `<div class="srow-act">${acts}</div>` : ''}</div>`;
}
function vHome() {
  const G = { wait: [], att: [], notyet: [], today: [] };
  for (const s of [...list].sort((a, b) => (states[b.id]?.last || 0) - (states[a.id]?.last || 0))) { const g = group(s, states[s.id]); (g === 'new' || g === 'away' || g === 'noward' ? G.att : G[g]).push(s); }
  const sec = (k, t, p) => G[k].length ? `<section class="grp grp-${k}"><h3>${t} <span class="cnt-b">${AR(G[k].length)}</span></h3>${p ? `<p class="note">${p}</p>` : ''}<div class="rows">${G[k].map(rowHTML).join('')}</div></section>` : '';
  return header() + `
  <section class="dash"><div class="dash-h"><div><h2>حلقتك اليوم</h2>${list.length ? `<p class="note">${AR(list.filter(x => worked(states[x.id])).length)} من ${AR(list.length)} حفظوا اليوم${G.wait.length ? `، و${AR(G.wait.length)} ينتظرون أن يسمّعوا لك` : ''}.</p>` : ''}</div><button class="go" id="new">${IC.plus}طالب جديد</button></div></section>
  ${list.length ? `<div class="groups">
  ${sec('wait', 'ينتظرون أن يسمّعوا لك', 'أتمّوا وردهم في التطبيق. استمع لهم في الحلقة، ثم اعتمد التسميع أو اطلب منهم إعادته.')}
  ${sec('att', 'يحتاجون متابعة', '')}
  ${sec('notyet', 'لم يحفظوا اليوم بعد', '')}
  ${sec('today', 'حفظوا اليوم', '')}</div>` : `<div class="card onboard"><h3>ابدأ في ثلاث خطوات</h3><ol class="howto"><li><b>أضف طالبًا</b><span>اكتب اسمه واختر مستواه في القراءة، فنقترح لك طريقة الحفظ المناسبة.</span></li><li><b>أرسل له رابطه بالواتساب</b><span>لكل طالب رابط خاص بلا حساب ولا كلمة مرور.</span></li><li><b>تابعه من هنا</b><span>ترى من حفظ اليوم، ومن أتمّ ورده وينتظر أن يسمّع لك، ومن غاب.</span></li></ol><button class="go" id="new2">${IC.plus}أضف أول طالب</button></div>`}
  ${halaqaStopsCard()}
  ${installCard()}
  <details class="card guide"><summary>دليل: أنواع الخطوات والمراجعة</summary><div class="kinds">${Object.entries(KIND).map(([k, K]) => `<div>${IC[k]}<div><b>${K.t}</b><span class="note">${K.d}</span></div></div>`).join('')}</div>
  <p class="note" style="margin-top:14px">«السبق» هو الورد الجديد، و«السبقي» ما حُفظ في الأيام الأخيرة ويُراجع كل يوم، و«المنزل» المحفوظ القديم يُراجع بالتناوب. المصدر: ${REVIEW_SRC.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</p></details>`;
}
function statusCard(s, st) {
  const g = group(s, st); let h = '', acts = '';
  if (g === 'wait') { h = `أتمّ ${wardTxt(st.ward)} ${ago(st.last)}، وينتظر أن يسمّعه لك.`; acts = `<button class="go green" data-ap="${s.id}">${IC.check}سمّعه لي، اعتمد</button><button class="go red" data-rd="${s.id}">${ui.rd === s.id ? 'اضغط للتأكيد: يعيد حفظه من أوله' : 'لم يتقنه، يعيده'}</button>`; }
  else if (g === 'new') { h = 'لم يفتح رابطه بعد. أرسله له أو لوليّ أمره.'; }
  else if (g === 'noward') h = 'فتح رابطه ولم يختر وردًا بعد. يمكنك أن تحدّد له وردًا بالأسفل فيظهر له ليبدأ بضغطة.';
  else if (st.fin) h = `سمّع لك ${wardTxt(st.ward)} واعتمدته. ينتظر أن يبدأ وردًا جديدًا.`;
  else h = `يحفظ ${wardTxt(st.ward)}: الخطوة ${AR((st.cur?.u || 0) + 1)} من ${AR(st.cur?.total || 0)} (${esc(st.cur?.title || '')}، الآية ${AR(st.cur?.a || st.ward.f)}). آخر دخول ${ago(st.last)}.`;
  return `<div class="card status s-${g}"><p class="lead-p">${h}</p>${st?.ward && !st.fin ? `<div class="prog"><i style="width:${wardPct(st)}%"></i></div>` : ''}${acts ? `<div class="row two-act">${acts}</div>` : ''}</div>`;
}
function wardPicker(pre, w) {
  w = w || { s: 78, f: 1, t: 5 };
  return `<div class="grid3"><div><label for="${pre}-s">السورة</label><select id="${pre}-s">${SURAH_ORDER.map(i => `<option value="${i}"${i === w.s ? ' selected' : ''}>${AR(i)}. ${esc(Q[i - 1].n)}</option>`).join('')}</select></div>
  <div><label for="${pre}-f">من الآية</label><input id="${pre}-f" type="number" min="1" inputmode="numeric" value="${w.f}"></div><div><label for="${pre}-t">إلى الآية</label><input id="${pre}-t" type="number" min="1" inputmode="numeric" value="${w.t}"></div></div>`;
}
function errAyatHTML(st) {
  const errA = Object.entries(st.errAyat || {}).sort((a, b) => b[1] - a[1]).slice(0, 6), EW = st.errW || {};
  if (!errA.length) return '<p class="note">لا أخطاء مسجّلة.</p>';
  return errA.map(([k, n]) => {
    const [su, a] = k.split(':').map(Number); if (!Q[su - 1]?.v[a - 1]) return '';
    const marked = wordsOf(su, a).map((w, i) => EW[`${su}:${a}:${i}`] ? `<mark title="${AR(EW[`${su}:${a}:${i}`])}">${esc(w)}</mark>` : esc(w)).join(' ');
    return `<div class="erra"><div class="kv"><span>سورة ${esc(sname(su))}، الآية ${AR(a)}</span><b>${AR(n)} خطأ</b></div><p class="qline">${marked}</p></div>`;
  }).join('') + (Object.keys(EW).length ? '<p class="note">المظلّل: الكلمات التي حدّدها الطالب موضعًا لخطئه.</p>' : '');
}
/* ---------- how sessions end: from the daily log the student's page keeps ---------- */
// A day counts when a daily session was started (dz). Complete = reached the finish line (ln); otherwise left, with where (lu).
function doseDays(st, n = 14) {
  const t = today(), out = [];
  for (let i = 0; i < n; i++) { const d = addDays(t, -i), L = st?.log?.[d]; if (L?.dz) out.push({ d, ln: !!L.ln, lt: !!L.lt && !L.ln, lu: L.lu, sec: L.sec || 0, rs: L.rs || 0, today: i === 0 }); }
  return out;
}
function sessionStats(s, st) {
  // today still open unless finished; a hard-day short session counts neither as complete nor as left
  const D0 = doseDays(st), closed = D0.filter(x => !x.lt && (x.ln || !x.today));
  const done = closed.filter(x => x.ln).length, left = closed.filter(x => !x.ln);
  const stops = {}; for (const x of left) { const k = x.lu ? stopLabel({ k: x.lu.k, sc: x.lu.sc }) : 'لم يُعرف'; stops[k] = (stops[k] || 0) + 1; }
  const avg = D0.length ? Math.round(D0.reduce((a, x) => a + x.sec, 0) / D0.length / 60) : 0;
  const rzA = Object.entries(st?.rzA || {}).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const light7 = D0.filter(x => x.lt && x.d >= addDays(today(), -6)).length;
  return { days: D0, closed: closed.length, done, left, stops: Object.entries(stops).sort((a, b) => b[1] - a[1]), avg, rzA, light7 };
}
function sessionAdvice(s, st, S0) {
  const ds = dsOf(s), dmin = ds.m === 't' ? ds.n : 0, top = S0.stops[0], rz = S0.rzA[0];
  const lastLeft = S0.left[0]?.lu;
  if (S0.left.length >= 2 && top && top[1] >= 2) return { t: `يتوقف غالبًا عند: ${top[0]}. جرّب مقدار جلسة أصغر، أو اسمع منه هذا الموضع في الحلقة.`,
    st: `يا ${s.n}، لاحظت أن ${top[0].replace('ربط: ', 'ربط ')} أتعبك، وهذا موضع صعب على الجميع. سأسمعه منك في الحلقة ونثبّته معًا بإذن الله.`,
    pa: `السلام عليكم، ${s.n} مجتهد، ويحتاج مساعدة في ${top[0]}${lastLeft?.a ? ` (سورة ${st.ward ? sname(st.ward.s) : ''})` : ''}. لو سمعتموه منه مرة قبل النوم فهذا يعينه كثيرًا. جزاكم الله خيرًا.` };
  if (rz && rz[1] >= 4) { const [su, a] = rz[0].split(':').map(Number); return { t: `يرجع عدّه إلى الصفر كثيرًا في سورة ${sname(su)}، الآية ${AR(a)} (${AR(rz[1])} مرات). جرّب أن يسمعها من القارئ قبل أن يبدأ بها، أو سمّعه إياها في الحلقة.`,
    st: `يا ${s.n}، الآية ${a} من سورة ${sname(su)} تحتاج صبرًا، وكل محاولة لك فيها أجر. جرّب أن تسمعها من القارئ قبل أن تبدأ.`,
    pa: `السلام عليكم، ${s.n} يحاول كثيرًا في الآية ${a} من سورة ${sname(su)}. لو كنتم مستمعين له فيها فهذا يعينه كثيرًا.` }; }
  if (S0.light7 > 2) return { t: `اختار «يومي صعب» ${AR(S0.light7)} مرات هذا الأسبوع. قد يكون عنده ما يشغله، فاسأله بلطف.`, st: `يا ${s.n}، جزاك الله خيرًا على أنك لم تترك حفظك في الأيام الصعبة. هل هناك ما يشغلك؟`, pa: `السلام عليكم، ${s.n} حافظ على حفظه هذا الأسبوع رغم أيام صعبة. هل هناك ما يمكن أن نساعده فيه؟` };
  if (dmin && S0.avg > dmin * 1.5) return { t: `جلسته أطول بكثير من المقدار الذي حدّدته (${AR(S0.avg)} دقيقة مقابل ${AR(dmin)}). فكّر في تصغير مقدار جلسته.`, st: `أحسنت على اجتهادك يا ${s.n}. خففت لك جلسة اليوم لتنتهي في وقت أقصر.`, pa: '' };
  if (S0.closed >= 5 && S0.done / S0.closed < .5) return { t: 'يبدأ جلسته ولا يكملها في أكثر الأيام. اسأله بلطف قبل أي تعديل.', st: `يا ${s.n}، هل الجلسة طويلة عليك؟ أخبرني لنضبطها لك.`, pa: `السلام عليكم، ${s.n} يبدأ جلسته ولا يكملها أحيانًا. هل هناك وقت أنسب له في البيت؟` };
  return null;
}
function sessionsCard(s, st) {
  const S0 = sessionStats(s, st);
  if (!S0.days.length) return `<div class="card"><h3>جلساته اليومية</h3><p class="note">لم يبدأ جلسة يومية بعد. مقدار جلسته: ${esc(dsText(dsOf(s)))}.</p></div>`;
  const adv = sessionAdvice(s, st, S0);
  const bar = S0.days.slice().reverse().map(x => `<i class="${x.ln ? 'ok' : x.lt ? 'lt' : x.today ? 'open' : 'no'}" title="${x.d}: ${x.ln ? 'بلغ خط النهاية' : x.lt ? 'جلسة قصيرة (يوم صعب)' : x.today ? 'جارية' : 'توقف قبل النهاية'}"></i>`).join('');
  return `<div class="card"><h3>جلساته اليومية</h3>
  <div class="kv"><span>بلغ خط النهاية</span><b>${S0.closed ? `${AR(S0.done)} من ${AR(S0.closed)} ${S0.closed === 1 ? 'يوم' : 'أيام'}` : 'لا أيام مكتملة بعد'}</b></div><div class="dbar" aria-hidden="true">${bar}</div>
  ${S0.light7 ? `<div class="kv"><span>جلسات «يومي صعب» هذا الأسبوع</span><b>${AR(S0.light7)}</b></div>` : ''}
  <div class="kv"><span>متوسط جلسته</span><b>${S0.avg ? AR(S0.avg) + ' دقيقة' : 'أقل من دقيقة'}${dsOf(s).m === 't' ? ` (المقدار ${AR(dsOf(s).n)})` : ''}</b></div>
  ${S0.stops.length ? `<p class="note" style="margin:10px 0 4px">أين توقف حين لم يكمل:</p>${S0.stops.slice(0, 3).map(([k, n]) => `<div class="kv"><span>${esc(k)}</span><b>${AR(n)} ${n === 1 ? 'مرة' : 'مرات'}</b></div>`).join('')}` : ''}
  ${S0.rzA.length ? `<p class="note" style="margin:10px 0 4px">رجوع العدّ إلى الصفر:</p>${S0.rzA.map(([k, n]) => { const [su, a] = k.split(':').map(Number); return `<div class="kv"><span>${esc(sname(su))}، الآية ${AR(a)}</span><b>${AR(n)}</b></div>`; }).join('')}` : ''}
  ${adv ? `<div class="advice"><p><b>اقتراح:</b> ${esc(adv.t)}</p><div class="row">${adv.st ? `<a class="btn-soft" href="${wa(adv.st)}" target="_blank" rel="noopener">${IC.wa}رسالة له</a>` : ''}${adv.pa ? `<a class="btn-soft" href="${wa(adv.pa)}" target="_blank" rel="noopener">${IC.wa}رسالة لوليّ أمره</a>` : ''}</div><p class="note">راجع الرسالة وعدّلها قبل الإرسال.</p></div>` : ''}</div>`;
}
function halaqaStopsCard() {
  let done = 0, closed = 0; const stops = {}, longS = [];
  for (const s of list) {
    const S0 = sessionStats(s, states[s.id]); const wk = S0.days.filter(x => x.d >= addDays(today(), -6) && (x.ln || !x.today));
    closed += wk.length; done += wk.filter(x => x.ln).length;
    for (const x of wk) if (!x.ln) { const k = x.lu ? stopLabel({ k: x.lu.k, sc: x.lu.sc }) : 'لم يُعرف'; stops[k] = (stops[k] || 0) + 1; }
    const ds = dsOf(s); if (ds.m === 't' && S0.days.length >= 2 && S0.avg > ds.n * 1.5) longS.push(s.n);
  }
  if (!closed) return '';
  const top = Object.entries(stops).sort((a, b) => b[1] - a[1]).slice(0, 4), mx = Math.max(1, ...top.map(x => x[1]));
  return `<div class="card stopsc"><h3>أين يتوقف طلابك (آخر ٧ أيام)</h3>
  <div class="kv"><span>جلسات بلغت خط النهاية</span><b>${AR(Math.round(100 * done / closed))}٪ (${AR(done)} من ${AR(closed)})</b></div>
  ${top.length ? `<p class="note" style="margin:10px 0 6px">أكثر الخطوات التي تُترك الجلسة عندها:</p>${top.map(([k, n]) => `<div class="hbar"><span>${esc(k)}</span><i style="width:${Math.round(100 * n / mx)}%"></i><b>${AR(n)}</b></div>`).join('')}` : ''}
  ${longS.length ? `<p class="note" style="margin-top:10px">جلساتهم أطول بكثير من المقدار المحدد: ${longS.map(esc).join('، ')}.</p>` : ''}</div>`;
}
async function vStudent() {
  const s = list.find(x => x.id === sel); if (!s) { view = 'home'; return vHome(); }
  const st = states[s.id] || {}, t = today(), steps = stepsFromDoc(s.s);
  let days = ''; const mx = Math.max(60, ...Array.from({ length: 14 }, (_, i) => st.log?.[addDays(t, i - 13)]?.sec || 0));
  for (let i = 0; i < 14; i++) { const d = addDays(t, i - 13), sec = st.log?.[d]?.sec || 0; days += `<div class="${sec ? '' : 'z'}" title="${d}: ${mins(sec)}"><i style="height:${Math.max(2, 100 * sec / mx)}%"></i>${AR(+d.slice(8))}</div>`; }
  const sesHTML = ui.ses === undefined ? '<p class="note">جارٍ تحميل الجلسات…</p>' : ui.ses.length ? `<div class="scroll"><table class="rtable"><thead><tr><th>التاريخ</th><th>المدة</th><th>الورد</th><th>خطوات</th><th>تكرار</th><th>أخطاء</th><th>مراجعة</th><th>كيف انتهت</th></tr></thead><tbody>${ui.ses.map(x => `<tr><td class="lead">${new Date(x.start).toLocaleString('ar', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td><td data-l="المدة">${mins(x.sec || 0)}</td><td data-l="الورد">${x.ward ? esc(sname(x.ward.s)) + ' ' + AR(x.ward.f) + '–' + AR(x.ward.t) : '—'}${x.fin ? ' (أتمّه)' : ''}</td><td data-l="خطوات">${AR(x.steps || 0)}</td><td data-l="تكرار">${AR(x.reps || 0)}</td><td data-l="أخطاء">${AR(x.errs || 0)}</td><td data-l="مراجعة">${(x.rev || []).map(r => (r.ok ? 'أتقن ' : 'تعثّر ') + esc(sname(r.s)) + ' ' + AR(r.f) + '–' + AR(r.t)).join('، ') || '—'}</td><td data-l="كيف انتهت">${x.kind === 'mini' ? 'جلسة قصيرة (يوم صعب)' : x.end === 'line' ? 'بلغ خط النهاية' : x.lastU ? 'توقف عند ' + esc(stopLabel(x.lastU)) : '—'}${x.rescue?.stop ? '، أنهاها بعد محاولات' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">لا جلسات بعد.</p>';
  const url = studentUrl(s.id), canShare = !!navigator.share;
  return header() + `
  <div class="top"><span class="av lg">${esc([...s.n][0] || '')}</span><h2 class="ttl">${esc(s.n)}</h2>${statusBadge(s, st)}<button class="x" id="back" aria-label="رجوع">${IC.close}</button></div>
  ${ui.justCreated ? `<div class="card created pop"><h3>${IC.check}أُنشئت صفحة ${esc(s.n)}. أرسل له رابطه الآن</h3><p class="note">يفتحه على جواله بلا حساب، ويختار ورده، ثم يتبع الخطوات التي اخترتها.</p></div>` : ''}
  ${statusCard(s, st)}
  <div class="card linkcard"><h3>رابط الطالب</h3><div class="linkbox">${esc(url)}</div>
  <div class="row"><a class="go wa" href="${wa(linkMsg(s))}" target="_blank" rel="noopener">${IC.wa}أرسله بالواتساب</a>${canShare ? `<button class="go blue" id="shareB">${IC.share}مشاركة</button>` : ''}<button class="btn-soft" id="copy">${IC.copy}انسخ</button>${st.last ? `<a class="btn-soft" href="${wa(remindMsg(s, st))}" target="_blank" rel="noopener">${IC.wa}تذكير</a>` : ''}<a class="link" href="${esc(url)}" target="_blank" rel="noopener">افتح صفحته</a></div><p class="note" id="copied" role="status"></p></div>
  <div class="dgrid">
  <div class="card"><h3>الورد القادم المقرّر</h3><p class="note">يظهر للطالب اقتراحًا يبدأ به بضغطة واحدة، ويبقى له أن يختار غيره.</p>${s.tw ? `<p class="lead-p" style="margin-top:8px">المقرّر الآن: <b>${wardTxt(s.tw)}</b></p>` : ''}
   ${wardPicker('tw', s.tw)}<p class="note err" id="tw-err"></p><div class="row"><button class="btn-pri" id="twB">حدّد الورد</button>${s.tw ? '<button class="link" id="twX">إلغاء التحديد</button>' : ''}</div><p class="note" id="tw-ok" role="status"></p></div>
  <div class="card"><h3>رسالة تظهر للطالب</h3><p class="note">تظهر في أعلى صفحته، مثل: «أحسنت في تسميع اليوم» أو «ركّز على الآية ٣».</p>
   <label for="nt-t" class="sr">نص الرسالة</label><textarea id="nt-t" maxlength="200" rows="2">${esc(s.nt?.t || '')}</textarea><div class="row"><button class="btn-pri" id="ntB">أرسل الرسالة</button>${s.nt?.t ? '<button class="link" id="ntX">احذفها</button>' : ''}</div><p class="note" id="nt-ok" role="status"></p></div>
  </div>
  <div class="figs"><div class="f3"><b>${mins(st.log?.[t]?.sec || 0)}</b><span>اليوم</span></div><div class="f1"><b>${AR(wardPct(st))}٪</b><span>من الورد الحالي</span></div><div class="f2"><b>${AR((st.done || []).length)}</b><span>وردًا أتمّها</span></div><div class="f4"><b>${AR(st.errs || 0)}</b><span>خطأ منذ البداية</span></div><div class="f5"><b>${AR(st.stars || 0)}</b><span>نجمة</span></div></div>
  <div class="dgrid">
  ${sessionsCard(s, st)}
  <div class="card"><h3>أكثر الآيات تعثّرًا</h3>${errAyatHTML(st)}</div>
  <div class="card"><h3>دقائق الحفظ في آخر ١٤ يومًا</h3><div class="days">${days}</div><p class="note">الطريقة: ${esc(METHODS[s.p]?.t || 'خاصة')}، القارئ: ${esc((RECITERS[s.rec] || RECITERS.husary_m).t)}</p></div>
  <div class="card wide2"><h3>المحفوظ والمراجعة</h3>${(st.done || []).length ? `<div class="scroll"><table class="rtable"><thead><tr><th>الورد</th><th>أتمّه في</th><th>آخر مراجعة</th><th>التسميع للمعلم</th></tr></thead><tbody>${st.done.slice().reverse().map(d => `<tr><td class="lead">${wardTxt(d)}</td><td data-l="أتمّه في">${d.at}</td><td data-l="آخر مراجعة">${d.last}</td><td data-l="التسميع للمعلم">${isApproved(s, d) ? `<span class="okt">${IC.check}اعتمدته</span>` : `<button class="mini ok" data-apk="${wardKey(d)}">اعتمد</button>`}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">لم يتمّ وردًا بعد.</p>'}</div>
  <div class="card wide2"><h3>الجلسات</h3>${sesHTML}</div>
  <div class="card wide2"><h3>خطواته الحالية</h3><ul class="plain t">${stepsPlain(steps).map(x => `<li>${IC[x.k]}<span>${x.text}: ${x.where}</span></li>`).join('')}</ul>
   ${s.lf ? '<p class="note">ويسمع كل آية من القارئ قبل أول قراءة لها (خيار منك).</p>' : ''}${s.ga ? '<p class="note">ولا ينتقل إلى ورد جديد حتى تعتمد تسميعه (خيار منك).</p>' : ''}
   <div class="row"><button class="go blue" id="edit">عدّل خطواته</button>${st.ward && !st.fin ? `<button id="resetW" class="btn-soft${ui.reset ? ' warn' : ''}">${ui.reset ? 'اضغط مرة أخرى: يبدأ الورد الحالي من أوله' : 'أعد الورد الحالي من أوله'}</button>` : ''}</div></div></div>`;
}
function stepCard(st, i, len) {
  const [k, n, sc, N, fl] = st, K = KIND[k];
  const cb = (bit, label) => `<label class="cb"><input type="checkbox" data-fb="${i}:${bit}"${fl & bit ? ' checked' : ''}> ${label}</label>`;
  let opts = '';
  if (K.rec || K.quiz) opts += cb(1, 'متتالية بلا خطأ (الخطأ يعيد العدّ)');
  if (K.rec) opts += cb(2, k === 'f' ? 'يسمح بعرض النص' : 'يسمح بزر «ساعدني بكلمة»');
  if (K.rec) opts += cb(8, 'عند الخطأ: اعرض النص وأسمعه القارئ');
  if (k === 'r') opts += cb(4, 'وقت أطول للترديد');
  if (k === 'p') opts += cb(16, 'إضاءة أبطأ');
  return `<div class="step">
   <div class="stephead">${IC[k]}<b>الخطوة ${AR(i + 1)}<small>${K.t}</small></b>
    <span class="mv"><button type="button" data-up="${i}" aria-label="إلى الأعلى"${i ? '' : ' disabled'}>${IC.up}</button><button type="button" data-dn="${i}" aria-label="إلى الأسفل"${i < len - 1 ? '' : ' disabled'}>${IC.dn}</button><button type="button" data-sd="${i}" aria-label="حذف الخطوة" class="del">${IC.trash}</button></span></div>
   <div class="stepgrid">
    <div><label for="k${i}">النوع</label><select id="k${i}" data-f="k" data-i="${i}">${Object.entries(KIND).map(([kk, KK]) => `<option value="${kk}"${kk === k ? ' selected' : ''}>${KK.t}</option>`).join('')}</select></div>
    <div><label for="n${i}">${k === 'f' ? 'مرات الدورة الكاملة' : 'عدد المرات'}</label><input id="n${i}" data-f="n" data-i="${i}" type="number" min="1" max="50" value="${n}"></div>
    <div><label for="sc${i}">تُطبَّق على</label><select id="sc${i}" data-f="sc" data-i="${i}">${Object.entries(SCOPE).map(([s, l]) => `<option value="${s}"${s === sc ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    ${NEEDN[sc] ? `<div><label for="N${i}">عدد الآيات</label><input id="N${i}" data-f="N" data-i="${i}" type="number" min="2" max="20" value="${N || 4}"></div>` : ''}
   </div>
   <p class="note kd">${K.d}${K.multi ? ' (تُتخطّى إذا كان الورد آية واحدة)' : ''}</p>
   ${opts ? `<div class="cbs">${opts}</div>` : ''}</div>`;
}
// what the student will see, in his words: the first units of a 3-ayah ward
function studentPreview(s) {
  const w = { s: 78, f: 1, t: 3 }, L = plan(s.s, w), n = 9;
  return `<div class="phone"><div class="phone-h"><b>ورد تجريبي من ٣ آيات</b><span>${IC.clock}${aboutMin(estSec(L, w.s))}</span></div><ol>${s.lf ? '<li class="gate">قبل كل آية جديدة: يسمعها من القارئ</li>' : ''}${L.slice(0, n).map(u => `<li>${IC[u.f !== u.t && KIND[u.k].rec ? 'k' : u.k]}<span><b>${u.f === u.t ? 'الآية ' + AR(u.f) : 'الآيات ' + AR(u.f) + '–' + AR(u.t)}</b>${esc(unitTitle(u))}، ${times(u.n)}</span></li>`).join('')}</ol>${L.length > n ? `<p class="note">… ثم ${AR(L.length - n)} خطوة أخرى. المجموع ${AR(L.length)} خطوة.</p>` : ''}</div>`;
}
function methodCard(k, m, s, rc) {
  const est = aboutMin(estSec(plan(m.s, SAMPLE), SAMPLE.s));
  return `<label class="mcard"><input type="radio" name="meth" value="${k}"${k === s.p ? ' checked' : ''}><span class="mc-h"><b>${m.t}</b>${rc ? '<span class="badge good">مقترحة لمستواه</span>' : ''}</span>
  <ul class="plain">${stepsPlain(m.s).map(x => `<li>${IC[x.k]}<span>${x.text}: ${x.where}</span></li>`).join('')}</ul>
  <span class="note mc-t">${IC.clock}خمس آيات: ${est} تقريبًا</span>
  <span class="src">المصدر: ${m.src.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join('، ')}</span></label>`;
}
function vEdit() {
  const s = ui.ed, M = METHODS[s.p], lv = LEVELS[s.lv], rcs = lv?.rc || [];
  const order = Object.keys(METHODS).sort((a, b) => (rcs.includes(b) ? 1 : 0) - (rcs.includes(a) ? 1 : 0));
  return header() + `<div class="top"><h2 class="ttl">${s.isNew ? 'طالب جديد' : 'تعديل ' + esc(s.n)}</h2><button class="x" id="back" aria-label="رجوع">${IC.close}</button></div>
  <form id="tf"><div class="edgrid"><div>
  <div class="card"><h3><span class="sn">١</span>اسم الطالب</h3><input id="t-n" maxlength="30" autocomplete="off" value="${esc(s.n)}" aria-label="اسم الطالب" placeholder="مثل: عبدالله"></div>
  <div class="card"><h3><span class="sn">٢</span>كيف يقرأ من المصحف؟</h3><p class="note">نقترح لك طريقة الحفظ والإعدادات المناسبة لمستواه، ويمكنك تغييرها.</p>
   <div class="levels">${Object.entries(LEVELS).map(([k, L]) => `<label class="lvl"><input type="radio" name="lv" value="${k}"${k === s.lv ? ' checked' : ''}>${IC[L.ic]}<span><b>${L.t}</b><span class="note">${L.d}</span></span></label>`).join('')}</div></div>
  <div class="card"><h3><span class="sn">٣</span>طريقة الحفظ</h3><p class="note">${s.p === 'x' ? 'عدّلت الخطوات يدويًا، فهي الآن طريقة خاصة بهذا الطالب. اختر طريقة لتبدأ منها من جديد.' : 'كل طريقة لها مصدر. اختر واحدة، وما سيفعله الطالب مكتوب تحتها.'}</p>
   <div class="methods">${order.map(k => methodCard(k, METHODS[k], s, rcs.includes(k))).join('')}</div>
   ${M ? `<p class="note gapn">${esc(M.gap)}</p>` : ''}</div>
  <div class="card"><h3><span class="sn">٤</span>خيارات المعلم</h3>
   <label class="cb big"><input type="checkbox" id="t-lf"${s.lf ? ' checked' : ''}><span><b>يسمع كل آية من القارئ قبل أن يبدأ بها</b><span class="note">لمن يقرأ بضعف، حتى لا يحفظ الآية بقراءة خاطئة. هذا خيار منك وليس جزءًا من الطريقة.</span></span></label>
   <label class="cb big"><input type="checkbox" id="t-ga"${s.ga ? ' checked' : ''}><span><b>لا ينتقل إلى ورد جديد حتى أعتمد تسميعه</b><span class="note">بعد أن يتمّ ورده يراجعه حتى يسمّعه لك في الحلقة وتعتمده من صفحتك.</span></span></label>
   <h3 class="subh">جلسة الطالب اليومية</h3>
   <label for="t-ds">مقدار جلسة اليوم</label><select id="t-ds">${DS_OPTS.map(([k, t]) => `<option value="${k}"${k === dsKey(dsOf(s)) ? ' selected' : ''}>${t}</option>`).join('')}</select>
   <p class="note">يُقسَّم الورد على أيام: كل يوم جلسة قصيرة لها خط نهاية واضح، تنتهي دائمًا عند تمام آية. ويستطيع الطالب أن يكمل بعدها إن أراد. والجلسة التي لم يكملها تبقى هي جلسة الغد، ولا تُضاف فوقها.</p>
   <label class="cb big"><input type="checkbox" id="t-rz"${s.rz !== 0 ? ' checked' : ''}><span><b>سلّم الإنقاذ عند تكرار الخطأ</b><span class="note">إذا رجع العدّ إلى الصفر مرتين في الموضع نفسه، يُعرض عليه أن يسمعها من القارئ، أو يتدرّب بأول كلمة (لا تُحسب)، أو يستريح دقيقتين. شرط الإتقان لا يتغيّر.</span></span></label>
   <label class="cb big"><input type="checkbox" id="t-hc"${s.hc ? ' checked' : ''}><span><b>يضغط «سمعتها» بعد كل مرة استماع</b><span class="note">يناسب الصغار، حتى لا تدور التلاوة وحدها وهو غائب.</span></span></label>
   <details class="ped"><summary>خيارات تمسّ طريقة الحفظ (قرارك أنت)</summary>
   <label class="cb big"><input type="checkbox" id="t-hz"${s.hz ? ' checked' : ''}><span><b>الخطأ يُرجع العدّ إلى نصفه بدل الصفر</b><span class="note">يخفّف شرط «متتالية بلا خطأ». غير مفعّل افتراضيًا، لأنه يغيّر طريقتك.</span></span></label>
   <label class="cb big"><input type="checkbox" id="t-lk"${s.lk ? ' checked' : ''}><span><b>يبدأ جلسة الغد بالربط</b><span class="note">خطوات الربط من أول الورد تُنقل إلى أول جلسة اليوم التالي بدل آخر جلسة اليوم، فيسمّع ما حفظه أمس وهو نشيط. لا تُحذف أي خطوة.</span></span></label></details>
   <label for="t-rec">القارئ</label><select id="t-rec">${Object.entries(RECITERS).map(([k, r]) => `<option value="${k}"${k === (s.rec || 'husary_m') ? ' selected' : ''}>${r.t}</option>`).join('')}</select>
   <p class="note">المصحف المعلّم أبطأ ويناسب الصغار والتلقين.</p></div>
  <details class="card adv" id="adv"${ui.adv ? ' open' : ''}><summary>تخصيص متقدم: الخطوات والمراجعة</summary>
   <p class="note" style="margin-top:10px">خطوات «كل آية» تتكرر مع كل آية جديدة، وخطوات الربط تأتي بعدها حسب ترتيبك. أي تعديل هنا يجعل الطريقة خاصة بهذا الطالب.</p>
   <div class="flow">${flowHTML(s.s)}</div>
   <div>${s.s.map((st, i) => stepCard(st, i, s.s.length)).join('')}</div>
   <div class="row addrow"><select id="addK" aria-label="نوع الخطوة الجديدة">${Object.entries(KIND).map(([k, K]) => `<option value="${k}">${K.t}</option>`).join('')}</select><button type="button" id="addStage" class="btn-pri">${IC.plus}أضف خطوة</button></div>
   <div class="row"><button type="button" id="addWhole" class="btn-soft">${IC.plus}استماع للورد كاملًا في أوله</button><button type="button" id="addWholeEnd" class="btn-soft">${IC.plus}استماع للورد كاملًا في آخره</button></div>
   <h3 style="margin-top:22px">المراجعة</h3><div class="grid2"><div><label for="t-sq">أيام السبقي</label><input id="t-sq" type="number" min="1" max="30" value="${s.rv.sq}"></div><div><label for="t-mz">أوراد من المنزل كل يوم</label><input id="t-mz" type="number" min="0" max="10" value="${s.rv.mz}"></div></div>
   <p class="note">«السبقي»: ما حفظه في هذه الأيام الأخيرة يراجعه كل يوم. «المنزل»: محفوظه القديم يراجع منه هذا العدد كل يوم بالتناوب.</p></details>
  </div><aside class="pvcol"><div class="card sticky"><h3>ما سيراه الطالب</h3><div id="pv">${studentPreview(s)}</div></div></aside></div>
  <div class="savebar"><p class="note err" id="t-err"></p>
  <div class="row"><button class="go blue" type="submit">${s.isNew ? 'احفظ وأنشئ رابطه' : 'احفظ (يصل التعديل للطالب مباشرة)'}</button>${s.isNew ? '' : `<button type="button" id="del" class="link danger">${ui.del ? 'اضغط مرة أخرى للحذف' : 'حذف الطالب'}</button>`}</div></div></form>`;
}
function vSignIn() {
  return `<div class="signin"><div class="hero"><div class="brand">${IC.logo}<div><h1>معين الحفظ</h1><p>صفحة المعلم</p></div></div></div><div class="ward"><h2>تابع حفظ طلابك من جوالك</h2>
  <ul class="plain si"><li>${IC.l}<span>ترتّب لكل طالب خطوات حفظه حسب مستواه</span></li><li>${IC.k}<span>يحفظ في البيت خطوة خطوة مع تلاوة القارئ</span></li><li>${IC.t}<span>ترى من حفظ اليوم ومن ينتظر أن يسمّع لك</span></li></ul>
  <button class="go blue" id="in">الدخول بحساب Google</button><p class="note">لا يحتاج الطلاب إلى حساب؛ يفتح كل طالب رابطه الخاص.</p><p class="note err" id="inerr" role="status"></p></div></div>`;
}

async function draw() {
  const ae = document.activeElement;
  if (me && view === 'student' && !ui.force && ae && app.contains(ae) && ae.matches('textarea,input,select')) { ui.pend = 1; return; } // do not wipe what the teacher is typing
  ui.force = 0;
  const y = scrollY;
  if (!me) app.innerHTML = vSignIn();
  else if (view === 'edit') app.innerHTML = vEdit();
  else if (view === 'student') app.innerHTML = await vStudent();
  else app.innerHTML = vHome();
  if (ui.keepScroll) { scrollTo(0, y); ui.keepScroll = false; }
}
const redrawKeep = () => { ui.keepScroll = true; ui.force = 1; draw(); };
document.addEventListener('focusout', () => { if (ui.pend) { ui.pend = 0; setTimeout(() => { if (!app.contains(document.activeElement) || !document.activeElement.matches('textarea,input,select')) { ui.keepScroll = true; draw(); } else ui.pend = 1; }, 50); } });

/* ---------- data wiring ---------- */
function watchAll() {
  D.watchMyStudents(me.uid, L => {
    list = L;
    for (const s of L) if (!unsub[s.id]) unsub[s.id] = D.watchState(s.id, st => { states[s.id] = st; if (view !== 'edit') { ui.keepScroll = true; draw(); } }) || 1;
    if (view !== 'edit') { ui.keepScroll = true; draw(); }
  }, e => { app.innerHTML = header() + `<div class="card"><p>تعذّر الاتصال بقاعدة البيانات: ${esc(e.code || e.message)}</p></div>`; });
}
async function openStudent(id, extra) { sel = id; view = 'student'; ui = { ...(extra || {}), force: 1 }; await draw(); scrollTo(0, 0); ui.ses = await D.listSessions(id).catch(() => []); if (view === 'student' && sel === id) redrawKeep(); }

/* ---------- editor helpers ---------- */
function readTop() { const s = ui.ed; if (!s || !$('#t-n')) return; s.n = $('#t-n').value.trim(); s.rec = $('#t-rec').value; s.lf = $('#t-lf').checked ? 1 : 0; s.ga = $('#t-ga').checked ? 1 : 0; s.ds = dsFromKey($('#t-ds').value); s.rz = $('#t-rz').checked ? 1 : 0; s.hc = $('#t-hc').checked ? 1 : 0; s.hz = $('#t-hz').checked ? 1 : 0; s.lk = $('#t-lk').checked ? 1 : 0; s.rv = { sq: Math.max(1, +$('#t-sq').value || 7), mz: Math.max(0, +$('#t-mz').value || 0) }; }
function markCustom() { const s = ui.ed, M = METHODS[s.p]; if (M && JSON.stringify(M.s) !== JSON.stringify(s.s)) s.p = 'x'; }
function newEd() { const M = METHODS.m6446; return { isNew: 1, id: uid(), n: '', p: 'm6446', s: M.s.map(x => [...x]), rv: { sq: 7, mz: 1 }, rec: 'husary_m', lv: '', lf: 0, ga: 0, ds: { m: 't', n: 15 }, rz: 1, hc: 0, hz: 0, lk: 0 }; }
function readWard(pre) { const s = +$(`#${pre}-s`).value, f = +$(`#${pre}-f`).value, t = +$(`#${pre}-t`).value, n = Q[s - 1].v.length; return f >= 1 && t >= f && t <= n ? { s, f, t } : (($(`#${pre}-err`) || {}).textContent = `اختر آيات بين ١ و${AR(n)}، و«إلى» لا تقل عن «من».`, null); }

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.id;
  if (id === 'in') { try { await D.signIn(); } catch (err) { $('#inerr').textContent = 'تعذّر الدخول: ' + (err.code || err.message); } return; }
  if (id === 'out') return D.signOut();
  if (id === 'new' || id === 'new2') { ui = { ed: newEd() }; view = 'edit'; draw(); return scrollTo(0, 0); }
  if (b.dataset.open) return openStudent(b.dataset.open);
  if (id === 'back') { view = view === 'edit' && !ui.ed?.isNew ? 'student' : 'home'; if (view === 'student') return openStudent(sel); ui = { force: 1 }; draw(); return scrollTo(0, 0); }
  // actions that work from the home list and the student page
  if (b.dataset.ap || b.dataset.apk) {
    const s = list.find(x => x.id === (b.dataset.ap || sel)), k = b.dataset.apk || wardKey(states[s.id]?.ward);
    b.disabled = true; await saveStu(s, { ap: { ...(s.ap || {}), [k]: Date.now() } }).catch(err => alert('تعذّر الحفظ: ' + (err.code || err.message))); ui.rd = null; return redrawKeep();
  }
  if (b.dataset.rd) {
    const s = list.find(x => x.id === b.dataset.rd), st = states[s.id];
    if (ui.rd !== s.id) { ui.rd = s.id; return redrawKeep(); }
    const ap = { ...(s.ap || {}) }; delete ap[wardKey(st.ward)];
    await saveStu(s, { ap, rs: { at: Date.now(), w: st.ward } }).catch(err => alert('تعذّر الحفظ: ' + (err.code || err.message))); ui.rd = null; return redrawKeep();
  }
  if (view === 'student') {
    const s = list.find(x => x.id === sel), st = states[s.id];
    if (id === 'copy') navigator.clipboard?.writeText(studentUrl(s.id)).then(() => $('#copied').textContent = 'نُسخ الرابط.', () => $('#copied').textContent = 'تعذّر النسخ؛ حدّد الرابط وانسخه.');
    if (id === 'shareB') navigator.share({ title: 'معين الحفظ', text: linkMsg(s).replace(studentUrl(s.id), '').trim(), url: studentUrl(s.id) }).catch(() => { });
    if (id === 'edit') { const { id: _i, ...doc } = JSON.parse(JSON.stringify(s)); ui = { ed: { ...doc, id: s.id, s: stepsFromDoc(s.s), rv: s.rv || { sq: 7, mz: 1 }, orig: JSON.stringify(stepsFromDoc(s.s)) } }; view = 'edit'; draw(); scrollTo(0, 0); }
    if (id === 'resetW') { if (!ui.reset) { ui.reset = 1; return redrawKeep(); } if (st?.ward) await saveStu(s, { rs: { at: Date.now(), w: st.ward } }); ui.reset = 0; redrawKeep(); }
    if (id === 'twB') { const w = readWard('tw'); if (!w) return; await saveStu(s, { tw: w }); ui.force = 1; await draw(); $('#tw-ok').textContent = 'حُدّد الورد، وسيظهر للطالب.'; }
    if (id === 'twX') { await saveStu(s, { tw: null }); redrawKeep(); }
    if (id === 'ntB') { const t = $('#nt-t').value.trim(); await saveStu(s, { nt: t ? { t, at: Date.now() } : null }); ui.force = 1; await draw(); if (t) $('#nt-ok').textContent = 'وصلت الرسالة إلى صفحة الطالب.'; }
    if (id === 'ntX') { await saveStu(s, { nt: null }); redrawKeep(); }
    return;
  }
  if (view === 'edit') {
    const S_ = ui.ed.s;
    if (id === 'addStage') { readTop(); const k = $('#addK').value; S_.push(S(k, KIND[k].quiz ? 2 : 3, 'a', 0, k === 'r' ? DEF_FL | 4 : DEF_FL)); markCustom(); return redrawKeep(); }
    if (id === 'addWhole' || id === 'addWholeEnd') { readTop(); const st = S('h', id === 'addWhole' ? 3 : 1, id === 'addWhole' ? 'b' : 'w'); if (id === 'addWhole') S_.unshift(st); else S_.push(st); markCustom(); return redrawKeep(); }
    if (b.dataset.sd != null) { readTop(); if (S_.length > 1) { S_.splice(+b.dataset.sd, 1); markCustom(); } return redrawKeep(); }
    if (b.dataset.up != null) { readTop(); const i = +b.dataset.up; [S_[i - 1], S_[i]] = [S_[i], S_[i - 1]]; markCustom(); return redrawKeep(); }
    if (b.dataset.dn != null) { readTop(); const i = +b.dataset.dn; [S_[i + 1], S_[i]] = [S_[i], S_[i + 1]]; markCustom(); return redrawKeep(); }
    if (id === 'del') { if (!ui.del) { ui.del = 1; return redrawKeep(); } await D.deleteStudent(ui.ed.id, me.uid); ui = { force: 1 }; view = 'home'; return draw(); }
  }
});
document.addEventListener('toggle', e => { if (e.target.id === 'adv') ui.adv = e.target.open; }, true);
document.addEventListener('change', e => {
  if (view !== 'edit') return;
  const el = e.target, s = ui.ed;
  if (el.name === 'lv') { readTop(); const L = LEVELS[el.value]; s.lv = el.value; s.p = L.p; s.s = METHODS[L.p].s.map(x => [...x]); s.lf = L.lf; if (L.rec) s.rec = L.rec; return redrawKeep(); }
  if (el.name === 'meth') { readTop(); const M = METHODS[el.value]; s.p = el.value; s.s = M.s.map(x => [...x]); return redrawKeep(); }
  if (el.dataset.f) {
    const i = +el.dataset.i, st = s.s[i], f = el.dataset.f;
    if (f === 'k') { st[0] = el.value; if (el.value === 'r') st[4] |= 4; readTop(); markCustom(); return redrawKeep(); }
    if (f === 'n') st[1] = Math.max(1, Math.min(50, +el.value || 1));
    if (f === 'sc') { st[2] = el.value; if (NEEDN[el.value] && !st[3]) st[3] = 4; readTop(); markCustom(); return redrawKeep(); }
    if (f === 'N') st[3] = Math.max(2, Math.min(20, +el.value || 4));
    markCustom();
  }
  if (el.dataset.fb) { const [i, bit] = el.dataset.fb.split(':').map(Number); s.s[i][4] = el.checked ? (s.s[i][4] | bit) : (s.s[i][4] & ~bit); markCustom(); }
  readTop();
  const fl = $('.flow'); if (fl) fl.innerHTML = flowHTML(s.s);
  const pv = $('#pv'); if (pv) pv.innerHTML = studentPreview(s);
  if (s.p === 'x') document.querySelectorAll('[name=meth]').forEach(r => r.checked = false);
});
document.addEventListener('submit', async e => {
  e.preventDefault(); if (e.target.id !== 'tf') return;
  readTop(); const s = ui.ed;
  if (!s.n) { $('#t-err').textContent = 'اكتب اسم الطالب.'; return $('#t-n').focus(); }
  const changed = s.isNew || s.orig !== JSON.stringify(s.s);
  const { isNew, orig, id, ...rest } = s;
  const doc = { ...rest, teacher: me.uid, n: s.n, p: s.p, s: stepsToDoc(s.s), rv: s.rv, rec: s.rec || 'husary_m', lv: s.lv || '', lf: s.lf ? 1 : 0, ga: s.ga ? 1 : 0, ds: dsOf(s), rz: s.rz === 0 ? 0 : 1, hc: s.hc ? 1 : 0, hz: s.hz ? 1 : 0, lk: s.lk ? 1 : 0, created: s.created || Date.now(), sv: changed ? Date.now() : (s.sv ?? s.updated ?? Date.now()) };
  try { await D.saveStudent(s.id, JSON.parse(JSON.stringify(doc))); } catch (err) { return $('#t-err').textContent = 'تعذّر الحفظ: ' + (err.code || err.message); }
  openStudent(s.id, isNew ? { justCreated: 1 } : null);
});

document.addEventListener('mueen-install', () => { if (me && view === 'home') redrawKeep(); });
/* ---------- boot ---------- */
(async () => {
  try { await Promise.all([loadQuran(), D.init()]); } catch (e) { app.innerHTML = '<p class="loading">تعذّر التحميل. تأكد من الاتصال ثم أعد فتح الصفحة.</p>'; return; }
  D.onUser(u => { me = u; list = []; states = {}; unsub = {}; view = 'home'; ui = { force: 1 }; if (u) watchAll(); draw(); });
})();
