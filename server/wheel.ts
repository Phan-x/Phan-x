/**
 * عجلة الحظ — الخادم فقط.
 *  - العميل يرسل requestId فقط؛ الخادم هو من يخصم الدورة ويختار الجائزة ويضيفها، كلها في معاملة واحدة.
 *  - صف المستخدم يُقفل (FOR UPDATE) فلا يمكن لطلبين متزامنين استهلاك دورة واحدة مرتين.
 *  - requestId فريد لكل مستخدم: إعادة إرسال نفس الطلب (انقطاع إنترنت، تحديث الصفحة) ترجع النتيجة نفسها
 *    ولا تخصم دورة ولا تضيف جائزة ثانية.
 *  - كل دوران يُسجَّل في wheel_spins (الجائزة والكمية والتاريخ).
 */
import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { getDb, ensureFarmTables } from "./db";
import { WHEEL_PRIZES, WHEEL_PRODUCT_SELL_PRICE, addSpins, ensureWheelSchema, pickWheelPrize, rowsOf, wheelPrizeQuantity, type WheelPrizeKey } from "./wheel-core";

const COIN = "COIN";
const bad = (message: string): never => { throw new TRPCError({ code: "BAD_REQUEST", message }); };
const prizeMeta = (key: string) => WHEEL_PRIZES.find((p) => p.key === key);

export type WheelSpinResult = { id: number; prizeKey: WheelPrizeKey; prizeName: string; quantity: number; createdAt: Date };

const toResult = (r: any): WheelSpinResult => ({ id: Number(r.id), prizeKey: r.prizeKey, prizeName: prizeMeta(r.prizeKey)?.name ?? r.prizeKey, quantity: Number(r.quantity), createdAt: new Date(r.createdAt) });

async function getDbOrThrow() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "قاعدة البيانات غير متاحة" });
  return db;
}

export async function getWheelState(userId: number) {
  const db: any = await getDbOrThrow();
  await ensureWheelSchema(db);
  const bal = rowsOf(await db.execute(sql`SELECT spins FROM wheel_spin_balances WHERE "userId" = ${userId}`))[0];
  const unseen = rowsOf(await db.execute(sql`SELECT * FROM wheel_spins WHERE "userId" = ${userId} AND "seenAt" IS NULL ORDER BY id DESC LIMIT 1`))[0];
  const history = rowsOf(await db.execute(sql`SELECT * FROM wheel_spins WHERE "userId" = ${userId} ORDER BY id DESC LIMIT 20`));
  const invited = rowsOf(await db.execute(sql`SELECT COUNT(*)::int AS c FROM wheel_spin_grants WHERE "userId" = ${userId} AND source = 'referral'`))[0];
  const me = rowsOf(await db.execute(sql`SELECT "referralCode" FROM users WHERE id = ${userId} LIMIT 1`))[0];
  return {
    spins: Number(bal?.spins ?? 0),
    unseen: unseen ? toResult(unseen) : null,
    history: history.map(toResult),
    referralSpinsEarned: Number(invited?.c ?? 0),
    referralCode: (me?.referralCode as string | null) ?? null,
  };
}

export async function spinWheel(userId: number, requestId: string) {
  try {
    return await spinWheelInner(userId, requestId);
  } catch (e) {
    if (!(e instanceof TRPCError)) console.error("[wheel] spin failed:", e); // التفاصيل في سجل الخادم فقط
    throw e;
  }
}

async function spinWheelInner(userId: number, requestId: string) {
  const db: any = await getDbOrThrow();
  await ensureWheelSchema(db);
  await ensureFarmTables(db);
  return db.transaction(async (tx: any) => {
    // تسلسل طلبات نفس المستخدم
    const locked = rowsOf(await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`));
    if (!locked.length) return bad("المستخدم غير موجود");

    // إعادة إرسال نفس الطلب → النتيجة نفسها بلا خصم ولا جائزة جديدة
    const prev = rowsOf(await tx.execute(sql`SELECT * FROM wheel_spins WHERE "userId" = ${userId} AND "requestId" = ${requestId}`))[0];
    if (prev) {
      const b = rowsOf(await tx.execute(sql`SELECT spins FROM wheel_spin_balances WHERE "userId" = ${userId}`))[0];
      return { result: toResult(prev), spins: Number(b?.spins ?? 0), replayed: true };
    }

    const debited = rowsOf(await tx.execute(sql`UPDATE wheel_spin_balances SET spins = spins - 1, "updatedAt" = NOW() WHERE "userId" = ${userId} AND spins >= 1 RETURNING spins`));
    if (!debited.length) return bad("لا توجد دورات متاحة. ادعُ صديقاً ليشتري أول حيوان في المزرعة لتحصل على دورة مجانية.");

    const key = pickWheelPrize();
    const quantity = wheelPrizeQuantity(key);
    const meta = prizeMeta(key)!;

    const spinRow = rowsOf(await tx.execute(sql`INSERT INTO wheel_spins ("userId", "requestId", "prizeKey", quantity, "createdAt") VALUES (${userId}, ${requestId}, ${key}, ${quantity}, NOW()) RETURNING *`))[0];

    if (key === "coins") {
      // رصيد عملات المزرعة مباشرة + سجل معاملة
      await tx.execute(sql`INSERT INTO wallet_balances ("userId", currency, amount, "updatedAt")
        SELECT ${userId}::integer, ${COIN}::varchar, 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM wallet_balances WHERE "userId" = ${userId} AND currency = ${COIN})`);
      await tx.execute(sql`UPDATE wallet_balances SET amount = amount + ${String(quantity)}, "updatedAt" = NOW() WHERE "userId" = ${userId} AND currency = ${COIN}`);
      await tx.execute(sql`INSERT INTO transactions ("transactionId", "userId", type, amount, currency, status) VALUES (${`WHEEL-${randomUUID().replace(/-/g, "")}`}, ${userId}, 'farm_earning', ${String(quantity)}, ${COIN}, 'completed')`);
    } else if (key === "gift_box") {
      await tx.execute(sql`INSERT INTO wheel_spin_grants ("userId", source, "sourceRef", spins) VALUES (${userId}, 'gift_box', ${String(spinRow.id)}, 1) ON CONFLICT (source, "sourceRef") DO NOTHING`);
      await addSpins(tx, userId, 1);
    } else {
      // المنتجات تظهر في «المخزن» من farm_productions (صف مجموع = وحدة واحدة). animalId=0: ليست من حيوان.
      // amount = سعر البيع الثابت لجائزة العجلة حتى يظهر في المخزن ويُباع به عند «بيع الكل»
      const sellAmount = WHEEL_PRODUCT_SELL_PRICE[key as keyof typeof WHEEL_PRODUCT_SELL_PRICE] ?? 0;
      await tx.execute(sql`INSERT INTO farm_productions ("userId", "animalId", "productType", "productName", amount, "producedAt", "collectedAt") VALUES (${userId}, 0, ${key}, ${meta.productName!}, ${String(sellAmount)}, NOW(), NOW())`);
    }

    const b = rowsOf(await tx.execute(sql`SELECT spins FROM wheel_spin_balances WHERE "userId" = ${userId}`))[0];
    return { result: toResult(spinRow), spins: Number(b?.spins ?? 0), replayed: false };
  });
}

export async function ackWheelSpin(userId: number, spinId: number) {
  const db: any = await getDbOrThrow();
  await ensureWheelSchema(db);
  await db.execute(sql`UPDATE wheel_spins SET "seenAt" = NOW() WHERE id = ${spinId} AND "userId" = ${userId} AND "seenAt" IS NULL`);
  return { success: true };
}

export async function listWheelSpinsAdmin(limit = 100) {
  const db: any = await getDbOrThrow();
  await ensureWheelSchema(db);
  const rows = rowsOf(await db.execute(sql`SELECT s.*, u.username, u.email FROM wheel_spins s LEFT JOIN users u ON u.id = s."userId" ORDER BY s.id DESC LIMIT ${Math.min(Math.max(limit, 1), 500)}`));
  return rows.map((r) => ({ ...toResult(r), userId: Number(r.userId), username: r.username as string | null, email: r.email as string | null }));
}
