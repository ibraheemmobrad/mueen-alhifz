// Data layer. With a Firebase config it uses Firestore + Google sign-in; without one it runs a demo backend in localStorage
// that has the same functions, so both pages work (on one device) before Firebase is set up.
import { firebaseConfig } from './config.js';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
export let mode = 'demo';
let fs, au, A;

export async function init() {
  if (!firebaseConfig || new URLSearchParams(location.search).has('demo')) { mode = 'demo'; return mode; }
  const [app, auth, store] = await Promise.all([import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')]);
  const a = app.initializeApp(firebaseConfig);
  A = { ...auth, ...store };
  au = auth.getAuth(a);
  try { fs = store.initializeFirestore(a, { localCache: store.persistentLocalCache({ tabManager: store.persistentMultipleTabManager() }) }); }
  catch (e) { fs = store.getFirestore(a); }
  mode = 'firebase'; return mode;
}

/* ---------------- demo backend (localStorage) ---------------- */
const LS = {
  get(k, d = null) { try { const v = localStorage.getItem('mueen:' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mueen:' + k, JSON.stringify(v)); } catch (e) { } fire(k); }
};
const subs = new Map();
function fire(k) { (subs.get(k) || []).forEach(f => f()); }
function sub(k, f) { if (!subs.has(k)) subs.set(k, []); subs.get(k).push(f); f(); const h = e => { if (e.key === 'mueen:' + k) f(); }; addEventListener('storage', h); return () => { subs.set(k, subs.get(k).filter(x => x !== f)); removeEventListener('storage', h); }; }
const DEMO_USER = { uid: 'demo-teacher', displayName: 'معلم (تجريبي)', email: '' };

/* ---------------- auth (teacher) ---------------- */
export function onUser(cb) {
  if (mode === 'demo') { cb(LS.get('demo-signed') ? DEMO_USER : null); return; }
  A.onAuthStateChanged(au, cb);
}
export async function signIn() {
  if (mode === 'demo') { LS.set('demo-signed', 1); location.reload(); return; }
  const p = new A.GoogleAuthProvider();
  try { await A.signInWithPopup(au, p); }
  catch (e) { if (/popup/.test(e.code || '')) await A.signInWithRedirect(au, p); else throw e; }
}
export async function signOut() { if (mode === 'demo') { LS.set('demo-signed', 0); location.reload(); return; } await A.signOut(au); }

/* ---------------- student config ---------------- */
export function watchStudent(sid, cb, onErr) {
  if (mode === 'demo') return sub('st:' + sid, () => cb(LS.get('st:' + sid)));
  return A.onSnapshot(A.doc(fs, 'students', sid), s => cb(s.exists() ? s.data() : null), onErr);
}
export function watchMyStudents(teacher, cb, onErr) {
  if (mode === 'demo') return sub('list:' + teacher, () => cb((LS.get('list:' + teacher, [])).map(id => ({ id, ...LS.get('st:' + id) })).filter(x => x.n)));
  const q = A.query(A.collection(fs, 'students'), A.where('teacher', '==', teacher));
  return A.onSnapshot(q, s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), onErr);
}
export async function saveStudent(sid, data) {
  data = { ...data, updated: Date.now() };
  if (mode === 'demo') {
    LS.set('st:' + sid, data);
    const L = LS.get('list:' + data.teacher, []); if (!L.includes(sid)) L.push(sid); LS.set('list:' + data.teacher, L); return;
  }
  await A.setDoc(A.doc(fs, 'students', sid), data);
}
export async function deleteStudent(sid, teacher) {
  if (mode === 'demo') { LS.set('list:' + teacher, LS.get('list:' + teacher, []).filter(x => x !== sid)); localStorage.removeItem('mueen:st:' + sid); return; }
  await A.deleteDoc(A.doc(fs, 'students', sid));
}

/* ---------------- progress state ---------------- */
export function watchState(sid, cb, onErr) {
  if (mode === 'demo') return sub('state:' + sid, () => cb(LS.get('state:' + sid)));
  return A.onSnapshot(A.doc(fs, 'students', sid, 'state', 'main'), s => cb(s.exists() ? s.data() : null), onErr);
}
export async function loadState(sid) {
  if (mode === 'demo') return LS.get('state:' + sid);
  const s = await A.getDoc(A.doc(fs, 'students', sid, 'state', 'main'));
  return s.exists() ? s.data() : null;
}
export async function saveState(sid, st) {
  if (mode === 'demo') { LS.set('state:' + sid, st); return; }
  await A.setDoc(A.doc(fs, 'students', sid, 'state', 'main'), JSON.parse(JSON.stringify(st)));
}

/* ---------------- sessions ---------------- */
export async function saveSession(sid, id, data) {
  if (mode === 'demo') { const L = LS.get('ses:' + sid, {}); L[id] = data; LS.set('ses:' + sid, L); return; }
  await A.setDoc(A.doc(fs, 'students', sid, 'sessions', id), JSON.parse(JSON.stringify(data)));
}
export async function listSessions(sid, n = 40) {
  if (mode === 'demo') return Object.values(LS.get('ses:' + sid, {})).sort((a, b) => b.start - a.start).slice(0, n);
  const q = A.query(A.collection(fs, 'students', sid, 'sessions'), A.orderBy('start', 'desc'), A.limit(n));
  return (await A.getDocs(q)).docs.map(d => d.data());
}
