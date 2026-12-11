# GOLDEN HOUR GALA — حين تشرق الأفراح
دعوة زفاف المحامي جودة والمهندسة هبة. Next.js 14 (App Router) + TypeScript + Tailwind + Framer Motion.

## التشغيل
    npm install
    npm run dev          # http://localhost:3000
    npm run build && npm run start

على ويندوز: إن حجب PowerShell الأمر npm فاستخدموا cmd أو npm.cmd.

## بنية الملفات
- `data/invitation.ts` — كل النصوص والإعدادات (ملف التحكم الوحيد).
- `components/invitation/` — الأقسام: OpeningScene (الافتتاح + FloralArch + GoldenBloom)، QuranVerse، FamilyHosts، InvitationText، CoupleNames، MemoryPhoto، WeddingDate (+Countdown)، VenueSection (+ActionButtons)، GuestDetails، Guestbook، ClosingScene، MusicPlayer، AutoScrollControls، BackgroundLayer.
- `lib/` — autoScroll (التمرير التلقائي)، guestbook-service (واجهة التهاني)، wishes-store (التخزين)، calendar (ICS والخرائط)، time، countdown، validation.

## ما تحتاجون إضافته
| العنصر | أين |
|---|---|
| الصورة التذكارية | `public/images/memory-photo.jpg` |
| صورة صالة عبد العال | `public/images/venue-abdul-aal.jpg` |
| الأغنية | `public/audio/wedding-song.mp3` |
| **موعد الزفاف** | مضبوط على السبت 19 ديسمبر 2026، الساعة 5 مساءً بتوقيت غزة، في `data/invitation.ts` ← `event.weddingDateTime` (`"2026-12-19T17:00:00+02:00"`). لتغييره عدّلوا هذا السطر؛ وفي الأشهر الصيفية استخدموا +03:00. |
| عنوان الصالة | `venue.locationText` (مضبوط: «شمال دوار أبو صرار») |
| رابط الخرائط | `venue.mapsUrl` (وإلا يُستخدم بحث Google Maps باسم الصالة ووصفها) |
| المواصلات / الأطفال | `guestNotes.transportationNotice` و`guestNotes.childrenNotice`: ضعوا النص ليظهر، واتركوا null لإخفائه (مثال: `"المواصلات مؤمّنة ذهاباً وإياباً."` و`"جنة الأطفال منازلهم."`) |

عند غياب أي صورة يظهر بديل أنيق، وإن غاب ملف الأغنية يختفي زر الموسيقى، ولا يتعطل البناء.

## دفتر الأمنيات (تظهر التهاني لجميع الزوار فوراً)
التهاني تُحفظ على الخادم (`app/api/wishes/route.ts` + `lib/wishes-store.ts`) ويكتشف الكود **تلقائياً** أي تخزين تربطونه بمشروعكم على Vercel، بدون نسخ مفاتيح ولا إنشاء جداول:
1. **PostgreSQL (الأفضل — Neon):** Vercel ← مشروعكم ← **Storage** ← Create Database ← **Neon (Postgres)** ← Connect to Project. يضيف Vercel المتغيرات تلقائياً (`DATABASE_URL`/`POSTGRES_URL`)، ويُنشئ الكود جدول `wishes` بنفسه عند أول طلب.
2. **Vercel Blob (بديل أبسط):** Storage ← Create ← **Blob** ← Connect. يضيف `BLOB_READ_WRITE_TOKEN` وتُحفظ التهاني في ملف JSON.
3. بعد الربط اعملوا **Redeploy** مرة واحدة. إن وُجد الاثنان يُستخدم Postgres.
(Vercel لا يستطيع إنشاء قاعدة البيانات بدون ضغطة الربط هذه؛ بعدها كل شيء تلقائي.)

بدون ربط تعمل الدعوة، ويظهر للضيف «نشر الكلمات غير مفعّل حالياً». وعند التشغيل المحلي (`npm run dev`) تُحفظ التهاني في الذاكرة للتجربة فقط وتضيع عند إيقاف التشغيل.

الحمايات: الاسم حتى 40 حرفاً والتهنئة حتى 400، منع `< >`، خمس رسائل في الساعة لكل جهاز (يُخزَّن بصمة مشفّرة وليس العنوان)، 20 رسالة في الدقيقة للدعوة كلها، فاصل 30 ثانية في المتصفح، وحقل مخفي ضد الروبوتات، ومهلة 8 ثوانٍ للتخزين.

**حذف تهنئة غير مناسبة:** افتحوا Neon ← SQL Editor ونفّذوا `select id, name, message from wishes order by ts desc;` ثم `delete from wishes where id = '...';` (أو `delete from wishes;` للحذف الكامل). ومع Blob: احذفوا الملف `guestbook/wishes.json` من Storage.

## التمرير التلقائي
الإعدادات في `autoScroll` داخل `data/invitation.ts`: `desktopSpeed` (35) و`mobileSpeed` (27) بالبكسل/ثانية، و`pauses` لمدة التوقف عند كل قسم بالميلي ثانية (`"stop"` يوقف العرض نهائياً حتى يضغط الضيف «متابعة العرض»، وهو المضبوط عند دفتر الأمنيات). `enabled: false` يعطّله كلياً.
يبدأ بعد ضغط «شاركونا لحظتنا»، ويتوقف فوراً عند السحب أو العجلة أو لوحة المفاتيح أو لمس/ضغط أي عنصر تفاعلي أو التركيز على حقل كتابة. ويُعطَّل تلقائياً لمن يفضّل تقليل الحركة.

## النشر على Vercel
ارفعوا المشروع إلى GitHub ثم Add New Project (Next.js تلقائياً، Build: `next build`) ثم Deploy، وبعدها اربطوا تخزين التهاني كما في القسم أعلاه ثم Redeploy.
