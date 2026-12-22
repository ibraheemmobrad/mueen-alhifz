import { $, esc, AR, today, addDays, ago, mins, uid, loadQuran, Q, sname, KIND, SCOPE, NEEDN, DEF_FL, S, METHODS, REVIEW_SRC, RECITERS, stepsToDoc, stepsFromDoc, plan, IC, installCard } from './core.js';
import * as D from './data.js';

const app = $('#app');
let me = null, list = [], states = {}, unsub = {}, ui = {}, view = 'home', sel = null;
const studentUrl = id => new URL('./?id=' + id, location.href).href;

/* ---------- small pieces ---------- */
const flowHTML = s => s.map(([k, n, sc, N]) => `<span>${KIND[k].t} ×${AR(n)} · ${SCOPE[sc]}${NEEDN[sc] ? ' (' + AR(N || 4) + ')' : ''}</span>`).join('<b aria-hidden="true">←</b>');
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
function statusBadge(st) {
  if (!st?.last) return '<span class="badge">لم يبدأ بعد</span>';
  const days = Math.floor((Date.now() - st.last) / 86400000);
  if (days >= 2) return `<span class="badge warn">غائب ${AR(days)} أيام</span>`;
  if (worked(st)) return '<span class="badge good">حفظ اليوم</span>';
  return '<span class="badge">لم يحفظ اليوم</span>';
}

/* ---------- views ---------- */
function header(sub) {
  return `<header class="appbar"><div class="brand">${IC.logo}<div><h1>معين الحفظ</h1><p>صفحة المعلم${me?.displayName ? ': ' + esc(me.displayName) : ''}</p></div></div><button id="out">تسجيل الخروج</button></header>
  ${D.mode === 'demo' ? '<div class="banner">وضع تجريبي: البيانات محفوظة في هذا المتصفح فقط حتى يُربط التطبيق بقاعدة البيانات.</div>' : ''}`;
}
function vHome() {
  const t = today();
  const rows = [...list].sort((a, b) => (states[b.id]?.last || 0) - (states[a.id]?.last || 0));
  const active = rows.filter(s => worked(states[s.id])).length;
  const minsToday = rows.reduce((x, s) => x + (states[s.id]?.log?.[t]?.sec || 0), 0);
  const absent = rows.filter(s => { const l = states[s.id]?.last; return !l || Date.now() - l > 2 * 86400000; }).length;
  return header() + `
  <section class="dash"><div class="dash-h"><h2>طلابك</h2><button class="go" id="new">${IC.plus}طالب جديد</button></div>
  <div class="figs"><div class="f1"><b>${AR(list.length)}</b><span>طالبًا</span></div><div class="f2"><b>${AR(active)}</b><span>حفظوا اليوم</span></div><div class="f3"><b>${mins(minsToday)}</b><span>مجموع دقائق اليوم</span></div><div class="f4${absent ? ' alert' : ''}"><b>${AR(absent)}</b><span>غائبون يومين أو أكثر</span></div></div></section>
  <div class="tgrid">${rows.map(s => { const st = states[s.id], L = st?.log?.[t], dc = dueCount(s, st);
    return `<button class="scard" data-open="${s.id}"><div class="sc-h"><span class="av">${esc([...s.n][0] || '')}</span><div class="grow"><h3>${esc(s.n)}</h3>
    <div class="note">${st?.ward ? `سورة ${esc(sname(st.ward.s))} ${AR(st.ward.f)}–${AR(st.ward.t)}` : 'لم يختر وردًا بعد'}</div></div>${statusBadge(st)}</div>
    <div class="prog" aria-label="إنجاز الورد ${wardPct(st)}٪"><i style="width:${wardPct(st)}%"></i></div>
    <div class="kv"><span>الآن</span><b>${st?.fin ? 'أتمّ الورد' : esc(st?.cur?.title ? st.cur.title + ' · آية ' + AR(st.cur.a) : '—')}</b></div>
    <div class="kv"><span>اليوم</span><b>${mins(L?.sec || 0)} · ${AR(L?.steps || 0)} خطوة · ${AR(L?.errs || 0)} خطأ</b></div>
    <div class="kv"><span>المراجعة</span><b>${dc.due ? `<span class="due">${AR(dc.due)} مستحقة</span>` : 'لا شيء مستحق'}</b></div>
    <div class="kv"><span>آخر دخول</span><b>${ago(st?.last)}</b></div></button>`; }).join('')}</div>
  ${list.length ? '' : '<div class="card empty"><p>لم تضف طلابًا بعد. اضغط «طالب جديد»، واضبط خطواته، ثم أرسل له رابطه.</p></div>'}
  ${installCard()}
  <div class="card"><h3>أنواع الخطوات المتاحة</h3><div class="kinds">${Object.entries(KIND).map(([k, K]) => `<div>${IC[k]}<div><b>${K.t}</b><span class="note">${K.d}</span></div></div>`).join('')}</div></div>
  <div class="card"><h3>المراجعة: السبق والسبقي والمنزل</h3><p class="note">«السبق» هو الورد الجديد، و«السبقي» ما حُفظ في الأيام الأخيرة ويُراجع كل يوم، و«المنزل» المحفوظ القديم يُراجع بالتناوب. المصدر: ${REVIEW_SRC.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join('')}</p></div>`;
}
async function vStudent() {
  const s = list.find(x => x.id === sel); if (!s) { view = 'home'; return vHome(); }
  const st = states[s.id] || {}, t = today(), steps = stepsFromDoc(s.s);
  let days = ''; const mx = Math.max(60, ...Array.from({ length: 14 }, (_, i) => st.log?.[addDays(t, i - 13)]?.sec || 0));
  for (let i = 0; i < 14; i++) { const d = addDays(t, i - 13), sec = st.log?.[d]?.sec || 0; days += `<div class="${sec ? '' : 'z'}" title="${d}: ${mins(sec)}"><i style="height:${Math.max(2, 100 * sec / mx)}%"></i>${AR(+d.slice(8))}</div>`; }
  const errA = Object.entries(st.errAyat || {}).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const sesHTML = ui.ses === undefined ? '<p class="note">جارٍ تحميل الجلسات…</p>' : ui.ses.length ? `<div class="scroll"><table class="rtable"><thead><tr><th>التاريخ</th><th>المدة</th><th>الورد</th><th>خطوات</th><th>تكرار</th><th>أخطاء</th><th>مراجعة</th></tr></thead><tbody>${ui.ses.map(x => `<tr><td class="lead">${new Date(x.start).toLocaleString('ar', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</td><td data-l="المدة">${mins(x.sec || 0)}</td><td data-l="الورد">${x.ward ? esc(sname(x.ward.s)) + ' ' + AR(x.ward.f) + '–' + AR(x.ward.t) : '—'}${x.fin ? ' ★' : ''}</td><td data-l="خطوات">${AR(x.steps || 0)}</td><td data-l="تكرار">${AR(x.reps || 0)}</td><td data-l="أخطاء">${AR(x.errs || 0)}</td><td data-l="مراجعة">${(x.rev || []).map(r => (r.ok ? '✓ ' : '✗ ') + esc(sname(r.s)) + ' ' + AR(r.f) + '–' + AR(r.t)).join('، ') || '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">لا جلسات بعد.</p>';
  return header(1) + `
  <div class="top"><span class="av lg">${esc([...s.n][0] || '')}</span><h2 class="ttl">${esc(s.n)}</h2>${statusBadge(st)}<button class="x" id="back" aria-label="رجوع">${IC.close}</button></div>
  <div class="card linkcard"><h3>رابط الطالب</h3><div class="linkbox">${esc(studentUrl(s.id))}</div>
  <div class="row"><button class="go" id="copy">انسخ رابطه</button><button class="go blue" id="edit">عدّل خطواته</button><a class="link" href="${esc(studentUrl(s.id))}" target="_blank" rel="noopener">افتح صفحته</a></div><p class="note" id="copied" role="status"></p></div>
  <div class="figs"><div class="f3"><b>${mins(st.log?.[t]?.sec || 0)}</b><span>اليوم</span></div><div class="f1"><b>${AR(wardPct(st))}٪</b><span>من الورد الحالي</span></div><div class="f2"><b>${AR((st.done || []).length)}</b><span>وردًا أتقنها</span></div><div class="f4"><b>${AR(st.errs || 0)}</b><span>خطأ منذ البداية</span></div><div class="f5"><b>${AR(st.stars || 0)}</b><span>نجمة</span></div></div>
  <div class="dgrid"><div class="card"><h3>الورد الحالي</h3>${st.ward ? `<p class="lead-p">سورة ${esc(sname(st.ward.s))} من ${AR(st.ward.f)} إلى ${AR(st.ward.t)}. ${st.fin ? 'أتمّه.' : `الخطوة ${AR((st.cur?.u || 0) + 1)} من ${AR(st.cur?.total || 0)}: ${esc(st.cur?.title || '')}، الآية ${AR(st.cur?.a || st.ward.f)}.`}</p><div class="prog"><i style="width:${wardPct(st)}%"></i></div>` : '<p class="note">لم يختر وردًا بعد.</p>'}
   <p class="note">آخر دخول: ${ago(st.last)} · الطريقة: ${esc(METHODS[s.p]?.t || 'خاصة')} · القارئ: ${esc((RECITERS[s.rec] || RECITERS.husary_m).t)}</p></div>
  <div class="card"><h3>دقائق الحفظ في آخر ١٤ يومًا</h3><div class="days">${days}</div></div>
  <div class="card"><h3>أكثر الآيات تعثّرًا</h3>${errA.length ? errA.map(([k, n]) => { const [su, a] = k.split(':').map(Number); return `<div class="kv"><span>سورة ${esc(sname(su))}، الآية ${AR(a)}</span><b>${AR(n)} خطأ</b></div>`; }).join('') : '<p class="note">لا أخطاء مسجّلة.</p>'}</div>
  <div class="card"><h3>المحفوظ والمراجعة</h3>${(st.done || []).length ? `<div class="scroll"><table class="rtable"><thead><tr><th>الورد</th><th>أُتقن في</th><th>آخر مراجعة</th></tr></thead><tbody>${st.done.slice().reverse().map(d => `<tr><td class="lead">سورة ${esc(sname(d.s))} ${AR(d.f)}–${AR(d.t)}</td><td data-l="أُتقن في">${d.at}</td><td data-l="آخر مراجعة">${d.last}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">لم يتقن وردًا بعد.</p>'}</div>
  <div class="card wide2"><h3>الجلسات</h3>${sesHTML}</div>
  <div class="card wide2"><h3>خطواته الحالية</h3><div class="flow">${flowHTML(steps)}</div>
   <div class="row"><button id="resetW" class="btn-soft${ui.reset ? ' warn' : ''}">${ui.reset ? 'اضغط مرة أخرى: يبدأ الورد الحالي من أوله' : 'أعد الورد الحالي من أوله'}</button></div></div></div>`;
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
function previewText(s) { const L = plan(s, { s: 78, f: 1, t: 4 }); const n = L.reduce((x, u) => x + u.n, 0); return `${AR(L.length)} خطوة، نحو ${AR(n)} قراءة وتسميع. ` + L.slice(0, 14).map(u => `${KIND[u.k].t} ${u.f === u.t ? AR(u.f) : AR(u.f) + '–' + AR(u.t)} ×${AR(u.n)}`).join('، ') + (L.length > 14 ? '…' : ''); }
function vEdit() {
  const s = ui.ed, M = METHODS[s.p];
  return header(1) + `<div class="top"><h2 class="ttl">${s.isNew ? 'طالب جديد' : 'تعديل ' + esc(s.n)}</h2><button class="x" id="back" aria-label="رجوع">${IC.close}</button></div>
  <form id="tf"><div class="card"><h3><span class="sn">١</span>الطالب والقارئ</h3><div class="grid2 g-res"><div><label for="t-n">اسم الطالب</label><input id="t-n" maxlength="30" autocomplete="off" value="${esc(s.n)}"></div>
  <div><label for="t-rec">القارئ</label><select id="t-rec">${Object.entries(RECITERS).map(([k, r]) => `<option value="${k}"${k === (s.rec || 'husary_m') ? ' selected' : ''}>${r.t}</option>`).join('')}</select></div></div>
  <p class="note">المصحف المعلّم أبطأ ويناسب الصغار والتلقين، والمصحف كامل متاح.</p></div>
  <div class="card"><h3><span class="sn">٢</span>ابدأ من طريقة معروفة</h3><div class="methods">${Object.entries(METHODS).map(([k, m]) => `<label><input type="radio" name="meth" value="${k}"${k === s.p ? ' checked' : ''}><b>${m.t}</b><p>${m.d}</p><p class="src">المصدر: ${m.src.map(([t, u]) => `<a href="${u}" target="_blank" rel="noopener">${esc(t)}</a>`).join('، ')}</p></label>`).join('')}</div></div>
  <div class="card"><h3><span class="sn">٣</span>الخطوات بالترتيب</h3>
  <p class="note">${M ? esc(M.gap) + ' ' : 'عدّلت الخطوات، فهي الآن طريقة خاصة بهذا الطالب. '}خطوات «كل آية» تتكرر مع كل آية جديدة، وخطوات الربط تأتي بعدها حسب ترتيبك.</p>
  <div class="flow">${flowHTML(s.s)}</div>
  <div>${s.s.map((st, i) => stepCard(st, i, s.s.length)).join('')}</div>
  <div class="row addrow"><select id="addK" aria-label="نوع الخطوة الجديدة">${Object.entries(KIND).map(([k, K]) => `<option value="${k}">${K.t}</option>`).join('')}</select><button type="button" id="addStage" class="btn-pri">${IC.plus}أضف خطوة</button></div>
  <div class="row"><button type="button" id="addWhole" class="btn-soft">${IC.plus}استماع للورد كاملًا في أوله</button><button type="button" id="addWholeEnd" class="btn-soft">${IC.plus}استماع للورد كاملًا في آخره</button></div></div>
  <div class="card"><h3><span class="sn">٤</span>المراجعة</h3><div class="grid2"><div><label for="t-sq">أيام السبقي</label><input id="t-sq" type="number" min="1" max="30" value="${s.rv.sq}"></div><div><label for="t-mz">أوراد من المنزل كل يوم</label><input id="t-mz" type="number" min="0" max="10" value="${s.rv.mz}"></div></div>
  <div class="preview"><b>معاينة: ورد من ٤ آيات</b><p class="note" id="pv">${previewText(s.s)}</p></div></div>
  <div class="savebar"><p class="note err" id="t-err"></p>
  <div class="row"><button class="go blue" type="submit">${s.isNew ? 'احفظ وأنشئ الرابط' : 'احفظ (يصل التعديل للطالب مباشرة)'}</button>${s.isNew ? '' : `<button type="button" id="del" class="link danger">${ui.del ? 'اضغط مرة أخرى للحذف' : 'حذف الطالب'}</button>`}</div></div></form>`;
}
function vSignIn() {
  return `<div class="signin"><div class="hero"><div class="brand">${IC.logo}<div><h1>معين الحفظ</h1><p>صفحة المعلم</p></div></div></div><div class="ward"><h2>سجّل دخولك</h2><p class="note">تدخل بحساب Google لتضيف طلابك وتتابع جلساتهم.</p><button class="go blue" id="in">الدخول بحساب Google</button><p class="note" id="inerr" role="status"></p></div></div>`;
}

async function draw() {
  const y = scrollY;
  if (!me) app.innerHTML = vSignIn();
  else if (view === 'edit') app.innerHTML = vEdit();
  else if (view === 'student') app.innerHTML = await vStudent();
  else app.innerHTML = vHome();
  if (ui.keepScroll) { scrollTo(0, y); ui.keepScroll = false; }
}
const redrawKeep = () => { ui.keepScroll = true; draw(); };

/* ---------- data wiring ---------- */
function watchAll() {
  D.watchMyStudents(me.uid, L => {
    list = L;
    for (const s of L) if (!unsub[s.id]) unsub[s.id] = D.watchState(s.id, st => { states[s.id] = st; if (view !== 'edit') draw(); }) || 1;
    if (view !== 'edit') draw();
  }, e => { app.innerHTML = header() + `<div class="card"><p>تعذّر الاتصال بقاعدة البيانات: ${esc(e.code || e.message)}</p></div>`; });
}
async function openStudent(id) { sel = id; view = 'student'; ui = {}; await draw(); scrollTo(0, 0); ui.ses = await D.listSessions(id).catch(() => []); if (view === 'student' && sel === id) redrawKeep(); }

/* ---------- editor helpers ---------- */
function readTop() { const s = ui.ed; if (!s || !$('#t-n')) return; s.n = $('#t-n').value.trim(); s.rec = $('#t-rec').value; s.rv = { sq: Math.max(1, +$('#t-sq').value || 7), mz: Math.max(0, +$('#t-mz').value || 0) }; }
function markCustom() { const s = ui.ed, M = METHODS[s.p]; if (M && JSON.stringify(M.s) !== JSON.stringify(s.s)) s.p = 'x'; }
function newEd() { const M = METHODS.m6446; return { isNew: 1, id: uid(), n: '', p: 'm6446', s: M.s.map(x => [...x]), rv: { sq: 7, mz: 1 }, rec: 'husary_m' }; }

document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.id;
  if (id === 'in') { try { await D.signIn(); } catch (err) { $('#inerr').textContent = 'تعذّر الدخول: ' + (err.code || err.message); } return; }
  if (id === 'out') return D.signOut();
  if (id === 'new') { ui = { ed: newEd() }; view = 'edit'; draw(); return scrollTo(0, 0); }
  if (b.dataset.open) return openStudent(b.dataset.open);
  if (id === 'back') { view = view === 'edit' && !ui.ed?.isNew ? 'student' : 'home'; if (view === 'student') return openStudent(sel); ui = {}; return draw(); }
  if (view === 'student') {
    const s = list.find(x => x.id === sel);
    if (id === 'copy') navigator.clipboard?.writeText(studentUrl(s.id)).then(() => $('#copied').textContent = 'نُسخ الرابط.', () => $('#copied').textContent = 'تعذّر النسخ؛ حدّد الرابط وانسخه.');
    if (id === 'edit') { ui = { ed: { ...JSON.parse(JSON.stringify(s)), s: stepsFromDoc(s.s), rv: s.rv || { sq: 7, mz: 1 } } }; view = 'edit'; draw(); scrollTo(0, 0); }
    if (id === 'resetW') { if (!ui.reset) { ui.reset = 1; return redrawKeep(); } const st = states[s.id]; if (st) { st.u = 0; st.c = 0; st.fin = 0; st.cur = null; await D.saveState(s.id, st); } ui.reset = 0; redrawKeep(); }
    return;
  }
  if (view === 'edit') {
    const S_ = ui.ed.s;
    if (id === 'addStage') { readTop(); const k = $('#addK').value; S_.push(S(k, KIND[k].quiz ? 2 : 3, 'a', 0, k === 'r' ? DEF_FL | 4 : DEF_FL)); markCustom(); return redrawKeep(); }
    if (id === 'addWhole' || id === 'addWholeEnd') { readTop(); const st = S('h', id === 'addWhole' ? 3 : 1, id === 'addWhole' ? 'b' : 'w'); if (id === 'addWhole') S_.unshift(st); else S_.push(st); markCustom(); return redrawKeep(); }
    if (b.dataset.sd != null) { readTop(); if (S_.length > 1) { S_.splice(+b.dataset.sd, 1); markCustom(); } return redrawKeep(); }
    if (b.dataset.up != null) { readTop(); const i = +b.dataset.up; [S_[i - 1], S_[i]] = [S_[i], S_[i - 1]]; markCustom(); return redrawKeep(); }
    if (b.dataset.dn != null) { readTop(); const i = +b.dataset.dn; [S_[i + 1], S_[i]] = [S_[i], S_[i + 1]]; markCustom(); return redrawKeep(); }
    if (id === 'del') { if (!ui.del) { ui.del = 1; return redrawKeep(); } await D.deleteStudent(ui.ed.id, me.uid); ui = {}; view = 'home'; return draw(); }
  }
});
document.addEventListener('change', e => {
  if (view !== 'edit') return;
  const el = e.target, s = ui.ed;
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
  const pv = $('#pv'); if (pv) pv.textContent = previewText(s.s);
  if (s.p === 'x') document.querySelectorAll('[name=meth]').forEach(r => r.checked = false);
});
document.addEventListener('submit', async e => {
  e.preventDefault(); if (e.target.id !== 'tf') return;
  readTop(); const s = ui.ed;
  if (!s.n) return $('#t-err').textContent = 'اكتب اسم الطالب.';
  const doc = { teacher: me.uid, n: s.n, p: s.p, s: stepsToDoc(s.s), rv: s.rv, rec: s.rec || 'husary_m', created: s.created || Date.now() };
  try { await D.saveStudent(s.id, doc); } catch (err) { return $('#t-err').textContent = 'تعذّر الحفظ: ' + (err.code || err.message); }
  openStudent(s.id);
});

document.addEventListener('mueen-install', () => { if (me && view === 'home') redrawKeep(); });
/* ---------- boot ---------- */
(async () => {
  try { await Promise.all([loadQuran(), D.init()]); } catch (e) { app.innerHTML = '<p class="loading">تعذّر التحميل. تأكد من الاتصال ثم أعد فتح الصفحة.</p>'; return; }
  D.onUser(u => { me = u; list = []; states = {}; unsub = {}; view = 'home'; ui = {}; if (u) watchAll(); draw(); });
})();
