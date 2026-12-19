/**
 * منطق محفظة اللاعب (الخادم فقط).
 *
 * قواعد الأمان:
 *  - العميل لا يرسل أي رصيد؛ يرسل مبلغاً مطلوباً فقط، والخادم هو من يخصم ويضيف داخل معاملة قاعدة بيانات واحدة.
 *  - الخصم مشروط (amount >= المطلوب) داخل UPDATE واحد، فلا يمكن أن يصبح الرصيد سالباً حتى مع طلبين متزامنين.
 *  - كل عملية تحويل تحمل idempotencyKey فريداً لكل مستخدم؛ إعادة إرسال الطلب نفسه لا تُنفَّذ مرتين.
 *  - رقم المعاملة TXID فريد لكل شبكة (فهرس فريد في قاعدة البيانات)، فلا يمكن استخدام نفس التحويل لطلبي إيداع.
 *  - طلب الإيداع يبقى «قيد الانتظار» ولا يُضاف رصيد إلا عند اعتماد الإدارة بعد التحقق من وصول التحويل فعلياً
 *    (approveDeposit في db.ts). لا توجد إضافة تلقائية للرصيد من العميل.
 *  - تحويل عملات المزرعة إلى USDT والسحب: غير مفعّلين (انظر WALLET_CASHOUT) ويرفضهما الخادم برسالة واضحة.
 */
import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { depositRequests, transactions, users, walletBalances, withdrawalRequests } from "../drizzle/schema";
import { COINS_PER_USDT, getDb } from "./db";
import { DEPOSIT_ADDRESSES } from "../constants/receive-addresses";
import { NETWORKS } from "../constants/networks";

export const COIN = "COIN";
export const USDT = "USDT";

/** رسوم تحويل عملات المزرعة إلى USDT (٥٪) — تُعرض في الواجهة وتُطبَّق عند تفعيل هذه العملية فقط. */
export const COIN_TO_USDT_FEE_PERCENT = 5;
export const MIN_DEPOSIT_USDT = 1;
export const MAX_DEPOSIT_USDT = 1_000_000;
export const MIN_CONVERT_USDT = 0.01;
const MAX_PENDING_DEPOSITS = 5;

/**
 * مفتاح تشغيل عمليات إخراج الأموال (عملات → USDT، وسحب USDT).
 * مغلق عمداً: لا يوجد في المشروع نظام إرسال حقيقي على السلسلة ولا احتياطي مُتحقَّق منه (انظر FARM_SETUP.md،
 * «Important release condition»). لا تُفعِّله قبل ربطه بنظام دفع حقيقي ومراجعة قانونية/مالية.
 */
export const WALLET_CASHOUT = {
  enabled: false as boolean,
  message:
    "التحويل إلى USDT والسحب غير متاحين حالياً: نظام الدفع الحقيقي غير مُفعّل بعد. لم يُخصم أي رصيد.",
};

const bad = (message: string): never => {
  throw new TRPCError({ code: "BAD_REQUEST", message });
};

/* ---------- حساب عشري دقيق (8 خانات) بدون floats ---------- */
const SCALE = 10n ** 8n;
export function toScaled8(raw: string): bigint {
  const m = /^(\d{1,12})(?:\.(\d{1,8}))?$/.exec(String(raw).trim());
  if (!m) return bad("المبلغ غير صالح");
  return BigInt(m[1]) * SCALE + BigInt((m[2] ?? "").padEnd(8, "0") || "0");
}
export function fromScaled8(v: bigint): string {
  return `${v / SCALE}.${String(v % SCALE).padStart(8, "0")}`;
}
/** ما يصل للاعب بعد خصم نسبة مئوية (تقريب لأسفل لصالح النظام). */
export function applyFee(amount: bigint, percent: number): { fee: bigint; net: bigint } {
  const fee = (amount * BigInt(Math.round(percent * 100)) + 9999n) / 10000n; // تقريب الرسوم لأعلى
  return { fee, net: amount - fee };
}

/* ---------- جداول مساعدة (جداول جديدة فقط — لا نعدّل الجداول القائمة) ---------- */
let schemaPromise: Promise<void> | null = null;
const DDL = [
  `CREATE TABLE IF NOT EXISTS wallet_conversions (
     id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, direction VARCHAR(24) NOT NULL,
     "fromCurrency" VARCHAR(16) NOT NULL, "fromAmount" NUMERIC(24,8) NOT NULL,
     "toCurrency" VARCHAR(16) NOT NULL, "toAmount" NUMERIC(24,8) NOT NULL,
     fee NUMERIC(24,8) NOT NULL DEFAULT 0, rate NUMERIC(24,8) NOT NULL,
     "idempotencyKey" VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'completed',
     "createdAt" TIMESTAMP NOT NULL DEFAULT NOW())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS wallet_conv_idem_unique ON wallet_conversions ("userId", "idempotencyKey")`,
  `CREATE INDEX IF NOT EXISTS wallet_conv_user_idx ON wallet_conversions ("userId", "createdAt")`,
  `CREATE TABLE IF NOT EXISTS deposit_txids (
     "depositRequestId" INTEGER PRIMARY KEY, "userId" INTEGER NOT NULL,
     network VARCHAR(32) NOT NULL, txid VARCHAR(128) NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW())`,
  `CREATE UNIQUE INDEX IF NOT EXISTS deposit_txids_unique ON deposit_txids (network, lower(txid))`,
];
export async function ensureWalletSchema(db: any) {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      for (const stmt of DDL) await db.execute(sql.raw(stmt));
    })().catch((e) => {
      schemaPromise = null;
      throw e;
    });
  }
  return schemaPromise;
}

async function dbOrThrow() {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "قاعدة البيانات غير متاحة" });
  await ensureWalletSchema(db);
  return db;
}

function pgCode(err: any): string | undefined {
  return err?.code ?? err?.cause?.code;
}

/* ---------- الإعدادات العامة التي تعرضها الواجهة ---------- */
export function getWalletConfig() {
  const depositNetworks = NETWORKS.filter((n) => !n.internal && DEPOSIT_ADDRESSES[n.code]).map((n) => ({
    code: n.code,
    name: n.name,
    chain: n.chain,
    address: DEPOSIT_ADDRESSES[n.code],
  }));
  return {
    coinsPerUsdt: Number(COINS_PER_USDT),
    coinToUsdtFeePercent: COIN_TO_USDT_FEE_PERCENT,
    usdtToCoinFeePercent: 0,
    minConvertUsdt: MIN_CONVERT_USDT,
    minDepositUsdt: MIN_DEPOSIT_USDT,
    maxDepositUsdt: MAX_DEPOSIT_USDT,
    depositNetworks,
    cashout: { enabled: WALLET_CASHOUT.enabled, message: WALLET_CASHOUT.message },
  };
}

/* ---------- USDT → عملات المزرعة (بدون أي خصم) ---------- */
export async function convertUsdtToCoins(userId: number, usdtRaw: string, idempotencyKey: string) {
  const db = await dbOrThrow();
  const usdt = toScaled8(usdtRaw);
  if (usdt < toScaled8(String(MIN_CONVERT_USDT))) bad(`الحد الأدنى للتحويل ${MIN_CONVERT_USDT} USDT`);
  const coins = usdt * COINS_PER_USDT;
  const usdtStr = fromScaled8(usdt);
  const coinsStr = fromScaled8(coins);

  return db.transaction(async (tx) => {
    // قفل صف المستخدم: يُسلسل العمليات المتزامنة لنفس اللاعب (ويمنع سباق إنشاء صف الرصيد الأول).
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");

    const done = (
      await tx.execute(
        sql`SELECT "fromAmount", "toAmount" FROM wallet_conversions WHERE "userId" = ${userId} AND "idempotencyKey" = ${idempotencyKey} LIMIT 1`,
      )
    ) as any;
    const prev = (Array.isArray(done) ? done : done?.rows ?? [])[0];
    if (prev) return { success: true as const, duplicate: true, usdt: String(prev.fromAmount), coins: String(prev.toAmount) };

    const debited = await tx
      .update(walletBalances)
      .set({ amount: sql`${walletBalances.amount} - ${usdtStr}`, updatedAt: new Date() })
      .where(and(eq(walletBalances.userId, userId), eq(walletBalances.currency, USDT), gte(walletBalances.amount, usdtStr)))
      .returning({ id: walletBalances.id });
    if (!debited.length) bad("رصيد USDT غير كافٍ");

    const coinRow = (
      await tx.select().from(walletBalances).where(and(eq(walletBalances.userId, userId), eq(walletBalances.currency, COIN))).limit(1)
    )[0];
    if (coinRow) {
      await tx.update(walletBalances).set({ amount: sql`${walletBalances.amount} + ${coinsStr}`, updatedAt: new Date() }).where(eq(walletBalances.id, coinRow.id));
    } else {
      await tx.insert(walletBalances).values({ userId, currency: COIN, amount: coinsStr });
    }

    await tx.execute(
      sql`INSERT INTO wallet_conversions ("userId", direction, "fromCurrency", "fromAmount", "toCurrency", "toAmount", fee, rate, "idempotencyKey")
          VALUES (${userId}, 'usdt_to_coin', 'USDT', ${usdtStr}, 'COIN', ${coinsStr}, 0, ${fromScaled8(COINS_PER_USDT * SCALE)}, ${idempotencyKey})`,
    );
    await tx.insert(transactions).values({
      transactionId: `CNV-${randomUUID().replace(/-/g, "")}`,
      userId,
      type: "transfer",
      amount: usdtStr,
      currency: USDT,
      status: "completed",
    });
    return { success: true as const, duplicate: false, usdt: usdtStr, coins: coinsStr };
  });
}

/* ---------- طلب إيداع مع TXID (لا يُضاف رصيد إلا باعتماد الإدارة) ---------- */
export async function createDepositWithTxid(input: { userId: number; amount: number; network: string; txid?: string }) {
  const db = await dbOrThrow();
  const network = input.network.toUpperCase();
  if (!DEPOSIT_ADDRESSES[network]) bad("شبكة الإيداع غير مدعومة");
  if (!Number.isFinite(input.amount) || input.amount < MIN_DEPOSIT_USDT || input.amount > MAX_DEPOSIT_USDT)
    bad(`مبلغ الإيداع يجب أن يكون بين ${MIN_DEPOSIT_USDT} و ${MAX_DEPOSIT_USDT} USDT`);
  const txid = input.txid?.trim();
  if (txid && !/^(0x)?[A-Za-z0-9]{16,120}$/.test(txid)) bad("رقم المعاملة TXID غير صالح");

  try {
    return await db.transaction(async (tx) => {
      await tx.select({ id: users.id }).from(users).where(eq(users.id, input.userId)).for("update");
      const pending = (
        (await tx.execute(
          sql`SELECT COUNT(*)::int AS c FROM deposit_requests WHERE "userId" = ${input.userId} AND status = 'pending'`,
        )) as any
      );
      const count = Number((Array.isArray(pending) ? pending : pending?.rows ?? [])[0]?.c ?? 0);
      if (count >= MAX_PENDING_DEPOSITS) bad("لديك طلبات إيداع كثيرة قيد المراجعة. انتظر اعتمادها أولاً.");

      const row = (
        await tx
          .insert(depositRequests)
          .values({ userId: input.userId, currency: USDT, amount: input.amount.toFixed(8), network, paymentMethod: "on-chain-transfer" })
          .returning({ id: depositRequests.id })
      )[0];
      if (txid) {
        await tx.execute(
          sql`INSERT INTO deposit_txids ("depositRequestId", "userId", network, txid) VALUES (${row.id}, ${input.userId}, ${network}, ${txid})`,
        );
      }
      return { id: row.id, status: "pending" as const };
    });
  } catch (err: any) {
    if (pgCode(err) === "23505") bad("رقم المعاملة هذا مستخدم مسبقاً في طلب آخر");
    throw err;
  }
}

/* ---------- سجل العمليات الموحّد ---------- */
export type HistoryItem = {
  id: string;
  kind: "deposit" | "withdrawal" | "coin_to_usdt" | "usdt_to_coin";
  amount: string;
  currency: string;
  fee: string;
  net: string | null;
  status: "pending" | "completed" | "rejected";
  network: string | null;
  txid: string | null;
  createdAt: string;
};

export async function getWalletHistory(userId: number): Promise<HistoryItem[]> {
  const db = await dbOrThrow();
  const [deps, wds, convs, txids] = await Promise.all([
    db.select().from(depositRequests).where(eq(depositRequests.userId, userId)).orderBy(desc(depositRequests.createdAt)).limit(100),
    db.select().from(withdrawalRequests).where(eq(withdrawalRequests.userId, userId)).orderBy(desc(withdrawalRequests.createdAt)).limit(100),
    db.execute(sql`SELECT * FROM wallet_conversions WHERE "userId" = ${userId} ORDER BY "createdAt" DESC LIMIT 100`) as Promise<any>,
    db.execute(sql`SELECT "depositRequestId", txid FROM deposit_txids WHERE "userId" = ${userId}`) as Promise<any>,
  ]);
  const rows = (r: any): any[] => (Array.isArray(r) ? r : r?.rows ?? []);
  const txidBy = new Map<number, string>(rows(txids).map((t) => [Number(t.depositRequestId), String(t.txid)]));
  const mapStatus = (s: string): HistoryItem["status"] => (s === "approved" || s === "completed" ? "completed" : s === "rejected" ? "rejected" : "pending");

  const out: HistoryItem[] = [
    ...deps.map((d): HistoryItem => ({
      id: `dep-${d.id}`, kind: "deposit", amount: d.amount, currency: USDT, fee: "0", net: d.amount,
      status: mapStatus(d.status), network: d.network ?? null, txid: txidBy.get(d.id) ?? null, createdAt: d.createdAt.toISOString(),
    })),
    ...wds.map((w): HistoryItem => ({
      id: `wd-${w.id}`, kind: "withdrawal", amount: w.amount, currency: w.currency, fee: "0", net: null,
      status: mapStatus(w.status), network: w.network ?? null, txid: null, createdAt: w.createdAt.toISOString(),
    })),
    ...rows(convs).map((c): HistoryItem => ({
      id: `cv-${c.id}`, kind: c.direction === "coin_to_usdt" ? "coin_to_usdt" : "usdt_to_coin",
      amount: String(c.fromAmount), currency: String(c.fromCurrency), fee: String(c.fee), net: String(c.toAmount),
      status: mapStatus(String(c.status)), network: null, txid: null, createdAt: new Date(c.createdAt).toISOString(),
    })),
  ];
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 150);
}
