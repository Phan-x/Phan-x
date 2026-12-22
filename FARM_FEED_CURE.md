# أنظمة الإطعام / المرض / المحاصيل / علاج الإحالة / USDT

## 1) رصيد USDT
- `farm.state` يعيد الآن `usdt` من محفظة USDT الحقيقية منفصلاً عن `wallet` (عملات المزرعة COIN).
- الشريط العلوي في المزرعة: عملات ذهبية | **₮ USDT في الوسط** | عدد الحيوانات.
- المخزن والحظيرة يعرضان ₮ من `state.usdt`.

## 2) المحاصيل (دورة 10 ساعات)
- جداول: `farm_crop_fields`, `farm_crop_stock`.
- `farm.plantCrop` → يزرع حقلاً فارغاً، `readyAt = now + 10h`.
- `farm.harvestCrop` → يضيف 3 وحدات لمخزون الطعام ويفرغ الحقل.
- الواجهة: تبويب **المحاصيل** في المخزن.

## 3) الإطعام
- `farm.feedAnimal({ animalId, cropType })` يخصم 1 من المخزون ويضبط `lastFedAt`.
- لا يعالج المرض.
- الحيوان الجديد عند الشراء يُعتبر مُطعَماً (`lastFedAt = now`).

## 4) المرض
- في `getFarmState`: إن مرّت 10 ساعات منذ `lastFedAt` دون مرض → يُضبط `sickAt`.
- المريض لا ينتج منتجات جديدة.
- علامات 🤒 في العالم والحظيرة.

## 5) العلاج بدعوة صديق
- عند `buyAnimal` لصديق له `referredById`، وإذا كان **أول حيوان** يشتريه:
  - يُسجَّل في `farm_cure_grants` (مرة واحدة لكل صديق).
  - تُصفَّر `sickAt` وتُحدَّث `lastFedAt` لكل حيوانات المدعِي المريضة.

## مسارات الملفات
- `server/db.ts`, `server/routers.ts`
- `drizzle/schema.ts`
- `app/(tabs)/index.tsx`, `app/(tabs)/storage.tsx`
- `components/pen-screen.tsx`

بعد النشر: أعد تشغيل الخادم مرة واحدة لتطبيق ALTER/CREATE.
