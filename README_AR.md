# EliteRitz Backend

خادم خلفي (Node.js + Express) مبني ليطابق مسارات `/api/...` المستخدَمة فعلياً
في الواجهة الأمامية لموقع EliteRitz. تم استخراج هذه المسارات وأسماء الحقول
(مثل `origin`, `destination`, `departureDate`, `checkIn`, `paypalOrderId`)
مباشرة من تحليل ملف `assets/index-CDUYjY1J.js` المبني.

## تنبيهات مهمة قبل الاستخدام الفعلي

1. **هذا ليس الـ Backend الأصلي لـ EliteRitz** — لأن ملفاته لم تكن متوفرة.
   هذا مشروع جديد بُني من الصفر ليوفر نفس المسارات (Routes) بنفس الشكل الذي
   تتوقعه الواجهة الأمامية الحالية. يُنصح بشدة باختباره جيداً قبل الاعتماد
   عليه في الإنتاج.
2. **التخزين مؤقت (JSON files) لا قاعدة بيانات حقيقية** — راجع
   `src/lib/store.js`. على Render (الخطة المجانية) نظام الملفات غير دائم:
   أي بيانات (حجوزات، طلبات أدلة سياحيين) قد تُمسح عند إعادة نشر الخدمة.
   **لا تعتمد على هذا لتخزين حجوزات حقيقية طويلة الأمد** — استبدله بقاعدة
   بيانات (Render Postgres المجانية مثلاً) قبل الإطلاق الفعلي.
3. **حجوزات الفنادق (Travelpayouts) محدودة بطبيعتها**: Travelpayouts محرّك
   مقارنة أسعار/إحالة، وليس نظام حجز مباشر. لذلك `hotels/booking/finalize`
   يسجّل الحجز بحالة "بانتظار تأكيد الفريق" بعد تحصيل الدفع، وعلى فريقكم
   تأكيده يدوياً مع الفندق. التفاصيل والسبب مشروحة في تعليقات
   `src/lib/travelpayouts.js`.
4. **لم يتم اختبار تشغيل حقيقي بمفاتيح فعلية** — لا تتوفر لدي صلاحية اتصال
   بالإنترنت لتثبيت الحزم واختبار الاتصال الفعلي بـ Duffel / Travelpayouts /
   PayPal من هذه الجلسة. تم فحص كل ملف ببناء الجملة (`node --check`)
   والتأكد من صحة مسارات الاستيراد (`require`) فقط. **اختبر محلياً قبل
   النشر** (الخطوات أدناه).

## هيكل الملفات

```
backend/
  package.json          الاعتماديات وسكربت "start" المطلوب لـ Render
  .env.example           كل متغيرات البيئة المطلوبة — انسخه إلى .env محلياً
  render.yaml             إعداد جاهز للنشر على Render
  src/
    server.js             نقطة الدخول — ينشئ تطبيق Express ويربط كل المسارات
    config.js              قراءة متغيرات البيئة من مكان واحد فقط
    middleware/
      errorHandler.js       تنسيق موحّد للأخطاء
      requireAdminAuth.js   تحقق تسجيل دخول الأدمن عبر JWT + كوكي
    lib/
      duffel.js             تكامل بحث/حجز الرحلات (Duffel API)
      travelpayouts.js       تكامل بحث الفنادق (Travelpayouts/Hotellook)
      paypal.js              إنشاء/تحصيل عمليات الدفع
      chatProvider.js        المحادثة الذكية (OpenAI افتراضياً)
      mailer.js               إرسال بريد تأكيد الحجوزات (SMTP)
      store.js                تخزين JSON مؤقت (بديل قاعدة البيانات حالياً)
    routes/
      flights.js, hotels.js, bookings.js, payments.js, chat.js,
      guides.js, admin.js      كل مسار /api/... مطابق لما تستخدمه الواجهة
```

## التشغيل محلياً (قبل الرفع على Render)

```bash
cd backend
npm install
cp .env.example .env
# عدّل .env وضع فيه مفاتيحك الحقيقية (Duffel, Travelpayouts, PayPal...)
npm run dev
```

ثم تأكد من: `curl http://localhost:4000/api/health` يرجع `{"ok":true}`.

## رفع المشروع على GitHub (خطوة يجب إتمامها أولاً)

Render ينشر من مستودع Git (GitHub/GitLab)، وليس من رفع ملفات مباشر:

1. أنشئ مستودعاً جديداً فارغاً على GitHub، مثال: `eliteritz-backend`.
2. من داخل مجلد `backend`:
   ```bash
   git init
   git add .
   git commit -m "EliteRitz backend - initial scaffold"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/eliteritz-backend.git
   git push -u origin main
   ```
   (تأكد أن `.env` **لم** يُرفع — ملف `.gitignore` المرفق يستثنيه تلقائياً).

## النشر على Render (مجاناً)

### الطريقة السريعة — عبر ملف render.yaml
1. سجّل دخول إلى [render.com](https://render.com) واربط حساب GitHub.
2. من لوحة Render: **New → Blueprint**، واختر مستودع `eliteritz-backend`.
   سيقرأ Render ملف `render.yaml` تلقائياً ويقترح إعداد الخدمة.
3. عند مطالبتك بالمتغيرات المعلَّمة `sync: false` (مثل `DUFFEL_API_KEY`،
   `PAYPAL_CLIENT_ID`، `PAYPAL_CLIENT_SECRET`، إلخ)، أدخل قيمها الحقيقية.
4. اضغط **Apply** وانتظر اكتمال أول نشر (Build & Deploy).

### الطريقة اليدوية — بدون render.yaml
1. **New → Web Service** → اختر المستودع.
2. **Runtime**: Node
3. **Build Command**: `npm install`
4. **Start Command**: `npm start`
5. **Plan**: Free
6. أضف متغيرات البيئة من تبويب **Environment** (نفس قائمة `.env.example`).
7. اضغط **Create Web Service**.

بعد اكتمال النشر، سيعطيك Render رابطاً بالشكل:
`https://eliteritz-api.onrender.com`

> ملاحظة عن الخطة المجانية: الخدمة "تنام" تلقائياً بعد 15 دقيقة من عدم
> الاستخدام، وتستغرق نحو 30-60 ثانية لإعادة التشغيل عند أول طلب تالٍ —
> طبيعي وليس خطأ.

## الخطوة الأخيرة: ربط الواجهة الأمامية بالرابط الجديد

بمجرد حصولك على رابط Render (مثال: `https://eliteritz-api.onrender.com`)،
أرسله لي وسأعدّل جميع استدعاءات `/api/...` داخل
`assets/index-CDUYjY1J.js` لتشير إلى هذا الرابط مباشرة — بنفس الأسلوب
الدقيق المستخدم في الإصلاحات السابقة (تعديل نصّي محدد بدون المساس بأي
تصميم أو ملف CSS)، مع ضبط `CORS_ORIGIN` في Render على نطاق موقعكم الفعلي
حتى يقبل الخادم الطلبات القادمة من الواجهة الأمامية.
