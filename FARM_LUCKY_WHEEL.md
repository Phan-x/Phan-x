# عجلة الحظ

## ما تغيّر
- زر اليدين 🤝 (`sideDeal` في `app/(tabs)/index.tsx`) يفتح الآن `/lucky-wheel`. حُذفت الصفحة القديمة `app/send.tsx` (صفحة إرسال USDT)؛ السحب ما زال متاحاً من المحفظة (تبويب المحفظة ← «السحب») وإجراء `wallet.createWithdrawal` في الخادم كما هو.
- جديد: `app/lucky-wheel.tsx` (الواجهة)، `server/wheel.ts` (الدوران)، `server/wheel-core.ts` (النسب + الجداول + منح دورة الإحالة)، `tests/wheel.test.ts`، `drizzle/migrations/0005_lucky_wheel.sql`، وجداول في `drizzle/schema.ts`.
- معدّل: `server/db.ts` (استدعاء واحد داخل `approveDeposit` + تصدير `ensureFarmTables`)، `server/routers.ts` (`wheel.state/spin/ack` و`admin.wheelSpins`).
- الأصول المقصوصة من التصميم: `assets/farm/wheel/` (PNG شفاف) + 3 ملفات صوت WAV مُولَّدة.

## القواعد
- النسب (من 1000 على الخادم): بيض 560، غنم 120، ماعز 110، بقر 100، عملات 100، هدية 10. العملات 1–200.
- الدورة تُستهلك بـ `UPDATE ... WHERE spins >= 1` داخل معاملة مع قفل صف المستخدم؛ `requestId` فريد لكل مستخدم فإعادة الإرسال تُرجع النتيجة نفسها بلا خصم ولا جائزة ثانية.
- المنتجات (بيض/حليب) تُضاف كصفوف مجموعة في `farm_productions` (`animalId = 0`، `amount = 0`) فتظهر في «المخزن» مباشرة. العملات تُضاف إلى `wallet_balances` (COIN) مع سجل في `transactions`.
- دورة الإحالة: داخل `approveDeposit` فقط (أي بعد اعتماد الإدارة)، لأول إيداع معتمد للصديق، مرة واحدة لكل صديق (فهرس فريد `wheel_spin_grants(source, sourceRef)`). فشل المنح لا يُفشل اعتماد الإيداع.
- كل دوران مسجّل في `wheel_spins` (الجائزة، الكمية، التاريخ).
