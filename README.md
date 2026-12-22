# معين الحفظ

تطبيق ويب لحلقات تحفيظ القرآن الكريم.

- **صفحة المعلم** (`teacher.html`): يدخل المعلم بحساب Google، ويضيف طلابه، ويضبط لكل طالب خطوات حفظه وعدد التكرار والقارئ، ويتابع جلساته وأخطاءه ومراجعته.
- **صفحة الطالب** (`index.html?id=…`): يفتحها الطالب برابطه بلا حساب، ويختار ورده، ويحفظه خطوة في كل شاشة مع تلاوة القارئ آيةً آية.

## التشغيل

1. أنشئ مشروعًا في [Firebase](https://console.firebase.google.com)، وفعّل Firestore وتسجيل الدخول بـ Google.
2. الصق كائن `firebaseConfig` في `js/config.js`.
3. الصق محتوى `firestore.rules` في قواعد Firestore.
4. أضف نطاق الموقع في Authentication → Settings → Authorized domains.

ما دام `firebaseConfig` فارغًا يعمل التطبيق في وضع تجريبي يحفظ كل شيء في المتصفح فقط.

## المصادر

- نص المصحف: [quran-json](https://www.npmjs.com/package/quran-json) (الرسم العثماني من quranenc.com).
- التلاوة: [everyayah.com](https://everyayah.com)، ونسخة احتياطية للحصري المعلّم على GitHub.
- طرق الحفظ ومصادرها مذكورة داخل التطبيق.
