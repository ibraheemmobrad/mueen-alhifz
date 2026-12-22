// Shared pieces for the student and teacher pages: Quran text, step types, methods, the plan builder, audio and helpers.
export const $ = s => document.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const AR = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
export const uid = (n = 20) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; const r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map(x => a[x % a.length]).join(''); };
export const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
export const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const bare = w => w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08F0-\u08F2]/g, '');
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

/* ---------- plain-language helpers (used by both pages) ---------- */
export const stepsN = n => n === 1 ? 'خطوة واحدة' : n === 2 ? 'خطوتان' : AR(n) + (n <= 10 ? ' خطوات' : ' خطوة');
export const times = n => n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : n <= 10 ? AR(n) + ' مرات' : AR(n) + ' مرة';
export const wardKey = w => w ? w.s + ':' + w.f + ':' + w.t : '';
const VERB = { h: 'يستمع إلى القارئ', r: 'يردّد خلف القارئ', a: 'يقرأ مع القارئ', l: 'يقرأ نظرًا', p: 'يقرأ مع الكلمات المضاءة', f: 'يحفظ بالإخفاء التدريجي', c: 'يسمّع بمساعدة أول كلمة', m: 'يسمّع من حفظه', t: 'يسمّع على مستمع', o: 'يرتّب كلمات الآية', q: 'يكمل الكلمة الناقصة', y: 'يرتّب الآيات' };
// one sentence per step, in the order the teacher set them; "you" form for the student page
export function stepsPlain(steps, you) {
  return steps.map(([k, n, sc, N]) => {
    let v = VERB[k] || KIND[k]?.t || ''; if (you) v = 'ت' + v.slice(1);
    const g = AR(Math.max(2, N || 4)), last = AR(Math.max(2, N || 3));
    const where = { a: 'كل آية', p: 'من أول الورد إلى الآية الجديدة (ربط)', n: 'آخر ' + last + ' آيات (ربط)', g: 'كل ' + g + ' آيات معًا (ربط)', G: 'من أول الورد عند تمام كل ' + g + ' آيات (ربط)', b: 'الورد كاملًا قبل البدء', w: 'الورد كاملًا في الختام' }[sc];
    return { k, sc, text: `${v} ${times(n)}`, where };
  });
}
// rough time for a list of plan units, in seconds: about 0.6s a word plus a short pause each time. Shown as "تقريبًا".
export function estSec(units, s) {
  let sec = 0;
  for (const u of units) { let w = 0; for (let a = u.f; a <= u.t; a++) w += Q[s - 1].v[a - 1].split(/\s+/).length; const one = w * .6 + 2; sec += (u.k === 'f' ? 4 : 1) * u.n * (KIND[u.k]?.quiz ? one * 1.5 : u.k === 'r' ? one * 2.2 : one); }
  return sec;
}
export const aboutMin = sec => { const m = Math.max(1, Math.round(sec / 60)); return 'نحو ' + (m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : AR(m) + (m <= 10 ? ' دقائق' : ' دقيقة')); };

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
      let lt = 0;
      const go = () => {
        clearTimeout(lt);
        if (t !== tok) return rej('stop');
        if (i >= urls.length) return rej('fail');
        au.src = urls[i++];
        // a blocked or very slow host may never fire "error": give each source 8 seconds to start, then try the next
        const me0 = i; lt = setTimeout(() => { if (me0 === i) go(); }, 8000);
        au.oncanplay = () => clearTimeout(lt);
        au.onended = () => { clearTimeout(lt); t === tok ? res(au.duration || 3) : rej('stop'); };
        au.onerror = go;
        const me = i; au.play().catch(e => { if (e && e.name === 'NotAllowedError' && me === i) rej(e); });
      };
      go();
    });
  },
  preload(rec, s, a) { for (const u of audioUrls(rec, s, a).slice(0, 1)) { const x = new Audio(); x.preload = 'auto'; x.src = u; } }
};

/* ---------- icons ---------- */
// Step icons: a rounded tile in the step family's colour with a white line drawing.
// Families: listening (amber), reading (blue), reciting from memory (teal), games (violet), linking ayat (coral).
const ci = (c, inner) => `<svg viewBox="0 0 56 56" aria-hidden="true"><rect width="56" height="56" rx="18" fill="${c}"/><g fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
const AMB = '#E8922C', BLU = '#3A74D6', TEA = '#14907A', VIO = '#7C5CD6', COR = '#E0634E';
const BOOK = '<path d="M28 20c-4-3-9-4-15-3v21c6-1 11 0 15 3 4-3 9-4 15-3V17c-6-1-11 0-15 3z"/><path d="M28 20v21"/>';
const SHUT = '<path d="M13 25c8 9 22 9 30 0"/><path d="M17.5 31l-3 4.5M28 33.5v5.5M38.5 31l3 4.5"/>';
const svg = (vb, inner, extra = '') => `<svg viewBox="${vb}" aria-hidden="true"${extra}>${inner}</svg>`;
export const IC = {
  h: ci(AMB, '<path d="M15 34v-5a13 13 0 0 1 26 0v5"/><rect x="13" y="31" width="7" height="11" rx="3" fill="#fff"/><rect x="36" y="31" width="7" height="11" rx="3" fill="#fff"/>'),
  r: ci(AMB, '<path d="M11 24h5l7-6v20l-7-6h-5z" fill="#fff"/><path d="M45 28a8 8 0 1 1-2.6-5.9"/><path d="M43.5 17v5.5H38"/>'),
  a: ci(BLU, BOOK + '<path d="M23 11.5a8 8 0 0 1 10 0" stroke="#FFD27A"/>'),
  l: ci(BLU, BOOK),
  p: ci(BLU, BOOK + '<path d="M19 47h18" stroke="#FFD27A"/>'),
  f: ci(TEA, '<path d="M15 19h26"/><path d="M15 28h26" stroke-dasharray="7 6" opacity=".8"/><path d="M15 37h26" stroke-dasharray="1 7" opacity=".7"/>'),
  c: ci(TEA, '<path d="M33 20h9M33 34h9"/><path d="M14 20h12M14 34h12" stroke-dasharray="1 6"/>'),
  m: ci(TEA, SHUT),
  t: ci(TEA, '<circle cx="20.5" cy="22" r="5"/><circle cx="36" cy="22" r="5"/><path d="M11 41c1-6 5-9 9.5-9s8.5 3 9.5 9M26.5 41c1-6 5-9 9.5-9s8.5 3 9.5 9"/>'),
  o: ci(VIO, '<rect x="12" y="15" width="13" height="10" rx="3.5" fill="#fff"/><rect x="31" y="15" width="13" height="10" rx="3.5" fill="#fff"/><rect x="31" y="31" width="13" height="10" rx="3.5" fill="#fff"/><rect x="12" y="31" width="13" height="10" rx="3.5" stroke-dasharray="2 4"/>'),
  q: ci(VIO, '<rect x="10" y="17" width="36" height="22" rx="6"/><path d="M24.5 25a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3"/><circle cx="28" cy="34.3" r=".6" fill="#fff"/>'),
  y: ci(VIO, '<path d="M13 18h22M13 28h22M13 38h22"/><circle cx="42" cy="18" r="1.6" fill="#fff"/><circle cx="42" cy="28" r="1.6" fill="#fff"/><circle cx="42" cy="38" r="1.6" fill="#fff"/>'),
  k: ci(COR, '<rect x="9" y="22" width="21" height="12" rx="6"/><rect x="26" y="22" width="21" height="12" rx="6"/>'),
  star: svg('0 0 120 120', '<g fill="#F2B544"><rect x="22" y="22" width="76" height="76" rx="14"/><rect x="22" y="22" width="76" height="76" rx="14" transform="rotate(45 60 60)"/></g><circle cx="60" cy="60" r="34" fill="#FFF7E3"/><circle cx="60" cy="60" r="34" fill="none" stroke="#D9982E" stroke-width="2.5"/><path d="M60 38l6.6 13.6 15 2-11 10.4 2.8 14.8L60 71.6 46.6 78.8l2.8-14.8-11-10.4 15-2z" fill="#E9A23B"/>'),
  eye: svg('0 0 64 40', '<path d="M8 13c13 15 35 15 48 0" stroke="currentColor" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M15 22l-5 7M32 27v8M49 22l5 7" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>', ' width="64" height="40"'),
  close: svg('0 0 24 24', '<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>', ' width="22" height="22"'),
  starS: svg('0 0 24 24', '<path d="M12 2.8l2.8 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17l-5.7 3.1 1.2-6.3L2.9 9.4l6.3-.8z" fill="currentColor"/>', ' class="sti"'),
  up: svg('0 0 24 24', '<path d="M6 15l6-6 6 6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', ' width="20" height="20"'),
  dn: svg('0 0 24 24', '<path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', ' width="20" height="20"'),
  trash: svg('0 0 24 24', '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', ' width="20" height="20"'),
  plus: svg('0 0 24 24', '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>', ' width="20" height="20"'),
  logo: svg('0 0 48 48', '<rect width="48" height="48" rx="14" fill="#fff" fill-opacity=".16"/><path d="M24 17c-3.5-2.6-8-3.4-13-2.6v18c5-.8 9.5 0 13 2.6 3.5-2.6 8-3.4 13-2.6v-18c-5-.8-9.5 0-13 2.6z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><path d="M24 17v18" stroke="#fff" stroke-width="2.4"/><path d="M24 6.5l1.9 3.9 4.3.6-3.1 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3.1-3 4.3-.6z" fill="#F7C35F"/>', ' class="logo"'),
  wa: svg('0 0 24 24', '<path d="M12 3a9 9 0 0 0-7.8 13.5L3 21l4.6-1.2A9 9 0 1 0 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.6-2-1-1 .8c-1-.5-1.8-1.3-2.3-2.3l.8-1-1-2z" fill="currentColor"/>', ' width="20" height="20"'),
  check: svg('0 0 24 24', '<path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', ' width="20" height="20"'),
  clock: svg('0 0 24 24', '<circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M12 7.5V12l3 2" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>', ' width="18" height="18"'),
  chev: svg('0 0 24 24', '<path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', ' width="20" height="20"'),
  play: svg('0 0 24 24', '<path d="M8 5.5v13l10-6.5z" fill="currentColor"/>', ' width="20" height="20"'),
  pause: svg('0 0 24 24', '<rect x="7" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/><rect x="13.4" y="5.5" width="3.6" height="13" rx="1.2" fill="currentColor"/>', ' width="20" height="20"'),
  flag: svg('0 0 24 24', '<path d="M6 21V4M6 4h10l-2 4 2 4H6" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" stroke-linecap="round"/>', ' width="18" height="18"'),
  copy: svg('0 0 24 24', '<rect x="8" y="8" width="11" height="12" rx="2.5" stroke="currentColor" stroke-width="2" fill="none"/><path d="M5 15V6a2 2 0 0 1 2-2h8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>', ' width="18" height="18"'),
  share: svg('0 0 24 24', '<path d="M12 3v12M8 7l4-4 4 4M6 11v8h12v-8" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>', ' width="18" height="18" style="vertical-align:-3px"')
};
export const SURAH_ORDER = Array.from({ length: 114 }, (_, i) => i + 1);

/* ---------- install as an app ---------- */
let deferred = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; document.dispatchEvent(new Event('mueen-install')); });
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function installCard() {
  if (isStandalone()) return '';
  if (deferred) return `<div class="card install"><div class="install-t"><img src="icons/icon-192.png" alt="" width="44" height="44"><div><b>ثبّت معين الحفظ على جهازك</b><p class="note">ليفتح كتطبيق من الشاشة الرئيسية بضغطة واحدة.</p></div></div><button class="go blue" id="installB">ثبّت التطبيق</button></div>`;
  if (isIOS()) return `<div class="card install"><div class="install-t"><img src="icons/icon-192.png" alt="" width="44" height="44"><div><b>ثبّت معين الحفظ على جهازك</b><p class="note">في Safari اضغط زر المشاركة ${IC.share} في أسفل الشاشة، ثم «إضافة إلى الشاشة الرئيسية».</p></div></div></div>`;
  return '';
}
document.addEventListener('click', async e => {
  if (!e.target.closest('#installB') || !deferred) return;
  deferred.prompt(); await deferred.userChoice.catch(() => { }); deferred = null;
  document.querySelectorAll('.install').forEach(x => x.remove());
});
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { }));

/* ---------- daily session size (set by the teacher per student) ---------- */
// ds: {m:'t', n:minutes} or {m:'a', n:ayat} or {m:'x'} for no limit. Missing = 15 minutes.
export const DS_DEFAULT = { m: 't', n: 15 };
export const dsOf = c => c?.ds || DS_DEFAULT;
export const dsKey = d => d.m === 'x' ? 'x' : d.m + d.n;
export const DS_OPTS = [['t10', 'نحو ١٠ دقائق'], ['t15', 'نحو ١٥ دقيقة'], ['t20', 'نحو ٢٠ دقيقة'], ['a1', 'آية واحدة جديدة'], ['a2', 'آيتان جديدتان'], ['a3', '٣ آيات جديدة'], ['x', 'بلا حد: الورد كله في جلسة']];
export const dsFromKey = k => k === 'x' ? { m: 'x' } : { m: k[0], n: +k.slice(1) };
export const dsText = d => (DS_OPTS.find(o => o[0] === dsKey(d)) || [0, d.m === 't' ? `نحو ${AR(d.n)} دقيقة` : `${AR(d.n)} آيات`])[1];
// Units of one daily session, from index `from`: stop at the end of an ayah once the size is reached (at least one ayah).
// lk (teacher option): end each day before the linking steps of the last ayah, so the next day starts with them.
export function doseEnd(L, from, s, d, lk) {
  if (d.m === 'x') return L.length - 1;
  const hasA = L.some(u => u.sc === 'a');
  const edge = i => lk && hasA ? (L[i].sc === 'a' && !(L[i + 1] && L[i + 1].a === L[i].a && L[i + 1].sc === 'a')) : L[i].last;
  let to = -1, sec = 0, ay = 0;
  for (let i = from; i < L.length; i++) { sec += estSec([L[i]], s); if (edge(i)) { ay++; to = i; if (d.m === 'a' ? ay >= d.n : sec >= d.n * 60) break; } }
  if (to < 0) to = L.length - 1;
  if (L.slice(to + 1).every(u => u.sc === 'w')) to = L.length - 1; // only the whole-ward recitation remains: close the ward today
  return to;
}
// where a student stopped, in words, from {k, sc, a}
export const stopLabel = lu => lu && KIND[lu.k] ? ((/[pngGw]/.test(lu.sc) ? 'ربط: ' : '') + KIND[lu.k].t + (lu.a ? '، الآية ' + AR(lu.a) : '')) : '';
