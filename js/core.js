// Shared pieces for the student and teacher pages: Quran text, step types, methods, the plan builder, audio and helpers.
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
export const uid = (n = 20) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; const r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map(x => a[x % a.length]).join(''); };
export const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const bare = w => w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '');
export function ago(ms) {
  if (!ms) return 'لم يدخل بعد';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 2) return 'الآن';
  if (m < 60) return `قبل ${AR(m)} دقيقة`;
  const h = Math.round(m / 60); if (h < 24) return `قبل ${AR(h)} ساعة`;
  const d = Math.round(h / 24); return d === 1 ? 'أمس' : `قبل ${AR(d)} أيام`;
}
export const mins = sec => sec >= 60 ? AR(Math.round(sec / 60)) + ' د' : sec > 0 ? 'أقل من دقيقة' : '٠ د';

/* ---------- Quran text ---------- */
export let Q = null;
export async function loadQuran() {
  if (Q) return Q;
  const r = await fetch('quran.json'); if (!r.ok) throw new Error('quran');
  Q = await r.json(); return Q;
}
export const sname = s => Q[s - 1].n;
export const wordsOf = (s, a) => Q[s - 1].v[a - 1].split(/\s+/).filter(Boolean);

/* ---------- step types ----------
   a step = [type, count, scope, N, flags]
   scope: b whole ward first · a each ayah · p from ward start to this ayah · n last N ayat · g each group of N · G from start at each group end · w whole ward at the end
   flags: 1 consecutive without error · 2 help allowed · 4 longer pause to repeat · 8 on error show the text and play the reciter · 16 slow word pointer */
export const KIND = {
  h: { t: 'استماع', d: 'يسمع القارئ وهو ينظر إلى الآيات.', audio: 1 },
  r: { t: 'ترديد خلف القارئ', d: 'يقرأ القارئ آيةً ثم يسكت ليردّدها الطالب (تلقين).', audio: 1 },
  a: { t: 'قراءة مع القارئ', d: 'يقرأ الطالب بصوته مع صوت القارئ في الوقت نفسه.', audio: 1 },
  l: { t: 'قراءة نظرًا', d: 'يقرأ من النص ويضغط بعد كل قراءة.' },
  p: { t: 'قراءة بتتبّع الكلمات', d: 'تُضاء الكلمات واحدة بعد أخرى ليقرأ معها، مفيدة لمن يتعثّر في القراءة.' },
  f: { t: 'الإخفاء التدريجي', d: 'أربع مراحل: تُخفى كلمة وتُترك كلمة، ثم يبقى أول حرف، ثم أول كلمة، ثم لا شيء.', rec: 1 },
  c: { t: 'تسميع بأول كلمة', d: 'تظهر أول كلمة من كل آية فقط، ويكمل الطالب من حفظه.', rec: 1 },
  m: { t: 'تسميع غيبًا', d: 'الآيات مخفية كلها ويسمّعها من حفظه.', rec: 1 },
  t: { t: 'تسميع على مستمع', d: 'يسمّع لوليّ أمره أو زميله، والمستمع هو من يضغط «صحيح» أو «أخطأ».', rec: 1 },
  o: { t: 'ترتيب الكلمات', d: 'تظهر كلمات الآية مبعثرة فيرتّبها بالضغط عليها بالترتيب.', quiz: 1 },
  q: { t: 'أكمل الكلمة الناقصة', d: 'تُحذف كلمة من الآية ويختارها من ثلاثة خيارات.', quiz: 1 },
  y: { t: 'ترتيب الآيات', d: 'تظهر بدايات الآيات مبعثرة فيرتّبها، لتثبيت تسلسل الآيات وربطها.', quiz: 1, multi: 1 }
};
export const SCOPE = { b: 'الورد كاملًا في أوله', a: 'كل آية', p: 'من أول الورد إلى الآية الجديدة', n: 'آخر عدد من الآيات', g: 'كل مجموعة آيات', G: 'من أول الورد عند تمام كل مجموعة', w: 'الورد كاملًا في آخره' };
export const NEEDN = { n: 1, g: 1, G: 1 };
export const DEF_FL = 1 | 2 | 8;
export const S = (k, n, sc = 'a', N = 0, fl = DEF_FL) => [k, n, sc, N, fl];
export const METHODS = {
  m6446: { t: 'طريقة ٦٤٤٦', d: 'لكل آية: ٦ مرات نظرًا، ثم ٤ غيبًا، ثم ٤ نظرًا، ثم ٦ غيبًا بلا خطأ، ثم تُضم إلى ما قبلها.',
    s: [S('l', 6), S('m', 4), S('l', 4), S('m', 6), S('m', 3, 'p'), S('m', 3, 'w')],
    gap: 'المصادر لا تحدد عدد مرات الربط ولا تسميع الورد كاملًا، فهذان من ضبطك.',
    src: [['Yaqeen Institute', 'https://yaqeeninstitute.org/read/blog/how-to-become-a-hafiz-inspiration-to-memorize-quran-blog'], ['Hifz Academy', 'https://www.hifzacademy.com/6446-quran-memorization-technique/']] },
  takrar: { t: 'التكرار ثم الربط', d: 'اقرأ الآية ٢٠ مرة نظرًا، ثم ١٠ مرات غيبًا، ثم اربطها بما قبلها.',
    s: [S('l', 20), S('m', 10), S('m', 3, 'p'), S('m', 3, 'w')],
    gap: 'المصدر لا يحدد عدد مرات الربط ولا تسميع الورد كاملًا، فهذان من ضبطك.',
    src: [['مدونة أذكار المسلم', 'https://www.al-adkar.com/blog/quran-hifz-guide']] },
  qasim: { t: 'طريقة الشيخ عبدالمحسن القاسم', d: 'تُكرَّر كل آية ٢٠ مرة غيبًا، وكل ٤ آيات تُربط معًا ٢٠ مرة، ثم يُربط من أول الورد ٢٠ مرة.',
    s: [S('l', 1), S('m', 20), S('m', 20, 'g', 4), S('m', 20, 'G', 4)],
    gap: 'القراءة نظرًا مرة واحدة قبل التكرار للتعرّف على الآية فقط، وهي من إضافتنا؛ والتكرار العشرون يكون غيبًا كما في المصدر.',
    src: [['الألوكة: أسهل طريقة لحفظ القرآن الكريم', 'https://www.alukah.net/sharia/0/136307/'], ['منتدى الدراسة', 'https://eddirasa.com/forums/threads/58/']] },
  talqeen: { t: 'التلقين (لمن لا يقرأ)', d: 'يسمع الطالب القارئ ٣ مرات على الأقل، ثم يردد خلفه، ثم يسمّع وحده.',
    s: [S('h', 3), S('r', 5, 'a', 0, DEF_FL | 4), S('m', 3), S('m', 3, 'p'), S('m', 3, 'w')],
    gap: 'المصادر لا تحدد عدد مرات الترديد والتسميع والربط، فهي من ضبطك.',
    src: [['موضوع: طرق تحفيظ القرآن للأطفال', 'https://mawdoo3.com/طرق_تحفيظ_القرآن_للأطفال'], ['موضوع: طرق التدريس في الحلقات القرآنية', 'https://mawdoo3.com/طرق_التدريس_في_الحلقات_القرآنية']] }
};
export const REVIEW_SRC = [['How to Memorise the Quran: السبق والسبقي والمنزل', 'https://medium.com/how-to-memorise-the-quran/the-way-to-memorise-the-qur%C4%81n-in-the-subcontinent-a-detailed-process-869c429ab2df']];
// Firestore cannot hold arrays of arrays, so steps travel as objects.
export const stepsToDoc = s => s.map(([k, n, sc, N, fl]) => ({ k, n, sc, N: N || 0, fl: fl | 0 }));
export const stepsFromDoc = s => (s || []).map(o => Array.isArray(o) ? o : [o.k, o.n, o.sc, o.N || 0, o.fl | 0]);

/* ---------- plan: the ordered units of a ward ---------- */
export function plan(steps, w, audioOK = true) {
  const U = [], { f, t } = w;
  const ok = ([k], a, b) => KIND[k] && !(KIND[k].audio && !audioOK) && !(KIND[k].multi && a === b);
  const add = (st, a, b, at, i) => { if (ok(st, a, b)) U.push({ k: st[0], n: st[1], fl: st[4] | 0, f: a, t: b, a: at, sc: st[2], si: i }); };
  steps.forEach((st, i) => { if (st[2] === 'b') add(st, f, t, f, i); });
  for (let a = f; a <= t; a++) {
    steps.forEach((st, i) => {
      const [, , sc, N] = st, g = Math.max(2, N || 4), ix = a - f + 1;
      if (sc === 'a') add(st, a, a, a, i);
      else if (sc === 'p' && a > f) add(st, f, a, a, i);
      else if (sc === 'n' && a > f) add(st, Math.max(f, a - Math.max(2, N || 3) + 1), a, a, i);
      else if ((sc === 'g' || sc === 'G') && (ix % g === 0 || a === t)) {
        const gs = a - ((ix - 1) % g);
        if (sc === 'g' && a > gs) add(st, gs, a, a, i);
        if (sc === 'G' && gs > f) add(st, f, a, a, i);
      }
    });
  }
  steps.forEach((st, i) => { if (st[2] === 'w' && t > f) add(st, f, t, t, i); });
  for (let a = f; a <= t; a++) { let li = -1; U.forEach((u, i) => { if (u.a === a && u.sc !== 'b' && u.sc !== 'w') li = i; }); if (li >= 0) U[li].last = 1; }
  if (U.length && !U.some(u => u.last)) U[U.length - 1].last = 1;
  if (!U.length) U.push({ k: 'm', n: 1, fl: DEF_FL, f, t, a: t, sc: 'w', last: 1 });
  return U;
}
export const unitTitle = u => (u.sc === 'w' || u.sc === 'b') ? KIND[u.k].t + ': الورد كاملًا' : (u.f !== u.t && KIND[u.k].rec) ? 'اربط: ' + KIND[u.k].t : KIND[u.k].t;
export const unitWhere = u => u.f === u.t ? 'الآية ' + AR(u.a) : `الآيات ${AR(u.f)}–${AR(u.t)}`;

/* ---------- reciters (per-ayah files from everyayah.com) ---------- */
const p3 = n => String(n).padStart(3, '0');
export const RECITERS = {
  husary_m: { t: 'الحصري: المصحف المعلّم', dir: 'Husary_Muallim_128kbps', mirror: (s, a) => `https://raw.githubusercontent.com/Raf0707/q7h_husary_muallim/main/${p3(s)}/${p3(s)}${p3(a)}.mp3` },
  minshawi_m: { t: 'المنشاوي: المصحف المعلّم', dir: 'Minshawy_Teacher_128kbps' },
  husary: { t: 'الحصري: مرتّل', dir: 'Husary_128kbps' },
  minshawi: { t: 'المنشاوي: مرتّل', dir: 'Minshawy_Murattal_128kbps' },
  akhdar: { t: 'إبراهيم الأخضر', dir: 'Ibrahim_Akhdar_32kbps' },
  ayyoub: { t: 'محمد أيوب', dir: 'Muhammad_Ayyoub_128kbps' },
  alafasy: { t: 'مشاري العفاسي', dir: 'Alafasy_128kbps' },
  tunaiji: { t: 'خليفة الطنيجي', dir: 'khalefa_al_tunaiji_64kbps' },
  jaber: { t: 'علي جابر', dir: 'Ali_Jaber_64kbps' },
};
const audioUrls = (rec, s, a) => { const R = RECITERS[rec] || RECITERS.husary_m; const u = [`https://everyayah.com/data/${R.dir}/${p3(s)}${p3(a)}.mp3`]; if (R.mirror) u.push(R.mirror(s, a)); return u; };

/* ---------- player ---------- */
const au = new Audio(); au.preload = 'auto';
let tok = 0, tm = 0;
export const player = {
  get tok() { return tok; },
  next() { return ++tok; },
  stop() { tok++; clearTimeout(tm); try { au.pause(); } catch (e) { } },
  wait(ms, t) { return new Promise((res, rej) => { tm = setTimeout(() => t === tok ? res() : rej('stop'), ms); }); },
  play(rec, s, a, t) {
    const urls = audioUrls(rec, s, a); let i = 0;
    return new Promise((res, rej) => {
      const go = () => {
        if (t !== tok) return rej('stop');
        if (i >= urls.length) return rej('fail');
        au.src = urls[i++];
        au.onended = () => t === tok ? res(au.duration || 3) : rej('stop');
        au.onerror = go;
        const me = i; au.play().catch(e => { if (e && e.name === 'NotAllowedError' && me === i) rej(e); });
      };
      go();
    });
  },
  preload(rec, s, a) { for (const u of audioUrls(rec, s, a).slice(0, 1)) { const x = new Audio(); x.preload = 'auto'; x.src = u; } }
};

/* ---------- icons ---------- */
const ci = (c, inner) => `<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" fill="${c}"/>${inner}</svg>`;
const SPK = '<path d="M15 23h7l9-7v24l-9-7h-7z" fill="#3a2a00"/><path d="M36 21c3 4 3 10 0 14M40 17c5 6 5 16 0 22" stroke="#3a2a00" stroke-width="3" fill="none" stroke-linecap="round"/>';
const BOOK = '<path d="M12 18c6-2 11-1 16 3 5-4 10-5 16-3v21c-6-2-11-1-16 3-5-4-10-5-16-3z" fill="#fff"/><path d="M28 21v21" stroke="#2b59c3" stroke-width="2"/>';
const SHUT = '<path d="M13 27c8 9 22 9 30 0" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M18 32l-3 4M28 35v5M38 32l3 4" stroke="#fff" stroke-width="3" stroke-linecap="round"/>';
export const IC = {
  h: ci('#ffc93c', SPK),
  r: ci('#ffc93c', '<path d="M12 20h6l7-6v20l-7-6h-6z" fill="#3a2a00"/><path d="M33 22c6-6 14 0 10 6-2 3-6 4-8 8" stroke="#3a2a00" stroke-width="3.5" fill="none" stroke-linecap="round"/><circle cx="35" cy="42" r="2.5" fill="#3a2a00"/>'),
  a: ci('#2b59c3', BOOK + '<circle cx="43" cy="14" r="7" fill="#ffc93c"/>'),
  l: ci('#2b59c3', BOOK),
  p: ci('#2b59c3', BOOK + '<path d="M15 44h26" stroke="#ffc93c" stroke-width="4" stroke-linecap="round"/>'),
  f: ci('#22a861', '<path d="M12 28c8-10 24-10 32 0-8 10-24 10-32 0z" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M28 20v16" stroke="#fff" stroke-width="3.5"/><circle cx="22" cy="28" r="4" fill="#fff"/>'),
  c: ci('#22a861', SHUT + '<rect x="16" y="14" width="10" height="6" rx="3" fill="#fff"/>'),
  m: ci('#22a861', SHUT),
  t: ci('#22a861', '<circle cx="20" cy="22" r="6" fill="#fff"/><circle cx="37" cy="22" r="6" fill="#fff"/><path d="M10 40c2-7 18-7 20 0M27 40c2-7 18-7 20 0" fill="#fff"/>'),
  o: ci('#7b4fd1', '<rect x="12" y="14" width="13" height="11" rx="3" fill="#fff"/><rect x="31" y="14" width="13" height="11" rx="3" fill="#fff"/><rect x="12" y="31" width="13" height="11" rx="3" fill="#fff"/><rect x="31" y="31" width="13" height="11" rx="3" fill="#fff" opacity=".5"/>'),
  q: ci('#7b4fd1', '<rect x="11" y="18" width="34" height="20" rx="5" fill="none" stroke="#fff" stroke-width="3.5"/><path d="M24 25c0-4 8-4 8 0 0 3-4 3-4 6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="28" cy="34" r="1.8" fill="#fff"/>'),
  y: ci('#7b4fd1', '<path d="M14 17h22M14 28h28M14 39h18" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'),
  k: ci('#ef5b45', '<rect x="10" y="22" width="20" height="12" rx="6" stroke="#fff" stroke-width="3.5" fill="none"/><rect x="26" y="22" width="20" height="12" rx="6" stroke="#fff" stroke-width="3.5" fill="none"/>'),
  star: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="48" fill="#ffc93c"/><path d="M50 18l9 20 22 2-17 15 5 22-19-11-19 11 5-22-17-15 22-2z" fill="#fff"/></svg>',
  eye: '<svg width="64" height="40" viewBox="0 0 64 40" aria-hidden="true"><path d="M6 14c14 16 38 16 52 0" stroke="currentColor" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M14 24l-5 7M32 29v8M50 24l5 7" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>'
};
export const SURAH_ORDER = Array.from({ length: 114 }, (_, i) => i + 1);

/* ---------- install as an app ---------- */
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; document.dispatchEvent(new Event('mueen-install')); });
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function installCard() {
  if (isStandalone()) return '';
  if (deferred) return `<div class="card install"><b>ثبّت معين الحفظ على جهازك</b><p class="note" style="margin:4px 0 10px">ليفتح كتطبيق من الشاشة الرئيسية بضغطة واحدة.</p><button class="go blue" id="installB" style="margin:0">ثبّت التطبيق</button></div>`;
  if (isIOS()) return `<div class="card install"><b>ثبّت معين الحفظ على جهازك</b><p class="note" style="margin:4px 0 0">في Safari اضغط زر المشاركة <span aria-hidden="true">⬆︎</span> في أسفل الشاشة، ثم «إضافة إلى الشاشة الرئيسية».</p></div>`;
  return '';
}
document.addEventListener('click', async e => {
  if (!e.target.closest('#installB') || !deferred) return;
  deferred.prompt(); await deferred.userChoice.catch(() => { }); deferred = null;
  document.querySelectorAll('.install').forEach(x => x.remove());
});
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
