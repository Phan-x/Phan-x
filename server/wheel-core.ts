/**
 * عجلة الحظ — المنطق الصرف (بلا اتصال بقاعدة البيانات) + إنشاء الجداول + منح الدورات عند الشحن.
 * يُستورد من db.ts (لمنح دورة الإحالة داخل معاملة اعتماد الإيداع) ومن wheel.ts (الدوران نفسه)،
 * ولا يستورد db.ts أبداً حتى لا تنشأ دائرة استيراد.
 */
import { sql } from "drizzle-orm";

/** عدد صحيح منتظم في [min, max) عبر Web Crypto (يعمل على Node وCloudflare Workers) مع رفض الانحياز. */
export function randomInt(min: number, max?: number): number {
  const lo = max === undefined ? 0 : min, hi = max === undefined ? min : max;
  const range = hi - lo;
  if (!Number.isInteger(range) || range <= 0 || range > 2 ** 32) throw new RangeError("bad random range");
  const limit = Math.floor(2 ** 32 / range) * range;
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) return lo + (buf[0] % range);
  }
}

export type WheelPrizeKey = "egg" | "sheep_milk" | "goat_milk" | "cow_milk" | "coins" | "gift_box";

/** أسعار بيع منتجات عجلة الحظ (عملات مزرعة) عند إضافتها للمخزن */
export const WHEEL_PRODUCT_SELL_PRICE: Readonly<Record<"egg" | "sheep_milk" | "goat_milk" | "cow_milk", number>> = {
  egg: 50,
  sheep_milk: 100,
  goat_milk: 125,
  cow_milk: 150,
};

/** نسب الفوز من 1000 (مجموعها 1000 بالضبط): بيض 75%، غنم 6.8%، ماعز 6.2%، بقر 5.7%، عملات 5.7%، هدية 0.6%. */
export const WHEEL_PRIZES: ReadonlyArray<{ key: WheelPrizeKey; weight: number; name: string; productName?: string }> = [
  { key: "egg", weight: 750, name: "بيضة", productName: "بيضة" },
  { key: "sheep_milk", weight: 68, name: "حليب الغنم", productName: "حليب الأغنام" },
  { key: "goat_milk", weight: 62, name: "حليب الماعز", productName: "حليب الماعز" },
  { key: "cow_milk", weight: 57, name: "حليب البقر", productName: "حليب الأبقار" },
  { key: "coins", weight: 57, name: "عملات المزرعة" },
  { key: "gift_box", weight: 6, name: "صندوق الهدية" },
];
export const WHEEL_TOTAL_WEIGHT = WHEEL_PRIZES.reduce((a, p) => a + p.weight, 0);
export const WHEEL_MAX_COINS = 200;

/** اختيار الجائزة. `rand(n)` يجب أن يرجع عدداً صحيحاً منتظماً في [0, n). الافتراضي: crypto.randomInt. */
export function pickWheelPrize(rand: (n: number) => number = (n) => randomInt(n)): WheelPrizeKey {
  let r = rand(WHEEL_TOTAL_WEIGHT);
  for (const p of WHEEL_PRIZES) {
    if (r < p.weight) return p.key;
    r -= p.weight;
  }
  return WHEEL_PRIZES[0].key; // غير قابل للوصول
}

/** كمية الجائزة: العملات عشوائية من 1 إلى 200؛ البقية 1. */
export function wheelPrizeQuantity(key: WheelPrizeKey, rand: (min: number, maxExclusive: number) => number = (a, b) => randomInt(a, b)): number {
  return key === "coins" ? rand(1, WHEEL_MAX_COINS + 1) : 1;
}

export const WHEEL_DDL: string[] = [
  `CREATE TABLE IF NOT EXISTS wheel_spin_balances ("userId" INTEGER PRIMARY KEY, spins INTEGER NOT NULL DEFAULT 0 CHECK (spins >= 0), "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW())`,
  `CREATE TABLE IF NOT EXISTS wheel_spin_grants (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, source VARCHAR(24) NOT NULL, "sourceRef" VARCHAR(64) NOT NULL, spins INTEGER NOT NULL DEFAULT 1, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS wheel_grants_source_unique ON wheel_spin_grants (source, "sourceRef")`,
  `CREATE INDEX IF NOT EXISTS wheel_grants_user_idx ON wheel_spin_grants ("userId", "createdAt")`,
  `CREATE TABLE IF NOT EXISTS wheel_spins (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, "requestId" VARCHAR(64) NOT NULL, "prizeKey" VARCHAR(24) NOT NULL, quantity INTEGER NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(), "seenAt" TIMESTAMP)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS wheel_spins_request_unique ON wheel_spins ("userId", "requestId")`,
  `CREATE INDEX IF NOT EXISTS wheel_spins_user_idx ON wheel_spins ("userId", "createdAt")`,
];

let wheelSchemaReady: Promise<void> | null = null;
/** ينشئ جداول العجلة مرة واحدة لكل عملية (IF NOT EXISTS، آمن للتكرار). */
export function ensureWheelSchema(db: any): Promise<void> {
  if (!wheelSchemaReady) {
    wheelSchemaReady = (async () => {
      for (const stmt of WHEEL_DDL) await db.execute(sql.raw(stmt));
    })().catch((e) => { wheelSchemaReady = null; throw e; });
  }
  return wheelSchemaReady;
}

export const rowsOf = (r: any): any[] => (Array.isArray(r) ? r : (r?.rows ?? []));

/** يضيف `spins` دورة لرصيد المستخدم (إنشاء الصف إن لم يوجد). */
export async function addSpins(tx: any, userId: number, spins: number): Promise<void> {
  await tx.execute(sql`INSERT INTO wheel_spin_balances ("userId", spins, "updatedAt") VALUES (${userId}, ${spins}, NOW())
    ON CONFLICT ("userId") DO UPDATE SET spins = wheel_spin_balances.spins + ${spins}, "updatedAt" = NOW()`);
}

/**
 * يُستدعى داخل معاملة شراء حيوان (buyFarmAnimal) بعد إنشاء الحيوان.
 * يمنح صاحب رابط الدعوة دورة واحدة فقط إذا:
 *  - المشتري مسجَّل عبر دعوة (referredById) وصاحب الدعوة موجود وغير محظور وليس نفس الشخص؛
 *  - هذا أول حيوان يشتريه المشتري (لا حيوان آخر له غير هذا)؛
 *  - لم تُمنح دورة عن هذا الصديق من قبل (فهرس فريد على (source, sourceRef) يضمن دورة واحدة لكل صديق حتى مع التزامن).
 * أي خطأ هنا لا يُفشل عملية الشراء (savepoint).
 */
export async function grantReferralSpinOnFirstAnimal(tx: any, purchase: { userId: number; animalId: number }): Promise<{ granted: boolean; reason?: string }> {
  try {
    return await tx.transaction(async (sp: any) => {
      await ensureWheelSchema(sp);
      const u = rowsOf(await sp.execute(sql`SELECT "referredById" FROM users WHERE id = ${purchase.userId} LIMIT 1`))[0];
      const referrerId = u?.referredById == null ? null : Number(u.referredById);
      if (!referrerId || referrerId === purchase.userId) return { granted: false, reason: "no_referrer" };
      const ref = rowsOf(await sp.execute(sql`SELECT id, "isBanned" FROM users WHERE id = ${referrerId} LIMIT 1`))[0];
      if (!ref || ref.isBanned) return { granted: false, reason: "referrer_unavailable" };
      const prior = rowsOf(await sp.execute(sql`SELECT COUNT(*)::int AS c FROM farm_animals WHERE "userId" = ${purchase.userId} AND id <> ${purchase.animalId}`))[0];
      if (Number(prior?.c ?? 0) > 0) return { granted: false, reason: "not_first_animal" };
      const ins = rowsOf(await sp.execute(sql`INSERT INTO wheel_spin_grants ("userId", source, "sourceRef", spins) VALUES (${referrerId}, 'referral', ${String(purchase.userId)}, 1) ON CONFLICT (source, "sourceRef") DO NOTHING RETURNING id`));
      if (!ins.length) return { granted: false, reason: "already_granted" };
      await addSpins(sp, referrerId, 1);
      return { granted: true };
    });
  } catch (e) {
    console.error("[wheel] referral spin grant failed (purchase unaffected):", e instanceof Error ? e.message : e);
    return { granted: false, reason: "error" };
  }
}
