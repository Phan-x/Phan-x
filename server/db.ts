import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { AsyncLocalStorage } from "node:async_hooks";

import {
  and,
  desc,
  eq,
  gte,
  inArray,
  like,
  or,
  sql,
} from "drizzle-orm";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import {
  InsertUser,
  auditLogs,
  depositRequests,
  farmAnimalCatalog,
  farmAnimals,
  farmCropFields,
  farmCropStock,
  farmCureGrants,
  farmProductions,
  notificationReads,
  notifications,
  referralRewards,
  transactions,
  tradeContracts,
  tradePayouts,
  users,
  walletBalances,
  withdrawalRequests,
} from "../drizzle/schema";

import { ENV } from "./_core/env";
import { TRADE_DAILY_RATE } from "../constants/cwaax";
import { ensureMissionSchema, recordMissionAction } from "./missions";
import { ensureWheelSchema, grantReferralSpinOnFirstAnimal } from "./wheel-core";

let _db: ReturnType<typeof drizzle> | null = null;
let _databaseUrl = "";

type PgClient = ReturnType<typeof postgres>;
type Db = ReturnType<typeof drizzle>;

/*
 * Cloudflare Workers forbid re-using a network connection that was opened
 * by a different request ("Cannot perform I/O on behalf of a different
 * request"). A module-level client shared between fetch requests and the
 * cron job makes a request wait forever on a socket owned by another
 * request; Cloudflare then kills it and returns its own HTML error page
 * — which the app reports as `Unexpected token '<', "<!DOCTYPE"...`.
 *
 * The fix (per Cloudflare's Hyperdrive guidance) is one client PER
 * request/invocation. Hyperdrive is the real connection pool, so creating
 * a postgres.js client per request is cheap.
 */
type DbScope = { db: Db; clients: PgClient[]; url: string };
const dbScope = new AsyncLocalStorage<DbScope>();

function openClient(url: string): { client: PgClient; db: Db } {
  const client = postgres(url, {
    prepare: false, // Supabase transaction pooler (PgBouncer)
    max: 3,
    idle_timeout: 20,
    connect_timeout: 10,
    max_lifetime: 60 * 30,
  });
  return { client, db: drizzle(client) };
}

/** Run `fn` (one Worker fetch/scheduled invocation) with its own DB client. */
export async function runWithDatabase<T>(
  databaseUrl: string,
  fn: () => Promise<T>,
  ctx?: { waitUntil(promise: Promise<unknown>): void },
): Promise<T> {
  const { client, db } = openClient(databaseUrl);
  const scope: DbScope = { db, clients: [client], url: databaseUrl };
  try {
    return await dbScope.run(scope, fn);
  } finally {
    const closing = Promise.allSettled(
      scope.clients.map((c) => c.end({ timeout: 5 })),
    );
    if (ctx) ctx.waitUntil(closing);
  }
}

export function configureDatabase(databaseUrl: string) {
  if (databaseUrl && databaseUrl !== _databaseUrl) {
    _databaseUrl = databaseUrl;
    _db = null;
  }
}

export async function getDb() {
  const scoped = dbScope.getStore();
  if (scoped) {
    return scoped.db;
  }

  if (_db) {
    return _db;
  }

  const databaseUrl =
    _databaseUrl ||
    process.env.DATABASE_URL ||
    ENV.databaseUrl;

  if (!databaseUrl) {
    console.warn(
      "[Database] DATABASE_URL is not configured",
    );

    return null;
  }

  try {
    /*
     * Supabase Transaction Pooler uses PgBouncer
     * in transaction mode.
     *
     * Prepared statements must therefore be disabled.
     *
     * Hyperdrive already maintains a shared connection pool at the
     * edge, so each Worker isolate only needs a handful of local
     * connections. Keeping `max` low avoids hitting Supabase's
     * connection limit when many isolates run in parallel, which is
     * what caused intermittent "Failed query" errors during login.
     */
    const client = postgres(databaseUrl, {
      prepare: false,
      max: 3,
      idle_timeout: 20,
      connect_timeout: 10,
      max_lifetime: 60 * 30,
    });

    _db = drizzle(client);

    console.log(
      "[Database] PostgreSQL connection initialized",
    );

    return _db;
  } catch (error) {
    console.error(
      "[Database] Failed to initialize connection:",
      error,
    );

    _db = null;

    return null;
  }
}

/* =========================
   USERS
========================= */

export async function upsertUser(
  user: InsertUser,
): Promise<void> {
  if (!user.openId) {
    throw new Error(
      "User openId is required for upsert",
    );
  }

  const db = await getDb();

  if (!db) {
    throw new Error(
      "Database is not available",
    );
  }

  const values: InsertUser = {
    openId: user.openId,
  };

  const updateSet: Record<
    string,
    unknown
  > = {};

  for (const field of [
    "name",
    "username",
    "email",
    "loginMethod",
    "passwordHash",
  ] as const) {
    if (user[field] !== undefined) {
      values[field] =
        user[field] ?? null;

      updateSet[field] =
        user[field] ?? null;
    }
  }

  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn =
      user.lastSignedIn;

    updateSet.lastSignedIn =
      user.lastSignedIn;
  }

  if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  } else if (
    user.openId === ENV.ownerOpenId
  ) {
    values.role = "admin";
    updateSet.role = "admin";
  }

  if (!values.lastSignedIn) {
    values.lastSignedIn = new Date();
  }

  if (!Object.keys(updateSet).length) {
    updateSet.lastSignedIn =
      new Date();
  }

  updateSet.updatedAt =
    new Date();

  await db
    .insert(users)
    .values(values)
    .onConflictDoUpdate({
      target: users.openId,
      set: updateSet,
    });
}

/*
 * Transient network/connection failures between the Worker and
 * Hyperdrive (e.g. a pooled connection that Supabase closed while
 * idle) can make a single query fail even though the database itself
 * is healthy. A single retry does not always land on a healthy
 * connection when Supabase is under momentary pressure — this was
 * observed to surface as a misleading "not admin (10002)" error on
 * admin actions, because a fully-exhausted retry gets swallowed by
 * createContext() and treated as "no session". Retrying up to 3
 * times total, with a short increasing delay, gives the postgres.js
 * client more chances to open a fresh, healthy connection before we
 * give up and let the real error propagate.
 */
const DB_RETRY_ATTEMPTS = 3;
const DB_RETRY_DELAY_MS = 150;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withDbRetry<T>(operation: () => Promise<T>): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= DB_RETRY_ATTEMPTS; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const isLastAttempt = attempt === DB_RETRY_ATTEMPTS;

      console.warn(
        `[Database] Query failed (attempt ${attempt}/${DB_RETRY_ATTEMPTS})${isLastAttempt ? ", giving up:" : ", retrying:"}`,
        error instanceof Error ? error.message : error,
      );

      if (!isLastAttempt) {
        await delay(DB_RETRY_DELAY_MS * attempt);
      }
    }
  }

  throw lastError;
}

/*
 * Retries a DB operation and, after a failure, opens a brand-new client so
 * the next attempt does not reuse a dead connection. Used on the login /
 * registration / session-lookup path.
 */
async function withFreshDbRetry<T>(
  operation: (db: Db) => Promise<T>,
): Promise<T | undefined> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= DB_RETRY_ATTEMPTS; attempt++) {
    try {
      const db = await getDb();
      if (!db) return undefined;
      return await operation(db);
    } catch (error) {
      lastError = error;
      console.warn(
        `[Database] Query failed (attempt ${attempt}/${DB_RETRY_ATTEMPTS}):`,
        error instanceof Error ? error.message : error,
      );

      // Drop the (possibly dead) client so the next attempt reconnects.
      const scoped = dbScope.getStore();
      if (scoped) {
        const fresh = openClient(scoped.url);
        scoped.clients.push(fresh.client);
        scoped.db = fresh.db;
      } else {
        _db = null;
      }

      if (attempt < DB_RETRY_ATTEMPTS) {
        await delay(DB_RETRY_DELAY_MS * attempt);
      }
    }
  }

  throw lastError;
}

export async function getUserByEmailOrUsername(
  identifier: string,
) {
  return withFreshDbRetry(async (db) => (
    await db
      .select()
      .from(users)
      .where(
        or(
          eq(users.email, identifier.toLowerCase()),
          eq(users.username, identifier),
          eq(users.phone, identifier),
        ),
      )
      .limit(1)
  )[0]);
}

export async function getUserByEmail(
  email: string,
) {
  return withFreshDbRetry(async (db) => (
    await db.select().from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1)
  )[0]);
}

export async function getUserByPhone(
  phone: string,
) {
  return withFreshDbRetry(async (db) => (
    await db.select().from(users)
      .where(eq(users.phone, phone))
      .limit(1)
  )[0]);
}

export async function getUserByUsername(
  username: string,
) {
  return withFreshDbRetry(async (db) => (
    await db.select().from(users)
      .where(eq(users.username, username))
      .limit(1)
  )[0]);
}

export async function getUserByReferralCode(
  code: string,
) {
  return withFreshDbRetry(async (db) => (
    await db.select().from(users)
      .where(eq(users.referralCode, code.trim().toUpperCase()))
      .limit(1)
  )[0]);
}

// Charset avoids visually-ambiguous characters (0/O, 1/I/L) so codes are
// easy to read aloud and type back in by hand.
const REFERRAL_CODE_CHARSET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function randomReferralSuffix(length: number): string {
  let out = "";
  for (let i = 0; i < length; i++) {
    out += REFERRAL_CODE_CHARSET[Math.floor(Math.random() * REFERRAL_CODE_CHARSET.length)];
  }
  return out;
}

/**
 * Generates a short, random, brand-prefixed referral code (e.g.
 * "CW-7F3K9Q") that carries no personal information (unlike the old
 * username-derived format), and makes sure it isn't already taken.
 */
async function generateUniqueReferralCode(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    // Codes get a touch longer on retry, in the extremely unlikely event
    // of repeated collisions, so this always terminates with something unique.
    const code = `CW-${randomReferralSuffix(6 + Math.floor(attempt / 3))}`;
    if (!(await getUserByReferralCode(code))) return code;
  }
  // Practically unreachable, but guarantees a unique value regardless.
  return `CW-${randomReferralSuffix(10)}`;
}

export async function createLocalUser(
  data: {
    name: string;
    username: string;
    email: string;
    passwordHash: string;
    referralCode?: string;
    phone?: string;
  },
) {
  // Generated once, outside the retry loop, so a retry can detect whether
  // an earlier attempt already committed (idempotent insert).
  const openId = `local_${randomUUID()}`;

  // The user's own referral code is a short random code (e.g. "CW-7F3K9Q"),
  // not derived from their username, so it doesn't leak it to strangers.
  const ownReferralCode = await generateUniqueReferralCode();

  let referredById: number | undefined;

  if (data.referralCode?.trim()) {
    const inviter = await getUserByReferralCode(data.referralCode);
    if (inviter) {
      referredById = inviter.id;
    }
  }

  const user = await withFreshDbRetry(async (db) => {
    const existing = (
      await db.select().from(users).where(eq(users.openId, openId)).limit(1)
    )[0];
    if (existing) return existing;

    const inserted = await db
      .insert(users)
      .values({
        openId,
        name: data.name,
        username: data.username,
        email: data.email.toLowerCase(),
        phone: data.phone || undefined,
        passwordHash: data.passwordHash,
        loginMethod: "email",
        role: "user",
        referralCode: ownReferralCode,
        referredById,
      })
      .returning({ id: users.id });

    const id = inserted[0]?.id ?? 0;

    return (
      await db.select().from(users).where(eq(users.id, id)).limit(1)
    )[0];
  });

  if (!user) throw new Error("Database not available");
  return user;
}

export async function getUserByOpenId(
  openId: string,
) {
  return withFreshDbRetry(async (db) => (
    await db.select().from(users)
      .where(eq(users.openId, openId))
      .limit(1)
  )[0]);
}

export async function updateUserLastSignedIn(
  userId: number,
) {
  const db = await getDb();

  if (!db) {
    return;
  }

  await db
    .update(users)
    .set({
      lastSignedIn: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

export async function updateUserPassword(
  userId: number,
  passwordHash: string,
) {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Database not available",
    );
  }

  await db
    .update(users)
    .set({
      passwordHash,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

/* =========================
   ADMIN USERS
========================= */

export async function listUsers(
  search?: string,
) {
  const db = await getDb();

  if (!db) {
    return [];
  }

  const term = search?.trim();
  const pattern = term ? `%${term}%` : null;

  const rows = await (pattern
    ? db
        .select()
        .from(users)
        .where(
          or(
            like(users.name, pattern),
            like(users.username, pattern),
            like(users.email, pattern),
            like(users.openId, pattern),
          ),
        )
        .orderBy(desc(users.createdAt))
    : db.select().from(users).orderBy(desc(users.createdAt)));

  if (!rows.length) {
    return [];
  }

  const ids = rows.map((u) => u.id);

  // Direct (level-1) referral count per user, in a single grouped query
  // instead of one query per row.
  const referralCounts = await db
    .select({
      referredById: users.referredById,
      count: sql<string>`count(*)`,
    })
    .from(users)
    .where(inArray(users.referredById, ids))
    .groupBy(users.referredById);

  const referralCountMap = new Map<number, number>();
  for (const row of referralCounts) {
    if (row.referredById != null) {
      referralCountMap.set(row.referredById, Number(row.count));
    }
  }

  // Total referral earnings (all 3 levels combined) per user.
  const earnings = await db
    .select({
      referrerId: referralRewards.referrerId,
      total: sql<string>`coalesce(sum(${referralRewards.commission}), 0)`,
    })
    .from(referralRewards)
    .where(inArray(referralRewards.referrerId, ids))
    .groupBy(referralRewards.referrerId);

  const earningsMap = new Map<number, number>();
  for (const row of earnings) {
    earningsMap.set(row.referrerId, Number(row.total));
  }

  // Wallet balances per user (small table, fine to fetch in bulk).
  const balances = await db
    .select()
    .from(walletBalances)
    .where(and(inArray(walletBalances.userId, ids), inArray(walletBalances.currency, [...ALLOWED_CURRENCIES])));

  const balanceMap = new Map<number, { currency: string; amount: string }[]>();
  for (const b of balances) {
    const list = balanceMap.get(b.userId) ?? [];
    list.push({ currency: b.currency, amount: b.amount });
    balanceMap.set(b.userId, list);
  }

  return rows.map((u) => ({
    ...u,
    directReferrals: referralCountMap.get(u.id) ?? 0,
    totalReferralEarnings: earningsMap.get(u.id) ?? 0,
    balances: balanceMap.get(u.id) ?? [],
  }));
}

/* =========================
   ADMIN: USER DETAIL
========================= */

export async function getAdminUserDetail(userId: number) {
  const db = await getDb();

  if (!db) {
    return null;
  }

  const user = (
    await db.select().from(users).where(eq(users.id, userId)).limit(1)
  )[0];

  if (!user) {
    return null;
  }

  const [referral, balances, recentTransactions, invitedBy] = await Promise.all([
    getReferralStats(userId),
    db
      .select()
      .from(walletBalances)
      .where(and(eq(walletBalances.userId, userId), inArray(walletBalances.currency, [...ALLOWED_CURRENCIES]))),
    db
      .select()
      .from(transactions)
      .where(eq(transactions.userId, userId))
      .orderBy(desc(transactions.createdAt))
      .limit(20),
    // من دعا هذا المستخدم (إن وُجد referredById)
    user.referredById
      ? db
          .select({
            id: users.id,
            name: users.name,
            username: users.username,
            email: users.email,
            referralCode: users.referralCode,
          })
          .from(users)
          .where(eq(users.id, user.referredById))
          .limit(1)
          .then((rows) => rows[0] ?? null)
      : Promise.resolve(null),
  ]);

  return { user, referral, balances, recentTransactions, invitedBy };
}

/* =========================
   ADMIN: BAN / UNBAN
========================= */

export async function banUser(userId: number, reason?: string) {
  const db = await getDb();

  if (!db) {
    throw new Error("Database not available");
  }

  await db
    .update(users)
    .set({
      isBanned: true,
      bannedReason: reason ?? null,
      bannedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

export async function unbanUser(userId: number) {
  const db = await getDb();

  if (!db) {
    throw new Error("Database not available");
  }

  await db
    .update(users)
    .set({
      isBanned: false,
      bannedReason: null,
      bannedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

/* =========================
   GLOBAL WITHDRAWAL LOCK (all users, timed)
   يُخزَّن في جدول app_settings (يُنشأ تلقائياً عند أول استخدام، بدون migration)
========================= */

const GLOBAL_LOCK_KEY = "global_withdrawal_lock_until";
let settingsTableReady = false;

async function ensureSettingsTable(db: any) {
  if (settingsTableReady) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS app_settings (
      key text PRIMARY KEY,
      value text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  settingsTableReady = true;
}

/**
 * القفل العام يسري فقط على الحسابات التي أُنشئت قبل لحظة تفعيله (lockedAt).
 * أي حساب جديد يُنشأ بعد التفعيل لا يتأثر ويسحب بشكل طبيعي.
 * يرجع { until, lockedAt } إن كان القفل ساري المفعول، وإلا null.
 */
export async function getGlobalWithdrawalLock(): Promise<{ until: Date; lockedAt: Date } | null> {
  const db = await getDb();
  if (!db) return null;
  try {
    await ensureSettingsTable(db);
    const rows: any = await db.execute(
      sql`SELECT value FROM app_settings WHERE key = ${GLOBAL_LOCK_KEY} LIMIT 1`,
    );
    const list = Array.isArray(rows) ? rows : rows?.rows ?? [];
    const value = list[0]?.value;
    if (!value) return null;
    let until: Date;
    let lockedAt: Date;
    try {
      const parsed = JSON.parse(value);
      until = new Date(parsed.until);
      lockedAt = new Date(parsed.lockedAt);
    } catch {
      until = new Date(value); // صيغة قديمة: تاريخ فقط
      lockedAt = new Date(until.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
    return until.getTime() > Date.now() ? { until, lockedAt } : null;
  } catch (error) {
    console.error("[globalWithdrawalLock] read failed", error);
    return null;
  }
}

export async function setGlobalWithdrawalLock(days: number): Promise<Date> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureSettingsTable(db);
  const lockedAt = new Date();
  const until = new Date(lockedAt.getTime() + days * 24 * 60 * 60 * 1000);
  const payload = JSON.stringify({ until: until.toISOString(), lockedAt: lockedAt.toISOString() });
  await db.execute(sql`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (${GLOBAL_LOCK_KEY}, ${payload}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
  `);
  await db.execute(sql`DELETE FROM app_settings WHERE key LIKE 'global_lock_exempt:%'`);
  return until;
}

/** مستخدمون فتح لهم الأدمن السحب بشكل خاص أثناء القفل العام */
export async function getGlobalLockExemptIds(): Promise<Set<number>> {
  const db = await getDb();
  const ids = new Set<number>();
  if (!db) return ids;
  try {
    await ensureSettingsTable(db);
    const rows: any = await db.execute(sql`SELECT key FROM app_settings WHERE key LIKE 'global_lock_exempt:%'`);
    const list = Array.isArray(rows) ? rows : rows?.rows ?? [];
    for (const r of list) {
      const id = Number(String(r.key).split(":")[1]);
      if (Number.isFinite(id)) ids.add(id);
    }
  } catch (error) {
    console.error("[globalLockExempt] read failed", error);
  }
  return ids;
}

export async function setGlobalLockExempt(userId: number, exempt: boolean) {
  const db = await getDb();
  if (!db) return;
  await ensureSettingsTable(db);
  const key = `global_lock_exempt:${userId}`;
  if (exempt) {
    await db.execute(sql`
      INSERT INTO app_settings (key, value, updated_at) VALUES (${key}, ${"1"}, now())
      ON CONFLICT (key) DO UPDATE SET updated_at = now()
    `);
  } else {
    await db.execute(sql`DELETE FROM app_settings WHERE key = ${key}`);
  }
}

export async function clearGlobalWithdrawalLock() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureSettingsTable(db);
  await db.execute(sql`DELETE FROM app_settings WHERE key = ${GLOBAL_LOCK_KEY}`);
  await db.execute(sql`DELETE FROM app_settings WHERE key LIKE 'global_lock_exempt:%'`);
}

export async function lockWithdrawal(userId: number) {
  const db = await getDb();

  if (!db) {
    throw new Error("Database not available");
  }

  await db
    .update(users)
    .set({
      withdrawalLocked: true,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));
}

export async function unlockWithdrawal(userId: number) {
  const db = await getDb();

  if (!db) {
    throw new Error("Database not available");
  }

  await db
    .update(users)
    .set({
      withdrawalLocked: false,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId));

  // احذف مدة القفل المؤقت (إن وُجدت)، واستثنِ الحساب من القفل العام إن كان فعّالاً
  try {
    await ensureSettingsTable(db);
    await db.execute(sql`DELETE FROM app_settings WHERE key = ${`user_withdrawal_lock_until:${userId}`}`);
    if (await getGlobalWithdrawalLock()) await setGlobalLockExempt(userId, true);
  } catch (error) {
    console.error("[unlockWithdrawal] clear timed lock failed", error);
  }
}

/** قفل سحب مستخدم واحد لعدد أيام محدد، ثم ينفتح تلقائياً */
export async function lockWithdrawalTimed(userId: number, days: number): Promise<Date> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureSettingsTable(db);
  const until = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  await db.execute(sql`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (${`user_withdrawal_lock_until:${userId}`}, ${until.toISOString()}, now())
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
  `);
  await db.update(users).set({ withdrawalLocked: true, updatedAt: new Date() }).where(eq(users.id, userId));
  await setGlobalLockExempt(userId, false);
  return until;
}

/**
 * هل قفل السحب الفردي ما زال ساري المفعول؟
 * - قفل مؤقت انتهت مدته → يُفتح تلقائياً ويرجع { active: false }
 * - قفل بلا مدة (قديم/دائم) → يبقى ساري حتى يفتحه الأدمن
 */
export async function getUserWithdrawalLockState(userId: number): Promise<{ active: boolean; until: Date | null }> {
  const db = await getDb();
  if (!db) return { active: true, until: null };
  try {
    await ensureSettingsTable(db);
    const rows: any = await db.execute(
      sql`SELECT value FROM app_settings WHERE key = ${`user_withdrawal_lock_until:${userId}`} LIMIT 1`,
    );
    const list = Array.isArray(rows) ? rows : rows?.rows ?? [];
    const value = list[0]?.value;
    if (!value) return { active: true, until: null };
    const until = new Date(value);
    if (until.getTime() > Date.now()) return { active: true, until };
    await unlockWithdrawal(userId);
    return { active: false, until };
  } catch (error) {
    console.error("[getUserWithdrawalLockState] failed", error);
    return { active: true, until: null };
  }
}

/* =========================
   ADMIN: BALANCE ADJUSTMENT
========================= */

/** العملتان الوحيدتان في النظام: عملات المزرعة والدولار الرقمي */
export const ALLOWED_CURRENCIES = ["COIN", "USDT"] as const;

export async function adminAdjustBalance(params: {
  userId: number;
  currency: string;
  amount: number;
  direction: "credit" | "debit";
  adminId: number;
  note?: string;
}) {
  const db = await getDb();

  if (!db) {
    throw new Error("Database not available");
  }

  const currency = params.currency.toUpperCase();
  if (!(ALLOWED_CURRENCIES as readonly string[]).includes(currency)) {
    throw new Error("العملة غير مدعومة. المتاح: COIN أو USDT فقط");
  }

  return db.transaction(async (tx) => {
    const balance = (
      await tx
        .select()
        .from(walletBalances)
        .where(
          and(
            eq(walletBalances.userId, params.userId),
            eq(walletBalances.currency, currency),
          ),
        )
        .limit(1)
    )[0];

    if (params.direction === "debit") {
      const current = Number(balance?.amount ?? 0);
      if (!balance || current < params.amount) {
        throw new Error("رصيد المستخدم غير كافٍ لإتمام هذا السحب");
      }
    }

    const signedAmount =
      params.direction === "credit" ? params.amount : -params.amount;

    if (balance) {
      await tx
        .update(walletBalances)
        .set({
          amount: sql`${walletBalances.amount} + ${signedAmount}`,
          updatedAt: new Date(),
        })
        .where(eq(walletBalances.id, balance.id));
    } else {
      await tx.insert(walletBalances).values({
        userId: params.userId,
        currency,
        amount: params.amount.toFixed(8),
      });
    }

    await tx.insert(transactions).values({
      transactionId: `ADJ-${params.userId}-${Date.now()}`,
      userId: params.userId,
      type: params.direction === "credit" ? "deposit" : "withdrawal",
      amount: params.amount.toFixed(8),
      currency,
      status: "completed",
      adminId: params.adminId,
    });

    await tx.insert(auditLogs).values({
      adminId: params.adminId,
      action:
        params.direction === "credit"
          ? "admin_credit_balance"
          : "admin_debit_balance",
      entity: "user",
      entityId: params.userId,
      metadata: JSON.stringify({
        currency,
        amount: params.amount,
        note: params.note ?? null,
      }),
    });

    return { success: true };
  });
}

/* =========================
   TRADE CONTRACTS
========================= */

const TRADE_DAILY_RATE_DB = TRADE_DAILY_RATE.toFixed(6);
const TRADE_DURATION_DAYS = 365;

/*
 * All contracts, regardless of when each user started theirs, pay out
 * at the SAME daily wall-clock moment (00:00 UTC) — so every user sees
 * the exact same countdown and everyone's profit lands together. This
 * anchor never depends on `startedAt`; it only depends on `now`, so it
 * naturally stays in lockstep for every contract forever (each cycle
 * in processDueTradePayouts just adds 24h to the previous anchor,
 * landing on the same time of day again).
 */
function nextGlobalPayoutAnchor(from: Date): Date {
  const next = new Date(from);
  next.setUTCHours(0, 0, 0, 0);
  if (next.getTime() <= from.getTime()) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  return next;
}

export async function listTradeContracts(userId: number) {
  const db = await getDb();
  if (!db) return [];
  // عند فتح صفحة التجارة: صرف الأرباح المستحقة وإعادة ضبط العدّاد
  try {
    await processDueTradePayouts(new Date());
  } catch (error) {
    console.error("[Trade] processDue on list failed", error);
  }
  return db.select().from(tradeContracts)
    .where(eq(tradeContracts.userId, userId))
    .orderBy(desc(tradeContracts.createdAt));
}

export async function startTradeContract(params: {
  userId: number;
  amount: number;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const amount = Number(params.amount.toFixed(8));
  if (!Number.isFinite(amount) || amount < 50) {
    throw new Error("الحد الأدنى لبدء العقد هو 50 USDT");
  }

  const now = new Date();
  // Every contract's *next* payout lands on the shared global anchor —
  // this is what keeps every user's countdown identical.
  const nextPayoutAt = nextGlobalPayoutAnchor(now);
  const endsAt = new Date(now.getTime() + TRADE_DURATION_DAYS * 24 * 60 * 60 * 1000);
  const immediateProfit = Number((amount * TRADE_DAILY_RATE).toFixed(8));

  return db.transaction(async (tx) => {
    // One active contract per plan amount per user. This is also enforced by
    // the database unique partial index to protect against concurrent taps.
    const existing = (await tx.select({ id: tradeContracts.id }).from(tradeContracts).where(and(
      eq(tradeContracts.userId, params.userId),
      eq(tradeContracts.currency, "USDT"),
      eq(tradeContracts.principal, amount.toFixed(8)),
      eq(tradeContracts.status, "active"),
    )).limit(1))[0];
    if (existing) {
      throw new Error("هذا العقد مفعل بالفعل ولا يمكنك شراء نفس العقد مرة أخرى");
    }

    const balance = (await tx.select().from(walletBalances).where(and(
      eq(walletBalances.userId, params.userId),
      eq(walletBalances.currency, "USDT"),
    )).limit(1))[0];

    const current = Number(balance?.amount ?? 0);
    if (!balance || current < amount) {
      throw new Error("رصيد USDT غير كافٍ لبدء هذا العقد");
    }

    const debited = await tx.update(walletBalances).set({
      amount: sql`${walletBalances.amount} - ${amount.toFixed(8)}`,
      updatedAt: now,
    }).where(and(
      eq(walletBalances.id, balance.id),
      sql`${walletBalances.amount} >= ${amount.toFixed(8)}`,
    )).returning({ id: walletBalances.id });

    if (!debited.length) throw new Error("تعذر حجز رصيد USDT، حاول مرة أخرى");

    const contract = (await tx.insert(tradeContracts).values({
      userId: params.userId,
      currency: "USDT",
      principal: amount.toFixed(8),
      dailyRate: TRADE_DAILY_RATE_DB,
      durationDays: TRADE_DURATION_DAYS,
      // The immediate activation profit is counted as payout #1 right
      // away — the user doesn't wait a full cycle to see their first
      // return.
      totalProfitPaid: immediateProfit.toFixed(8),
      payoutCount: 1,
      startedAt: now,
      nextPayoutAt,
      endsAt,
      status: "active",
      createdAt: now,
      updatedAt: now,
    }).returning())[0];

    if (!contract) throw new Error("تعذر إنشاء عقد التداول");

    await tx.insert(transactions).values({
      transactionId: `TRADE-START-${contract.id}-${Date.now()}`,
      userId: params.userId,
      type: "trade",
      amount: amount.toFixed(8),
      currency: "USDT",
      status: "completed",
    });

    // Credit the immediate activation profit to the wallet right now,
    // and record it the same way a scheduled payout is recorded so it
    // shows up consistently in history.
    const walletAfterDebit = (await tx.select().from(walletBalances).where(and(
      eq(walletBalances.userId, params.userId),
      eq(walletBalances.currency, "USDT"),
    )).limit(1))[0];

    if (walletAfterDebit) {
      await tx.update(walletBalances).set({
        amount: sql`${walletBalances.amount} + ${immediateProfit.toFixed(8)}`,
        updatedAt: now,
      }).where(eq(walletBalances.id, walletAfterDebit.id));
    } else {
      await tx.insert(walletBalances).values({
        userId: params.userId,
        currency: "USDT",
        amount: immediateProfit.toFixed(8),
        updatedAt: now,
      });
    }

    await tx.insert(tradePayouts).values({
      contractId: contract.id,
      userId: params.userId,
      payoutNumber: 1,
      amount: immediateProfit.toFixed(8),
      currency: "USDT",
      paidAt: now,
    });

    await tx.insert(transactions).values({
      transactionId: `TRADE-PAYOUT-${contract.id}-1`,
      userId: params.userId,
      type: "trade",
      amount: immediateProfit.toFixed(8),
      currency: "USDT",
      status: "completed",
    });

    return contract;
  });
}

/** Process due daily payouts. The conditional UPDATE acts as the atomic claim,
 * so two cron invocations cannot pay the same contract/day concurrently. */
export async function processDueTradePayouts(now = new Date(), scope?: { userId: number }) {
  // الصرف يدوي: لا يتم صرف أي ربح إلا عندما يضغط المستخدم زر "أكمل المهام"
  // (استدعاء مع scope). الاستدعاءات التلقائية (cron / فتح الصفحة) لا تصرف شيئاً.
  if (!scope) return { paid: 0 };
  const db = await getDb();
  if (!db) throw new Error("Database not available");

  const nowIso = now.toISOString();
  let paid = 0;

  // Keep existing active contracts aligned with the advertised 3.5% daily rate.
  // This changes future payouts only; it does not create retroactive credits.
  await db.update(tradeContracts)
    .set({ dailyRate: TRADE_DAILY_RATE_DB })
    .where(and(
      eq(tradeContracts.status, "active"),
      sql`${tradeContracts.dailyRate} <> ${TRADE_DAILY_RATE_DB}`,
    ));

  // عدة دورات لصرف الأيام المتأخرة (حتى 30 يوماً كحد أقصى لكل تشغيل)
  // دورة واحدة فقط: ربح يوم واحد لكل عقد مستحق ثم يُجدَّد العدّاد
  for (let round = 0; round < 1; round++) {
    const due = await db.select().from(tradeContracts).where(and(
      eq(tradeContracts.userId, scope.userId),
      eq(tradeContracts.status, "active"),
      sql`${tradeContracts.nextPayoutAt} <= ${nowIso}`,
    )).limit(200);

    if (!due.length) break;

    let paidThisRound = 0;
    for (const candidate of due) {
      try {
        await db.transaction(async (tx) => {
          const payoutAmount = Number(candidate.principal) * Number(candidate.dailyRate);
          if (!Number.isFinite(payoutAmount) || payoutAmount <= 0) return;

          // تقدّم يوم واحد من موعد الاستحقاق
          // تجديد الوقت: الموعد التالي = أقرب منتصف ليل UTC قادم (نفس العدّاد لكل المستخدمين)
          const next = nextGlobalPayoutAnchor(now);

          const nextCount = candidate.payoutCount + 1;
          const endsAt = new Date(candidate.endsAt);
          const isFinal = next.getTime() >= endsAt.getTime();

          const claimed = await tx.update(tradeContracts).set({
            payoutCount: nextCount,
            totalProfitPaid: sql`${tradeContracts.totalProfitPaid} + ${payoutAmount.toFixed(8)}`,
            nextPayoutAt: next,
            status: isFinal ? "completed" : "active",
            updatedAt: now,
          }).where(and(
            eq(tradeContracts.id, candidate.id),
            eq(tradeContracts.status, "active"),
            sql`${tradeContracts.nextPayoutAt} <= ${nowIso}`,
          )).returning({ id: tradeContracts.id });

          if (!claimed.length) return;

          const wallet = (await tx.select().from(walletBalances).where(and(
            eq(walletBalances.userId, candidate.userId),
            eq(walletBalances.currency, "USDT"),
          )).limit(1))[0];

          const principalReturn = isFinal ? Number(candidate.principal) : 0;
          const walletCredit = payoutAmount + principalReturn;

          if (wallet) {
            await tx.update(walletBalances).set({
              amount: sql`${walletBalances.amount} + ${walletCredit.toFixed(8)}`,
              updatedAt: now,
            }).where(eq(walletBalances.id, wallet.id));
          } else {
            await tx.insert(walletBalances).values({
              userId: candidate.userId,
              currency: "USDT",
              amount: walletCredit.toFixed(8),
              updatedAt: now,
            });
          }

          await tx.insert(tradePayouts).values({
            contractId: candidate.id,
            userId: candidate.userId,
            payoutNumber: nextCount,
            amount: payoutAmount.toFixed(8),
            currency: "USDT",
            paidAt: now,
          });

          await tx.insert(transactions).values({
            transactionId: `TRADE-PAYOUT-${candidate.id}-${nextCount}`,
            userId: candidate.userId,
            type: "trade",
            amount: payoutAmount.toFixed(8),
            currency: "USDT",
            status: "completed",
          });

          if (isFinal) {
            await tx.insert(transactions).values({
              transactionId: `TRADE-PRINCIPAL-${candidate.id}`,
              userId: candidate.userId,
              type: "trade",
              amount: Number(candidate.principal).toFixed(8),
              currency: "USDT",
              status: "completed",
            });
          }

          paidThisRound += 1;
        });
      } catch (error) {
        console.error(`[Trade] payout failed for contract ${candidate.id}:`, error);
      }
    }

    paid += paidThisRound;
    if (paidThisRound === 0) break;
  }

  return { paid };
}

/* =========================
   NOTIFICATIONS
========================= */

export async function sendNotification(params: {
  userId: number | null;
  title: string;
  message: string;
  sentBy: number;
}) {
  const db = await getDb();

  if (!db) {
    throw new Error("Database not available");
  }

  const result = await db
    .insert(notifications)
    .values({
      userId: params.userId,
      title: params.title,
      message: params.message,
      sentBy: params.sentBy,
    })
    .returning({ id: notifications.id });

  await db.insert(auditLogs).values({
    adminId: params.sentBy,
    action: params.userId ? "send_notification" : "broadcast_notification",
    entity: "notification",
    entityId: result[0]?.id ?? 0,
    metadata: JSON.stringify({
      userId: params.userId,
      title: params.title,
    }),
  });

  return result[0]?.id ?? 0;
}

export async function listNotificationsForUser(userId: number) {
  const db = await getDb();

  if (!db) {
    return [];
  }

  // New users must not see broadcast notifications that were sent before they registered.
  const userRow = (
    await db
      .select({ createdAt: users.createdAt })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
  )[0];

  const userCreatedAt = userRow?.createdAt ?? new Date(0);

  const rows = await db
    .select()
    .from(notifications)
    .where(
      or(
        eq(notifications.userId, userId),
        and(
          sql`${notifications.userId} is null`,
          gte(notifications.createdAt, userCreatedAt),
        ),
      ),
    )
    .orderBy(desc(notifications.createdAt))
    .limit(50);

  if (!rows.length) {
    return [];
  }

  const reads = await db
    .select()
    .from(notificationReads)
    .where(
      and(
        eq(notificationReads.userId, userId),
        inArray(
          notificationReads.notificationId,
          rows.map((r) => r.id),
        ),
      ),
    );

  const readSet = new Set(reads.map((r) => r.notificationId));

  return rows.map((n) => ({
    ...n,
    read: readSet.has(n.id),
  }));
}

export async function listAllNotifications() {
  const db = await getDb();

  if (!db) {
    return [];
  }

  return db
    .select()
    .from(notifications)
    .orderBy(desc(notifications.createdAt))
    .limit(100);
}

export async function deleteNotification(notificationId: number, adminId: number) {
  const db = await getDb();

  if (!db) {
    throw new Error("Database not available");
  }

  // Remove read receipts first, then the notification itself.
  await db
    .delete(notificationReads)
    .where(eq(notificationReads.notificationId, notificationId));

  const deleted = await db
    .delete(notifications)
    .where(eq(notifications.id, notificationId))
    .returning({ id: notifications.id });

  if (!deleted.length) {
    throw new Error("Notification not found");
  }

  await db.insert(auditLogs).values({
    adminId,
    action: "delete_notification",
    entity: "notification",
    entityId: notificationId,
    metadata: JSON.stringify({ notificationId }),
  });

  return { success: true as const };
}

export async function markNotificationRead(
  notificationId: number,
  userId: number,
) {
  const db = await getDb();

  if (!db) {
    return;
  }

  const existing = (
    await db
      .select()
      .from(notificationReads)
      .where(
        and(
          eq(notificationReads.notificationId, notificationId),
          eq(notificationReads.userId, userId),
        ),
      )
      .limit(1)
  )[0];

  if (existing) {
    return;
  }

  await db.insert(notificationReads).values({
    notificationId,
    userId,
  });
}

/* =========================
   ADMIN STATISTICS
========================= */

export async function getAdminStats() {
  const db = await getDb();

  if (!db) {
    return {
      users: 0,
      pendingDeposits: 0,
      pendingWithdrawals: 0,
      bannedUsers: 0,
      totalReferralPayout: 0,
    };
  }

  const userRows =
    await db
      .select({
        count: sql<number>`count(*)`,
      })
      .from(users);

  const deposits =
    await db
      .select({
        count: sql<number>`count(*)`,
      })
      .from(depositRequests)
      .where(
        eq(
          depositRequests.status,
          "pending",
        ),
      );

  const withdrawals =
    await db
      .select({
        count: sql<number>`count(*)`,
      })
      .from(withdrawalRequests)
      .where(
        eq(
          withdrawalRequests.status,
          "pending",
        ),
      );

  const bannedRows = await db
    .select({ count: sql<number>`count(*)` })
    .from(users)
    .where(eq(users.isBanned, true));

  const referralPayoutRows = await db
    .select({
      total: sql<string>`coalesce(sum(${referralRewards.commission}), 0)`,
    })
    .from(referralRewards);

  return {
    users: Number(
      userRows[0]?.count ?? 0,
    ),

    pendingDeposits: Number(
      deposits[0]?.count ?? 0,
    ),

    pendingWithdrawals: Number(
      withdrawals[0]?.count ?? 0,
    ),

    bannedUsers: Number(bannedRows[0]?.count ?? 0),

    totalReferralPayout: Number(referralPayoutRows[0]?.total ?? 0),
  };
}

/* =========================
   WALLET
========================= */

export async function getWalletBalances(
  userId: number,
) {
  const db = await getDb();

  if (!db) {
    return [];
  }

  return db
    .select()
    .from(walletBalances)
    .where(
      and(
        eq(walletBalances.userId, userId),
        inArray(walletBalances.currency, [...ALLOWED_CURRENCIES]),
      ),
    )
    .orderBy(
      desc(
        walletBalances.updatedAt,
      ),
    );
}

/* =========================
   DEPOSITS
========================= */

export async function createDepositRequest(
  data: {
    userId: number;
    currency: string;
    amount: number;
    network?: string;
    paymentMethod?: string;
  },
) {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Database not available",
    );
  }

  const result =
    await db
      .insert(depositRequests)
      .values({
        userId: data.userId,
        currency: data.currency,
        amount:
          data.amount.toFixed(8),
        network: data.network,
        paymentMethod:
          data.paymentMethod,
      })
      .returning({
        id: depositRequests.id,
      });

  return result[0]?.id ?? 0;
}

export async function listDepositRequests() {
  const db = await getDb();

  if (!db) {
    return [];
  }

  return db
    .select({
      request:
        depositRequests,

      user: {
        id: users.id,
        name: users.name,
        email: users.email,
        username:
          users.username,
      },
    })
    .from(depositRequests)
    .leftJoin(
      users,
      eq(
        users.id,
        depositRequests.userId,
      ),
    )
    .orderBy(
      desc(
        depositRequests.createdAt,
      ),
    );
}

/* =========================
   WITHDRAWALS
========================= */

export async function createWithdrawalRequest(
  data: {
    userId: number;
    currency: string;
    amount: number;
    address: string;
    network?: string;
  },
) {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Database not available",
    );
  }

  return db.transaction(
    async (tx) => {
      // Hold the funds immediately: atomically debit the balance only if
      // enough is available. Using a conditional UPDATE (amount >= data.amount)
      // instead of a separate SELECT-then-UPDATE prevents a race where two
      // simultaneous withdrawal requests could both pass a balance check
      // before either debit lands.
      const debited =
        await tx
          .update(
            walletBalances,
          )
          .set({
            amount: sql`
              ${walletBalances.amount}
              - ${data.amount}
            `,
            updatedAt:
              new Date(),
          })
          .where(
            and(
              eq(
                walletBalances.userId,
                data.userId,
              ),
              eq(
                walletBalances.currency,
                data.currency,
              ),
              gte(
                walletBalances.amount,
                data.amount,
              ),
            ),
          )
          .returning({
            id:
              walletBalances.id,
          });

      if (!debited.length) {
        throw new Error(
          "Insufficient balance",
        );
      }

      const result =
        await tx
          .insert(
            withdrawalRequests,
          )
          .values({
            userId: data.userId,
            currency:
              data.currency,
            amount:
              data.amount.toFixed(
                8,
              ),
            address:
              data.address,
            network:
              data.network,
          })
          .returning({
            id:
              withdrawalRequests.id,
          });

      const requestId =
        result[0]?.id ?? 0;

      // Record the withdrawal in the transactions ledger right away, as
      // "pending" — this is what makes it show up immediately in the
      // user's transaction history while it awaits admin review. The
      // transactionId embeds the request id (no timestamp suffix here) so
      // approveWithdrawal/rejectWithdrawal can find and update this exact
      // row later instead of inserting a duplicate one.
      await tx
        .insert(transactions)
        .values({
          transactionId:
            `WTH-${requestId}`,
          userId:
            data.userId,
          type:
            "withdrawal",
          amount:
            data.amount.toFixed(
              8,
            ),
          currency:
            data.currency,
          status:
            "pending",
        });

      return requestId;
    },
  );
}

export async function listWithdrawalRequests() {
  const db = await getDb();

  if (!db) {
    return [];
  }

  return db
    .select({
      request:
        withdrawalRequests,

      user: {
        id: users.id,
        name: users.name,
        email: users.email,
        username:
          users.username,
      },
    })
    .from(withdrawalRequests)
    .leftJoin(
      users,
      eq(
        users.id,
        withdrawalRequests.userId,
      ),
    )
    .orderBy(
      desc(
        withdrawalRequests.createdAt,
      ),
    );
}

/* =========================
   TRANSACTIONS
========================= */

export async function listTransactions(
  userId?: number,
) {
  const db = await getDb();

  if (!db) {
    return [];
  }

  const query =
    db
      .select()
      .from(transactions);

  if (userId !== undefined) {
    return query
      .where(
        eq(
          transactions.userId,
          userId,
        ),
      )
      .orderBy(
        desc(
          transactions.createdAt,
        ),
      );
  }

  return query.orderBy(
    desc(
      transactions.createdAt,
    ),
  );
}

/* =========================
   APPROVE DEPOSIT
========================= */

const REFERRAL_RATES = [0.10, 0.05, 0.025];

let referralIndexReady: Promise<void> | null = null;
// فهرس فريد: إيداع واحد لا يمنح أكثر من عمولة واحدة لكل مستوى (يُنشأ مرة واحدة؛ فشله لا يوقف النظام)
function ensureReferralRewardsIndex(db: any): Promise<void> {
  if (!referralIndexReady) {
    referralIndexReady = (async () => {
      try {
        await db.execute(sql.raw('CREATE UNIQUE INDEX IF NOT EXISTS referral_rewards_deposit_level_unique ON referral_rewards ("depositRequestId", level)'));
      } catch (e) {
        console.error("[referral] unique index not created:", e instanceof Error ? e.message : e);
      }
    })();
  }
  return referralIndexReady;
}

// Walks up to 3 levels of the referral chain starting from the person who
// deposited, and credits each ancestor referrer a percentage of the
// deposit directly into their wallet balance:
//   level 1 (direct inviter)        -> 10%
//   level 2 (inviter's inviter)     -> 5%
//   level 3 (that person's inviter) -> 2.5%
// Must be called from inside the same db transaction as the deposit
// approval so the commission and the deposit either both land or neither
// does. Silently does nothing for levels that don't have an inviter (e.g.
// a user who signed up without a referral code stops the chain there).
async function creditReferralChain(
  tx: any,
  params: {
    sourceUserId: number;
    depositRequestId: number;
    depositAmount: number;
    currency: string;
  },
) {
  let childId =
    params.sourceUserId;
  const visited = new Set<number>([params.sourceUserId]);

  for (
    let level = 1;
    level <= REFERRAL_RATES.length;
    level++
  ) {
    const child =
      (
        await tx
          .select({
            referredById:
              users.referredById,
          })
          .from(users)
          .where(
            eq(
              users.id,
              childId,
            ),
          )
          .limit(1)
      )[0];

    if (!child?.referredById) {
      break;
    }

    const referrerId =
      child.referredById as number;

    // حماية: لا حلقات في السلسلة، ولا عمولة لصاحب الإيداع على إيداعه الشخصي
    if (visited.has(referrerId)) {
      break;
    }
    visited.add(referrerId);

    const commission =
      params.depositAmount *
      REFERRAL_RATES[level - 1];

    // عدم احتساب نفس الإيداع/المستوى مرتين (بالإضافة إلى الفهرس الفريد في قاعدة البيانات)
    const already =
      (
        await tx
          .select({ id: referralRewards.id })
          .from(referralRewards)
          .where(
            and(
              eq(referralRewards.depositRequestId, params.depositRequestId),
              eq(referralRewards.level, level),
            ),
          )
          .limit(1)
      )[0];

    if (commission > 0 && !already) {
      const balance =
        (
          await tx
            .select()
            .from(walletBalances)
            .where(
              and(
                eq(
                  walletBalances.userId,
                  referrerId,
                ),
                eq(
                  walletBalances.currency,
                  params.currency,
                ),
              ),
            )
            .limit(1)
        )[0];

      if (balance) {
        await tx
          .update(
            walletBalances,
          )
          .set({
            amount: sql`
              ${walletBalances.amount}
              + ${commission.toFixed(8)}
            `,
            updatedAt:
              new Date(),
          })
          .where(
            eq(
              walletBalances.id,
              balance.id,
            ),
          );
      } else {
        await tx
          .insert(
            walletBalances,
          )
          .values({
            userId:
              referrerId,
            currency:
              params.currency,
            amount:
              commission.toFixed(
                8,
              ),
          });
      }

      await tx
        .insert(
          referralRewards,
        )
        .values({
          referrerId,
          sourceUserId:
            params.sourceUserId,
          depositRequestId:
            params.depositRequestId,
          level,
          depositAmount:
            params.depositAmount.toFixed(
              8,
            ),
          commission:
            commission.toFixed(
              8,
            ),
          currency:
            params.currency,
        });
    }

    // Climb one level up the chain for the next iteration.
    childId = referrerId;
  }
}

export async function getReferralStats(
  userId: number,
) {
  const db = await getDb();

  if (!db) {
    return {
      referralCode: null,
      levelCounts: [0, 0, 0],
      levelEarnings: [0, 0, 0],
      totalReferred: 0,
      totalEarned: 0,
      history: [],
    };
  }

  const me =
    (
      await db
        .select({
          referralCode:
            users.referralCode,
        })
        .from(users)
        .where(
          eq(users.id, userId),
        )
        .limit(1)
    )[0];

  const level1 =
    await db
      .select({ id: users.id })
      .from(users)
      .where(
        eq(
          users.referredById,
          userId,
        ),
      );

  const level1Ids =
    level1.map((u) => u.id);

  const level2 =
    level1Ids.length
      ? await db
          .select({
            id: users.id,
          })
          .from(users)
          .where(
            inArray(
              users.referredById,
              level1Ids,
            ),
          )
      : [];

  const level2Ids =
    level2.map((u) => u.id);

  const level3 =
    level2Ids.length
      ? await db
          .select({
            id: users.id,
          })
          .from(users)
          .where(
            inArray(
              users.referredById,
              level2Ids,
            ),
          )
      : [];

  const earningsByLevel =
    await db
      .select({
        level:
          referralRewards.level,
        total: sql<string>`
          coalesce(
            sum(${referralRewards.commission}),
            0
          )
        `,
      })
      .from(referralRewards)
      .where(
        eq(
          referralRewards.referrerId,
          userId,
        ),
      )
      .groupBy(
        referralRewards.level,
      );

  const levelEarnings: [
    number,
    number,
    number,
  ] = [0, 0, 0];

  for (const row of earningsByLevel) {
    if (
      row.level >= 1 &&
      row.level <= 3
    ) {
      levelEarnings[
        row.level - 1
      ] = Number(row.total);
    }
  }

  const history =
    await db
      .select({
        id: referralRewards.id,
        level:
          referralRewards.level,
        commission:
          referralRewards.commission,
        depositAmount:
          referralRewards.depositAmount,
        currency:
          referralRewards.currency,
        createdAt:
          referralRewards.createdAt,
        sourceUsername:
          users.username,
        sourceName:
          users.name,
      })
      .from(referralRewards)
      .leftJoin(
        users,
        eq(
          referralRewards.sourceUserId,
          users.id,
        ),
      )
      .where(
        eq(
          referralRewards.referrerId,
          userId,
        ),
      )
      .orderBy(
        desc(
          referralRewards.createdAt,
        ),
      )
      .limit(30);

  return {
    referralCode:
      me?.referralCode ?? null,
    levelCounts: [
      level1Ids.length,
      level2Ids.length,
      level3.length,
    ],
    levelEarnings,
    totalReferred:
      level1Ids.length +
      level2Ids.length +
      level3.length,
    totalEarned:
      levelEarnings[0] +
      levelEarnings[1] +
      levelEarnings[2],
    history,
  };
}

/* =========================
   REFERRALS AT A SPECIFIC LEVEL (admin drill-down)
========================= */

// Returns the actual referred accounts at one level (1, 2, or 3) under
// `userId`, walking the same referredById tree used by getReferralStats,
// plus how much commission each of those accounts has generated for
// `userId` specifically at that level.
export async function getReferralsAtLevel(userId: number, level: 1 | 2 | 3) {
  const db = await getDb();

  if (!db) {
    return [];
  }

  const level1 = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.referredById, userId));

  const level1Ids = level1.map((u) => u.id);

  let targetIds = level1Ids;

  if (level >= 2) {
    const level2 = level1Ids.length
      ? await db
          .select({ id: users.id })
          .from(users)
          .where(inArray(users.referredById, level1Ids))
      : [];
    targetIds = level2.map((u) => u.id);
  }

  if (level === 3) {
    const level3 = targetIds.length
      ? await db
          .select({ id: users.id })
          .from(users)
          .where(inArray(users.referredById, targetIds))
      : [];
    targetIds = level3.map((u) => u.id);
  }

  if (!targetIds.length) {
    return [];
  }

  const accounts = await db
    .select()
    .from(users)
    .where(inArray(users.id, targetIds))
    .orderBy(desc(users.createdAt));

  const earnings = await db
    .select({
      sourceUserId: referralRewards.sourceUserId,
      total: sql<string>`coalesce(sum(${referralRewards.commission}), 0)`,
    })
    .from(referralRewards)
    .where(
      and(
        eq(referralRewards.referrerId, userId),
        eq(referralRewards.level, level),
        inArray(referralRewards.sourceUserId, targetIds),
      ),
    )
    .groupBy(referralRewards.sourceUserId);

  const earningsMap = new Map<number, number>();
  for (const row of earnings) {
    earningsMap.set(row.sourceUserId, Number(row.total));
  }

  return accounts.map((u) => ({
    ...u,
    earningsContributed: earningsMap.get(u.id) ?? 0,
  }));
}

export async function approveDeposit(
  requestId: number,
  adminId: number,
) {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Database not available",
    );
  }

  await ensureReferralRewardsIndex(db);

  return withDbRetry(() => db.transaction(
    async (tx) => {
      const request =
        (
          await tx
            .select()
            .from(
              depositRequests,
            )
            .where(
              and(
                eq(
                  depositRequests.id,
                  requestId,
                ),
                eq(
                  depositRequests.status,
                  "pending",
                ),
              ),
            )
            .limit(1)
        )[0];

      if (!request) {
        return {
          changed: false,
          reason:
            "already_processed" as const,
        };
      }

      if (request.currency !== "USDT") {
        throw new Error("الإيداع مقبول بعملة USDT فقط");
      }
      const coinAmount = usdtToCoins(request.amount);

      const marked =
        await tx
          .update(
            depositRequests,
          )
          .set({
            status: "approved",
            approvedBy:
              adminId,
            approvedAt:
              new Date(),
            updatedAt:
              new Date(),
          })
          .where(
            and(
              eq(
                depositRequests.id,
                requestId,
              ),
              eq(
                depositRequests.status,
                "pending",
              ),
            ),
          )
          .returning({
            id:
              depositRequests.id,
          });

      if (!marked.length) {
        return {
          changed: false,
          reason:
            "already_processed" as const,
        };
      }

      const balance =
        (
          await tx
            .select()
            .from(walletBalances)
            .where(
              and(
                eq(
                  walletBalances.userId,
                  request.userId,
                ),
                eq(
                  walletBalances.currency,
                  FARM_CURRENCY,
                ),
              ),
            )
            .limit(1)
        )[0];

      if (balance) {
        await tx
          .update(
            walletBalances,
          )
          .set({
            amount: sql`
              ${walletBalances.amount}
              + ${coinAmount}
            `,
            updatedAt:
              new Date(),
          })
          .where(
            eq(
              walletBalances.id,
              balance.id,
            ),
          );
      } else {
        await tx
          .insert(
            walletBalances,
          )
          .values({
            userId:
              request.userId,
            currency:
              FARM_CURRENCY,
            amount:
              coinAmount,
          });
      }

      await tx
        .insert(transactions)
        .values({
          transactionId:
            `DEP-${request.id}-${Date.now()}`,
          userId:
            request.userId,
          type: "deposit",
          amount:
            coinAmount,
          currency:
            FARM_CURRENCY,
          status:
            "completed",
          adminId,
        });

      await tx
        .insert(auditLogs)
        .values({
          adminId,
          action:
            "approve_deposit",
          entity:
            "deposit_request",
          entityId:
            requestId,
          metadata:
            JSON.stringify({
              currency:
                request.currency,
              amount:
                request.amount,
            }),
        });

      // عمولات الإحالة (3 مستويات): بعد تأكيد الإيداع فقط، مرة واحدة، من الخادم. فشلها لا يُفشل اعتماد الإيداع.
      try {
        await tx.transaction(async (sp: any) => {
          await creditReferralChain(sp, {
            sourceUserId: request.userId,
            depositRequestId: request.id,
            depositAmount: Number(request.amount),
            currency: request.currency,
          });
        });
      } catch (e) {
        console.error("[referral] commission failed for deposit", request.id, e instanceof Error ? e.message : e);
      }

      return {
        changed: true,
      };
    },
  ));
}

/* =========================
   REJECT DEPOSIT
========================= */

export async function rejectDeposit(
  requestId: number,
  adminId: number,
) {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Database not available",
    );
  }

  return withDbRetry(() => db.transaction(
    async (tx) => {
      const result =
        await tx
          .update(
            depositRequests,
          )
          .set({
            status: "rejected",
            approvedBy:
              adminId,
            approvedAt:
              new Date(),
            updatedAt:
              new Date(),
          })
          .where(
            and(
              eq(
                depositRequests.id,
                requestId,
              ),
              eq(
                depositRequests.status,
                "pending",
              ),
            ),
          )
          .returning({
            id:
              depositRequests.id,
          });

      if (!result.length) {
        return {
          changed: false,
          reason:
            "already_processed" as const,
        };
      }

      await tx
        .insert(auditLogs)
        .values({
          adminId,
          action:
            "reject_deposit",
          entity:
            "deposit_request",
          entityId:
            requestId,
        });

      return {
        changed: true,
      };
    },
  ));
}

/* =========================
   APPROVE WITHDRAWAL
========================= */

export async function approveWithdrawal(
  requestId: number,
  adminId: number,
) {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Database not available",
    );
  }

  return withDbRetry(() => db.transaction(
    async (tx) => {
      const request =
        (
          await tx
            .select()
            .from(
              withdrawalRequests,
            )
            .where(
              and(
                eq(
                  withdrawalRequests.id,
                  requestId,
                ),
                eq(
                  withdrawalRequests.status,
                  "pending",
                ),
              ),
            )
            .limit(1)
        )[0];

      if (!request) {
        return {
          changed: false,
          reason:
            "already_processed" as const,
        };
      }

      const claimed =
        await tx
          .update(
            withdrawalRequests,
          )
          .set({
            status: "approved",
            approvedBy:
              adminId,
            approvedAt:
              new Date(),
            updatedAt:
              new Date(),
          })
          .where(
            and(
              eq(
                withdrawalRequests.id,
                requestId,
              ),
              eq(
                withdrawalRequests.status,
                "pending",
              ),
            ),
          )
          .returning({
            id:
              withdrawalRequests.id,
          });

      if (!claimed.length) {
        return {
          changed: false,
          reason:
            "already_processed" as const,
        };
      }

      // Balance was already debited when the user submitted the request
      // (funds are held pending review), so approval does NOT touch
      // walletBalances again — it only finalizes the request and flips the
      // pending transaction row (created at request time) to completed.

      await tx
        .update(transactions)
        .set({
          status:
            "completed",
          adminId,
          updatedAt:
            new Date(),
        })
        .where(
          eq(
            transactions.transactionId,
            `WTH-${request.id}`,
          ),
        );

      await tx
        .insert(auditLogs)
        .values({
          adminId,
          action:
            "approve_withdrawal",
          entity:
            "withdrawal_request",
          entityId:
            requestId,
          metadata:
            JSON.stringify({
              currency:
                request.currency,
              amount:
                request.amount,
            }),
        });

      return {
        changed: true,
      };
    },
  ));
}

/* =========================
   REJECT WITHDRAWAL
========================= */

export async function rejectWithdrawal(
  requestId: number,
  adminId: number,
) {
  const db = await getDb();

  if (!db) {
    throw new Error(
      "Database not available",
    );
  }

  return withDbRetry(() => db.transaction(
    async (tx) => {
      // Select-then-claim: only a still-pending request can be claimed, so
      // two concurrent admin actions on the same request can't both apply
      // (and can't both refund the same funds twice).
      const request =
        (
          await tx
            .select()
            .from(
              withdrawalRequests,
            )
            .where(
              and(
                eq(
                  withdrawalRequests.id,
                  requestId,
                ),
                eq(
                  withdrawalRequests.status,
                  "pending",
                ),
              ),
            )
            .limit(1)
        )[0];

      if (!request) {
        return {
          changed: false,
          reason:
            "already_processed" as const,
        };
      }

      const claimed =
        await tx
          .update(
            withdrawalRequests,
          )
          .set({
            status: "rejected",
            approvedBy:
              adminId,
            approvedAt:
              new Date(),
            updatedAt:
              new Date(),
          })
          .where(
            and(
              eq(
                withdrawalRequests.id,
                requestId,
              ),
              eq(
                withdrawalRequests.status,
                "pending",
              ),
            ),
          )
          .returning({
            id:
              withdrawalRequests.id,
          });

      if (!claimed.length) {
        return {
          changed: false,
          reason:
            "already_processed" as const,
        };
      }

      // Refund the held funds back to the user's balance since the
      // withdrawal did not go through.
      await tx
        .update(
          walletBalances,
        )
        .set({
          amount: sql`
            ${walletBalances.amount}
            + ${request.amount}
          `,
          updatedAt:
            new Date(),
        })
        .where(
          and(
            eq(
              walletBalances.userId,
              request.userId,
            ),
            eq(
              walletBalances.currency,
              request.currency,
            ),
          ),
        );

      await tx
        .update(transactions)
        .set({
          status: "failed",
          adminId,
          updatedAt:
            new Date(),
        })
        .where(
          eq(
            transactions.transactionId,
            `WTH-${request.id}`,
          ),
        );

      await tx
        .insert(auditLogs)
        .values({
          adminId,
          action:
            "reject_withdrawal",
          entity:
            "withdrawal_request",
          entityId:
            requestId,
          metadata:
            JSON.stringify({
              currency:
                request.currency,
              amount:
                request.amount,
              refunded: true,
            }),
        });

      return {
        changed: true,
      };
    },
  ));
}


/* =========================
   FARM GAME
========================= */

const FARM_CURRENCY = "COIN"; // عملات المزرعة: داخل اللعبة فقط، غير قابلة للسحب
export const COINS_PER_USDT = 100n; // سعر ثابت: 1 USDT = 100 عملة مزرعة
const FARM_CYCLE_MS = 24 * 60 * 60 * 1000;
/** دورة الإطعام: 10 ساعات */
const FEED_CYCLE_MS = 10 * 60 * 60 * 1000;
/** مهلة إضافية قبل المرض بعد انتهاء دورة الإطعام: 30 دقيقة */
const FEED_GRACE_MS = 30 * 60 * 1000;
/** دورة نمو المحاصيل: 10 ساعات */
const CROP_GROW_MS = 10 * 60 * 60 * 1000;
/** كمية المحصول عند الحصاد */
const CROP_HARVEST_YIELD = 3;
/** مدة نمو كل محصول (حقيقية، تستمر والمستخدم غائب) */
export const CROP_GROW_MS_BY_TYPE: Record<string, number> = {
  lettuce: 3 * 60 * 60 * 1000,
  tomato: 5 * 60 * 60 * 1000,
  wheat: 6 * 60 * 60 * 1000,
  potato: 8 * 60 * 60 * 1000,
  corn: 10 * 60 * 60 * 1000,
};
/** مواقع الأراضي على الخريطة الكبيرة (إحداثيات العالم) — مركز كل قطعة تربة */
export const PLOT_LAYOUT: ReadonlyArray<readonly [number, number]> = [
  [2600, 1340], [3080, 1060], [3560, 1245], [2535, 470], [3200, 300], [3980, 1330],
];
/** ترتيب المحاصيل الممنوحة في الأراضي الأولى لكل حساب جديد */
const STARTER_CROPS = ["wheat", "corn", "tomato", "potato", "lettuce"] as const;
/** مرحلة النمو 0..4 حسب نسبة التقدم */
export function cropStageFor(progress: number): number {
  if (progress >= 1) return 4;
  if (progress < 0.1) return 0;
  if (progress < 0.35) return 1;
  if (progress < 0.65) return 2;
  return 3;
}
/** كمية الطعام المستهلكة لإطعام حيوان واحد */
const FEED_COST = 1;
export const CROP_TYPES = ["wheat", "corn", "tomato", "potato", "lettuce"] as const;
export type CropType = (typeof CROP_TYPES)[number];
const CROP_NAMES: Record<string, string> = {
  wheat: "قمح",
  corn: "ذرة",
  tomato: "طماطم",
  potato: "بطاطا",
  lettuce: "خس",
};

// Multiply PostgreSQL numeric strings without converting money to binary floats.
function multiplyDecimalsTo8(value: string, rate: string): string {
  const toScaled = (raw: string, scale: number) => {
    const [whole, fraction = ""] = raw.split(".");
    if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction)) throw new Error("Invalid decimal value");
    return BigInt(whole) * (10n ** BigInt(scale)) + BigInt((fraction + "0".repeat(scale)).slice(0, scale) || "0");
  };
  const product = toScaled(value, 8) * toScaled(rate, 6);
  const divisor = 10n ** 6n;
  const rounded = (product + divisor / 2n) / divisor;
  const whole = rounded / (10n ** 8n);
  const fraction = String(rounded % (10n ** 8n)).padStart(8, "0");
  return `${whole}.${fraction}`;
}

// جمع قيمتين عشريتين بدقة 8 منازل دون تحويل إلى float
function addDecimalsTo8(a: string, b: string): string {
  const toScaled = (raw: string) => {
    const [whole, fraction = ""] = String(raw).split(".");
    if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction)) throw new Error("Invalid decimal value");
    return BigInt(whole) * (10n ** 8n) + BigInt((fraction + "00000000").slice(0, 8) || "0");
  };
  const sum = toScaled(a) + toScaled(b);
  const whole = sum / (10n ** 8n);
  const fraction = String(sum % (10n ** 8n)).padStart(8, "0");
  return `${whole}.${fraction}`;
}

// Convert a USDT numeric string to farm coins with integer arithmetic (8 decimals).
export function usdtToCoins(usdt: string): string {
  const [whole, fraction = ""] = String(usdt).split(".");
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction)) throw new Error("Invalid decimal value");
  const scaled = BigInt(whole) * 10n ** 8n + BigInt((fraction + "00000000").slice(0, 8) || "0");
  const coins = scaled * COINS_PER_USDT;
  return `${coins / 10n ** 8n}.${String(coins % 10n ** 8n).padStart(8, "0")}`;
}


/* =========================
   إنشاء جداول المزرعة تلقائياً (بدون migration يدوي)
========================= */
let farmSchemaPromise: Promise<void> | null = null;
const FARM_DDL: string[] = [
  `ALTER TYPE transaction_type ADD VALUE IF NOT EXISTS 'farm_purchase'`,
  `ALTER TYPE transaction_type ADD VALUE IF NOT EXISTS 'farm_earning'`,
  `CREATE TABLE IF NOT EXISTS farm_animal_catalog (id SERIAL PRIMARY KEY, "animalKey" VARCHAR(48) NOT NULL UNIQUE, "animalType" VARCHAR(24) NOT NULL, tier INTEGER NOT NULL, "displayName" VARCHAR(100) NOT NULL, "productType" VARCHAR(48) NOT NULL, "productName" VARCHAR(100) NOT NULL, price NUMERIC(24,8) NOT NULL, "dailyRate" NUMERIC(8,6) NOT NULL DEFAULT 0.035000, active BOOLEAN NOT NULL DEFAULT TRUE, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(), "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW())`,
  `CREATE INDEX IF NOT EXISTS farm_catalog_type_idx ON farm_animal_catalog ("animalType", tier)`,
  `CREATE TABLE IF NOT EXISTS farm_animals (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, "catalogId" INTEGER NOT NULL, "animalKey" VARCHAR(48) NOT NULL, "animalType" VARCHAR(24) NOT NULL, "displayName" VARCHAR(100) NOT NULL, "productType" VARCHAR(48) NOT NULL, "productName" VARCHAR(100) NOT NULL, "purchasePrice" NUMERIC(24,8) NOT NULL, "dailyRate" NUMERIC(8,6) NOT NULL, "purchasedAt" TIMESTAMP NOT NULL DEFAULT NOW(), "nextProductionAt" TIMESTAMP NOT NULL, active BOOLEAN NOT NULL DEFAULT TRUE)`,
  `CREATE INDEX IF NOT EXISTS farm_animals_user_idx ON farm_animals ("userId")`,
  `CREATE INDEX IF NOT EXISTS farm_animals_due_idx ON farm_animals (active, "nextProductionAt")`,
  `CREATE TABLE IF NOT EXISTS farm_productions (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, "animalId" INTEGER NOT NULL, "productType" VARCHAR(48) NOT NULL, "productName" VARCHAR(100) NOT NULL, amount NUMERIC(24,8) NOT NULL, "producedAt" TIMESTAMP NOT NULL DEFAULT NOW(), "collectedAt" TIMESTAMP, "soldAt" TIMESTAMP)`,
  `CREATE INDEX IF NOT EXISTS farm_productions_user_idx ON farm_productions ("userId")`,
  `CREATE INDEX IF NOT EXISTS farm_productions_pending_idx ON farm_productions ("animalId", "collectedAt")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS farm_one_pending_product_per_animal ON farm_productions ("animalId") WHERE "collectedAt" IS NULL`,
  `ALTER TABLE farm_productions ADD COLUMN IF NOT EXISTS "soldAt" TIMESTAMP`,
  // البيع يدوي فقط من المخزن — لا يُضبط soldAt تلقائياً عند الجمع أو عند تحميل الحالة
  // إطعام / مرض الحيوانات
  `ALTER TABLE farm_animals ADD COLUMN IF NOT EXISTS "lastFedAt" TIMESTAMP`,
  `ALTER TABLE farm_animals ADD COLUMN IF NOT EXISTS "sickAt" TIMESTAMP`,
  `UPDATE farm_animals SET "lastFedAt" = "purchasedAt" WHERE "lastFedAt" IS NULL`,
  // محاصيل: مخزون + حقول زراعة
  `CREATE TABLE IF NOT EXISTS farm_crop_stock (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, "cropType" VARCHAR(32) NOT NULL, quantity INTEGER NOT NULL DEFAULT 0, UNIQUE ("userId", "cropType"))`,
  `CREATE INDEX IF NOT EXISTS farm_crop_stock_user_idx ON farm_crop_stock ("userId")`,
  `CREATE TABLE IF NOT EXISTS farm_crop_fields (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, "cropType" VARCHAR(32) NOT NULL, "plantedAt" TIMESTAMP, "readyAt" TIMESTAMP, UNIQUE ("userId", "cropType"))`,
  `CREATE INDEX IF NOT EXISTS farm_crop_fields_user_idx ON farm_crop_fields ("userId")`,
  // أراضٍ مستقلة على الخريطة: لكل قطعة موقع ومحصول ووقت زراعة ونضج ومرحلة
  `CREATE TABLE IF NOT EXISTS farm_plots (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, "plotIndex" INTEGER NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, "cropType" VARCHAR(32), "plantedAt" TIMESTAMP, "readyAt" TIMESTAMP, stage INTEGER NOT NULL DEFAULT 0, state VARCHAR(12) NOT NULL DEFAULT 'empty', UNIQUE ("userId", "plotIndex"))`,
  `CREATE INDEX IF NOT EXISTS farm_plots_user_idx ON farm_plots ("userId")`,
  // علاج بالإحالة: صديق مدعو اشترى أول حيوان → يُعالج مرضى المدعو (مرة واحدة لكل صديق)
  `CREATE TABLE IF NOT EXISTS farm_cure_grants ("userId" INTEGER NOT NULL, "sourceUserId" INTEGER NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(), PRIMARY KEY ("userId", "sourceUserId"))`,
  `INSERT INTO farm_animal_catalog ("animalKey", "animalType", tier, "displayName", "productType", "productName", price, "dailyRate") VALUES
   ('chicken_1','chicken',1,'الدجاجة الأولى','egg','بيضة',50,0.035),
   ('chicken_2','chicken',2,'الدجاجة الثانية','egg','بيضة',75,0.035),
   ('sheep_1','sheep',1,'الغنمة الأولى','sheep_milk','حليب الأغنام',100,0.035),
   ('sheep_2','sheep',2,'الغنمة الثانية','sheep_milk','حليب الأغنام',150,0.035),
   ('goat_1','goat',1,'الماعز الأول','goat_milk','حليب الماعز',200,0.035),
   ('goat_2','goat',2,'الماعز الثاني','goat_milk','حليب الماعز',250,0.035),
   ('bee_1','bee',1,'خلية النحل الأولى','honey','العسل',300,0.035),
   ('bee_2','bee',2,'خلية النحل الثانية','honey','العسل',450,0.035),
   ('cow_1','cow',1,'البقرة الأولى','cow_milk','حليب الأبقار',600,0.035),
   ('cow_2','cow',2,'البقرة الثانية','cow_milk','حليب الأبقار',1000,0.035),
   ('pig_1','pig',1,'الخنزير الأول','pig_product','منتج الخنزير',1500,0.035),
   ('pig_2','pig',2,'الخنزير الثاني','pig_product','منتج الخنزير',2000,0.035)
   ON CONFLICT ("animalKey") DO NOTHING`,
];

async function ensureFarmSchema(db: any) {
  if (!farmSchemaPromise) {
    farmSchemaPromise = (async () => {
      await ensureSettingsTable(db);
      for (const stmt of FARM_DDL) await db.execute(sql.raw(stmt));
      // تحويل أسعار الكتالوج إلى عملات (×100) مرة واحدة فقط، بشكل ذري
      await db.transaction(async (tx: any) => {
        const r: any = await tx.execute(sql`INSERT INTO app_settings (key, value) VALUES ('farm_coin_scale_v1', 'done') ON CONFLICT (key) DO NOTHING RETURNING key`);
        const rows = Array.isArray(r) ? r : (r?.rows ?? []);
        if (rows.length > 0) await tx.execute(sql`UPDATE farm_animal_catalog SET price = price * 100, "updatedAt" = NOW()`);
      });
      // تقليص الأراضي إلى 5 قطع فقط (مرة واحدة): تُنقل المحاصيل من الأراضي الزائدة إلى أراضٍ فارغة ثم تُحذف الزائدة
      await db.transaction(async (tx: any) => {
        const r: any = await tx.execute(sql`INSERT INTO app_settings (key, value) VALUES ('farm_plots_five_v1', 'done') ON CONFLICT (key) DO NOTHING RETURNING key`);
        if (rowsOf(r).length === 0) return;
        const users = rowsOf(await tx.execute(sql`SELECT DISTINCT "userId" FROM farm_plots WHERE "plotIndex" >= ${PLOT_LAYOUT.length}`));
        for (const u of users) {
          const uid = u.userId;
          const extras = rowsOf(await tx.execute(sql`SELECT * FROM farm_plots WHERE "userId" = ${uid} AND "plotIndex" >= ${PLOT_LAYOUT.length} AND "cropType" IS NOT NULL ORDER BY "plotIndex"`));
          const free = rowsOf(await tx.execute(sql`SELECT id FROM farm_plots WHERE "userId" = ${uid} AND "plotIndex" < ${PLOT_LAYOUT.length} AND "cropType" IS NULL ORDER BY "plotIndex"`));
          for (const e of extras) {
            const dest = free.shift();
            if (!dest) break;
            await tx.execute(sql`UPDATE farm_plots SET "cropType" = ${e.cropType}, "plantedAt" = ${e.plantedAt}, "readyAt" = ${e.readyAt}, stage = ${e.stage}, state = ${e.state} WHERE id = ${dest.id}`);
          }
          await tx.execute(sql`DELETE FROM farm_plots WHERE "userId" = ${uid} AND "plotIndex" >= ${PLOT_LAYOUT.length}`);
        }
        for (let i = 0; i < PLOT_LAYOUT.length; i++) {
          await tx.execute(sql`UPDATE farm_plots SET x = ${PLOT_LAYOUT[i][0]}, y = ${PLOT_LAYOUT[i][1]} WHERE "plotIndex" = ${i}`);
        }
      });
    })().catch((e) => { farmSchemaPromise = null; throw e; });
  }
  return farmSchemaPromise;
}

/** يتيح لوحدات أخرى (عجلة الحظ) التأكد من وجود جداول المزرعة قبل الكتابة فيها. */
export async function ensureFarmTables(db: any) { await ensureFarmSchema(db); }

export async function getFarmCatalog() {
  const db = await getDb();
  if (!db) return [];
  await ensureFarmSchema(db);
  return db.select().from(farmAnimalCatalog).where(eq(farmAnimalCatalog.active, true)).orderBy(farmAnimalCatalog.price);
}

/** يضمن وجود صفوف حقول المحاصيل والمخزون للمستخدم */
async function ensureUserCropRows(tx: any, userId: number) {
  for (const cropType of CROP_TYPES) {
    await tx.execute(sql`INSERT INTO farm_crop_fields ("userId", "cropType") VALUES (${userId}, ${cropType}) ON CONFLICT ("userId", "cropType") DO NOTHING`);
    await tx.execute(sql`INSERT INTO farm_crop_stock ("userId", "cropType", quantity) VALUES (${userId}, ${cropType}, 0) ON CONFLICT ("userId", "cropType") DO NOTHING`);
  }
}


function rowsOf(r: any): any[] { return Array.isArray(r) ? r : (r?.rows ?? []); }

/** ينشئ أراضي المستخدم عند أول دخول: ينقل زراعاته القديمة أو يمنحه محاصيل ناضجة (مرة واحدة فقط) */
async function ensureUserPlots(tx: any, userId: number) {
  const existing = rowsOf(await tx.execute(sql`SELECT "plotIndex" FROM farm_plots WHERE "userId" = ${userId}`));
  if (existing.length >= PLOT_LAYOUT.length) return;
  // قفل استشاري لمنع إنشاء مزدوج عند طلبين متزامنين
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${userId}::bigint + 7700000000)`);
  const again = rowsOf(await tx.execute(sql`SELECT "plotIndex" FROM farm_plots WHERE "userId" = ${userId}`));
  if (again.length >= PLOT_LAYOUT.length) return;
  for (let i = 0; i < PLOT_LAYOUT.length; i++) {
    await tx.execute(sql`INSERT INTO farm_plots ("userId", "plotIndex", x, y) VALUES (${userId}, ${i}, ${PLOT_LAYOUT[i][0]}, ${PLOT_LAYOUT[i][1]}) ON CONFLICT ("userId", "plotIndex") DO NOTHING`);
  }
  // حساب لديه أراضٍ سابقاً: أضيفت له الأرض الجديدة فارغة فقط، دون نقل زراعات أو منحة
  if (again.length) return;
  const now = new Date();
  const old = rowsOf(await tx.execute(sql`SELECT "cropType", "plantedAt", "readyAt" FROM farm_crop_fields WHERE "userId" = ${userId} AND "plantedAt" IS NOT NULL AND "readyAt" IS NOT NULL`));
  const stock = rowsOf(await tx.execute(sql`SELECT COALESCE(SUM(quantity),0)::int AS q FROM farm_crop_stock WHERE "userId" = ${userId}`));
  if (old.length) {
    // انقل الزراعات الجارية إلى الأراضي الجديدة بنفس أوقاتها
    let i = 0;
    for (const f of old) {
      await tx.execute(sql`UPDATE farm_plots SET "cropType" = ${f.cropType}, "plantedAt" = ${f.plantedAt}, "readyAt" = ${f.readyAt}, state = 'growing' WHERE "userId" = ${userId} AND "plotIndex" = ${i}`);
      i++;
    }
    return;
  }
  const hadActivity = Number(stock[0]?.q ?? 0) > 0;
  if (hadActivity) return; // حساب قديم له نشاط: لا منحة ابتدائية
  // حساب جديد: 5 محاصيل ناضجة جاهزة للحصاد، مرة واحدة
  for (let i = 0; i < STARTER_CROPS.length; i++) {
    const c = STARTER_CROPS[i];
    const planted = new Date(now.getTime() - CROP_GROW_MS_BY_TYPE[c]);
    await tx.execute(sql`UPDATE farm_plots SET "cropType" = ${c}, "plantedAt" = ${planted.toISOString()}, "readyAt" = ${now.toISOString()}, stage = 4, state = 'ready' WHERE "userId" = ${userId} AND "plotIndex" = ${i}`);
  }
}

/** يحسب مرحلة كل أرض ويحفظ التغييرات (النمو يستمر مع الوقت الحقيقي) */
async function syncUserPlots(tx: any, userId: number, now: Date) {
  const rows = rowsOf(await tx.execute(sql`SELECT * FROM farm_plots WHERE "userId" = ${userId} ORDER BY "plotIndex"`));
  const out: any[] = [];
  for (const r of rows) {
    let stage = 0, state = "empty", progress = 0;
    if (r.cropType && r.plantedAt && r.readyAt) {
      const a = new Date(r.plantedAt).getTime(), b = new Date(r.readyAt).getTime();
      progress = b > a ? Math.min(1, Math.max(0, (now.getTime() - a) / (b - a))) : 1;
      stage = cropStageFor(progress);
      state = progress >= 1 ? "ready" : "growing";
    }
    if (stage !== r.stage || state !== r.state) {
      await tx.execute(sql`UPDATE farm_plots SET stage = ${stage}, state = ${state} WHERE id = ${r.id}`);
    }
    out.push({
      id: r.id, plotIndex: r.plotIndex, x: r.x, y: r.y,
      cropType: r.cropType ?? null, cropName: r.cropType ? (CROP_NAMES[r.cropType] ?? r.cropType) : null,
      plantedAt: r.plantedAt ? new Date(r.plantedAt).toISOString() : null,
      readyAt: r.readyAt ? new Date(r.readyAt).toISOString() : null,
      stage, state, progress,
    });
  }
  return out;
}

export async function getFarmState(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureFarmSchema(db);
  const now = new Date();
  await db.transaction(async (tx) => {
    await ensureUserCropRows(tx, userId);
    await ensureUserPlots(tx, userId);
    const owned = await tx.select().from(farmAnimals).where(and(eq(farmAnimals.userId, userId), eq(farmAnimals.active, true)));
    for (const animal of owned) {
      const lastFed = animal.lastFedAt ? new Date(animal.lastFedAt).getTime() : 0;
      const isSick = !!animal.sickAt;
      // مرض تلقائي فقط بعد انتهاء دورة الإطعام (10س) + مهلة السماح (30د)
      if (!isSick && lastFed > 0 && now.getTime() - lastFed >= FEED_CYCLE_MS + FEED_GRACE_MS) {
        await tx.update(farmAnimals).set({ sickAt: now }).where(eq(farmAnimals.id, animal.id));
        continue; // مريض → لا إنتاج
      }
      if (isSick) continue;
      // لا إنتاج إن لم يُطعم خلال النافذة الحالية (بعد 10 ساعات يتوقف الإنتاج حتى الإطعام)
      if (!lastFed || now.getTime() - lastFed >= FEED_CYCLE_MS) continue;
      if (animal.nextProductionAt.getTime() > now.getTime()) continue;
      const pending = await tx.select({ id: farmProductions.id }).from(farmProductions).where(and(eq(farmProductions.animalId, animal.id), sql`${farmProductions.collectedAt} IS NULL`)).limit(1);
      if (pending.length) continue;
      const amount = multiplyDecimalsTo8(animal.purchasePrice, animal.dailyRate);
      await tx.insert(farmProductions).values({ userId, animalId: animal.id, productType: animal.productType, productName: animal.productName, amount, producedAt: now }).onConflictDoNothing();
    }
  });
  const plotsView = await db.transaction((tx) => syncUserPlots(tx, userId, now));
  const [catalog, animals, productions, balances, cropStock, cropFields] = await Promise.all([
    getFarmCatalog(),
    db.select().from(farmAnimals).where(and(eq(farmAnimals.userId, userId), eq(farmAnimals.active, true))).orderBy(desc(farmAnimals.purchasedAt)),
    db.select().from(farmProductions).where(eq(farmProductions.userId, userId)).orderBy(desc(farmProductions.producedAt)),
    getWalletBalances(userId),
    db.select().from(farmCropStock).where(eq(farmCropStock.userId, userId)),
    db.select().from(farmCropFields).where(eq(farmCropFields.userId, userId)),
  ]);
  const animalsView = animals.map((a) => {
    const lastFed = a.lastFedAt ? new Date(a.lastFedAt).getTime() : 0;
    const sick = !!a.sickAt;
    const elapsed = lastFed > 0 ? now.getTime() - lastFed : Number.POSITIVE_INFINITY;
    // يحتاج طعاماً: انتهت دورة الـ10 ساعات وما زال ضمن مهلة الـ30 دقيقة (أو لم يُطعم أصلاً)
    const needsFeed = !sick && elapsed >= FEED_CYCLE_MS;
    // ضمن مهلة السماح: بعد 10س وقبل 10س+30د
    const inGrace = needsFeed && elapsed < FEED_CYCLE_MS + FEED_GRACE_MS;
    const feedDeadline = lastFed ? new Date(lastFed + FEED_CYCLE_MS).toISOString() : null;
    const graceDeadline = lastFed ? new Date(lastFed + FEED_CYCLE_MS + FEED_GRACE_MS).toISOString() : null;
    // الوقت المتبقي حتى موعد الإطعام التالي (موجب أثناء الدورة، صفر أو سالب بعدها)
    const feedRemainingMs = lastFed ? Math.max(0, lastFed + FEED_CYCLE_MS - now.getTime()) : 0;
    // الوقت المتبقي من مهلة السماح (موجب فقط أثناء المهلة)
    const graceRemainingMs = inGrace ? Math.max(0, lastFed + FEED_CYCLE_MS + FEED_GRACE_MS - now.getTime()) : 0;
    return {
      ...a,
      isSick: sick,
      needsFeed,
      inGrace,
      feedDeadline,
      graceDeadline,
      feedRemainingMs,
      graceRemainingMs,
      canProduce: !sick && lastFed > 0 && elapsed < FEED_CYCLE_MS,
    };
  });
  const fieldsView = cropFields.map((f) => {
    const ready = f.readyAt && new Date(f.readyAt).getTime() <= now.getTime();
    const growing = !!f.plantedAt && !!f.readyAt && !ready;
    return {
      ...f,
      cropName: CROP_NAMES[f.cropType] ?? f.cropType,
      status: ready ? "ready" : growing ? "growing" : "empty",
      readyAt: f.readyAt ? new Date(f.readyAt).toISOString() : null,
    };
  });
  const stockView = CROP_TYPES.map((t) => {
    const row = cropStock.find((s) => s.cropType === t);
    return { cropType: t, cropName: CROP_NAMES[t], quantity: row?.quantity ?? 0 };
  });
  return {
    catalog,
    animals: animalsView,
    productions,
    wallet: balances.find((b) => b.currency === FARM_CURRENCY)?.amount ?? "0",
    usdt: balances.find((b) => b.currency === "USDT")?.amount ?? "0",
    crops: { stock: stockView, fields: fieldsView, plots: plotsView, growMsByType: CROP_GROW_MS_BY_TYPE, growMs: CROP_GROW_MS, feedMs: FEED_CYCLE_MS, graceMs: FEED_GRACE_MS, feedCost: FEED_COST, harvestYield: CROP_HARVEST_YIELD },
    now: now.toISOString(),
  };
}

/** علاج حيوانات المدعِي عند شراء الصديق المدعو لأول حيوان */
async function cureReferrerSickAnimalsOnFirstPurchase(tx: any, buyerId: number, animalId: number) {
  try {
    const u = (await tx.select({ referredById: users.referredById }).from(users).where(eq(users.id, buyerId)).limit(1))[0];
    const referrerId = u?.referredById;
    if (!referrerId || referrerId === buyerId) return { cured: 0, reason: "no_referrer" };
    const prior = await tx.select({ id: farmAnimals.id }).from(farmAnimals).where(and(eq(farmAnimals.userId, buyerId), sql`${farmAnimals.id} <> ${animalId}`)).limit(1);
    if (prior.length) return { cured: 0, reason: "not_first_animal" };
    const ins = await tx.insert(farmCureGrants).values({ userId: referrerId, sourceUserId: buyerId }).onConflictDoNothing().returning();
    if (!ins.length) return { cured: 0, reason: "already_granted" };
    const now = new Date();
    const cured = await tx
      .update(farmAnimals)
      .set({ sickAt: null, lastFedAt: now })
      .where(and(eq(farmAnimals.userId, referrerId), eq(farmAnimals.active, true), sql`${farmAnimals.sickAt} IS NOT NULL`))
      .returning({ id: farmAnimals.id });
    return { cured: cured.length, reason: "ok" };
  } catch (e) {
    console.error("[farm] cure grant failed:", e instanceof Error ? e.message : e);
    return { cured: 0, reason: "error" };
  }
}

export async function buyFarmAnimal(userId: number, catalogId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureFarmSchema(db);
  await ensureWheelSchema(db).catch((e) => console.error("[wheel] schema:", e instanceof Error ? e.message : e));
  return db.transaction(async (tx) => {
    const item = (await tx.select().from(farmAnimalCatalog).where(and(eq(farmAnimalCatalog.id, catalogId), eq(farmAnimalCatalog.active, true))).limit(1))[0];
    if (!item) throw new TRPCError({ code: "BAD_REQUEST", message: "هذا الحيوان غير متاح للشراء" });
    const debited = await tx.update(walletBalances).set({ amount: sql`${walletBalances.amount} - ${item.price}`, updatedAt: new Date() }).where(and(eq(walletBalances.userId, userId), eq(walletBalances.currency, FARM_CURRENCY), gte(walletBalances.amount, item.price))).returning({ id: walletBalances.id });
    if (!debited.length) throw new TRPCError({ code: "BAD_REQUEST", message: "رصيد عملات المزرعة غير كافٍ لشراء هذا الحيوان" });
    const now = new Date();
    const animal = (await tx.insert(farmAnimals).values({
      userId,
      catalogId: item.id,
      animalKey: item.animalKey,
      animalType: item.animalType,
      displayName: item.displayName,
      productType: item.productType,
      productName: item.productName,
      purchasePrice: item.price,
      dailyRate: item.dailyRate,
      purchasedAt: now,
      nextProductionAt: new Date(now.getTime() + FARM_CYCLE_MS),
      lastFedAt: now,
      sickAt: null,
    }).returning())[0];
    await tx.insert(transactions).values({ transactionId: `FBUY-${randomUUID().replace(/-/g, "")}`, userId, type: "farm_purchase", amount: item.price, currency: FARM_CURRENCY, status: "completed" });
    // عجلة الحظ: أول حيوان يشتريه صديق مدعو = دورة مجانية لصاحب رابط الدعوة
    await grantReferralSpinOnFirstAnimal(tx, { userId, animalId: animal.id });
    // علاج حيوانات المدعِي إن كان هذا أول حيوان للصديق المدعو
    const cure = await cureReferrerSickAnimalsOnFirstPurchase(tx, userId, animal.id);
    return { success: true, animal, cure };
  });
}

/** زراعة محصول في أرض فارغة محددة — تبدأ المحصول فوراً وينمو بالوقت الحقيقي */
export async function plantInPlot(userId: number, plotId: number, cropType: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (!CROP_TYPES.includes(cropType as CropType)) throw new TRPCError({ code: "BAD_REQUEST", message: "نوع المحصول غير معروف" });
  await ensureFarmSchema(db);
  await ensureMissionSchema(db);
  return db.transaction(async (tx) => {
    await ensureUserPlots(tx, userId);
    const plot = rowsOf(await tx.execute(sql`SELECT * FROM farm_plots WHERE id = ${plotId} AND "userId" = ${userId} FOR UPDATE`))[0];
    if (!plot) throw new TRPCError({ code: "NOT_FOUND", message: "الأرض غير موجودة" });
    if (plot.cropType) throw new TRPCError({ code: "BAD_REQUEST", message: plot.state === "ready" ? "احصد المحصول أولاً قبل الزراعة من جديد" : "هذه الأرض مزروعة وما زالت تنمو" });
    const now = new Date();
    const readyAt = new Date(now.getTime() + CROP_GROW_MS_BY_TYPE[cropType]);
    await tx.execute(sql`UPDATE farm_plots SET "cropType" = ${cropType}, "plantedAt" = ${now.toISOString()}, "readyAt" = ${readyAt.toISOString()}, stage = 0, state = 'growing' WHERE id = ${plotId}`);
    await recordMissionAction(tx, userId, "plant");
    return { success: true, plotId, cropType, cropName: CROP_NAMES[cropType], plantedAt: now.toISOString(), readyAt: readyAt.toISOString() };
  });
}

async function harvestPlotsTx(tx: any, userId: number, plotId: number | null) {
  await ensureUserCropRows(tx, userId);
  await ensureUserPlots(tx, userId);
  const now = new Date();
  const rows = plotId == null
    ? rowsOf(await tx.execute(sql`SELECT * FROM farm_plots WHERE "userId" = ${userId} AND "cropType" IS NOT NULL AND "readyAt" <= ${now.toISOString()} ORDER BY "plotIndex" FOR UPDATE`))
    : rowsOf(await tx.execute(sql`SELECT * FROM farm_plots WHERE id = ${plotId} AND "userId" = ${userId} FOR UPDATE`));
  if (plotId != null && !rows.length) throw new TRPCError({ code: "NOT_FOUND", message: "الأرض غير موجودة" });
  const gained: Record<string, number> = {};
  let count = 0;
  for (const r of rows) {
    if (!r.cropType || !r.readyAt || new Date(r.readyAt).getTime() > now.getTime()) {
      if (plotId != null) throw new TRPCError({ code: "BAD_REQUEST", message: r.cropType ? "المحصول غير جاهز للحصاد بعد" : "لا يوجد محصول في هذه الأرض" });
      continue;
    }
    await tx.execute(sql`UPDATE farm_plots SET "cropType" = NULL, "plantedAt" = NULL, "readyAt" = NULL, stage = 0, state = 'empty' WHERE id = ${r.id}`);
    await tx.execute(sql`UPDATE farm_crop_stock SET quantity = quantity + ${CROP_HARVEST_YIELD} WHERE "userId" = ${userId} AND "cropType" = ${r.cropType}`);
    gained[r.cropType] = (gained[r.cropType] ?? 0) + CROP_HARVEST_YIELD;
    count++;
  }
  if (plotId == null && count === 0) throw new TRPCError({ code: "BAD_REQUEST", message: "لا يوجد محصول ناضج للحصاد" });
  return { success: true, count, gained, total: count * CROP_HARVEST_YIELD };
}

/** حصاد أرض واحدة ناضجة → المحصول يذهب إلى المخزن وتفرغ الأرض */
export async function harvestPlot(userId: number, plotId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureFarmSchema(db);
  return db.transaction((tx) => harvestPlotsTx(tx, userId, plotId));
}

/** حصاد كل الأراضي الناضجة فقط */
export async function harvestAllPlots(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureFarmSchema(db);
  return db.transaction((tx) => harvestPlotsTx(tx, userId, null));
}

/** إطعام حيوان: يخصم محصولاً من المخزن ويحدّث lastFedAt. لا يعالج المرض. */
export async function feedFarmAnimal(userId: number, animalId: number, cropType: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (!CROP_TYPES.includes(cropType as CropType)) throw new TRPCError({ code: "BAD_REQUEST", message: "نوع الطعام غير معروف" });
  await ensureFarmSchema(db);
  await ensureMissionSchema(db);
  return db.transaction(async (tx) => {
    const animal = (await tx.select().from(farmAnimals).where(and(eq(farmAnimals.id, animalId), eq(farmAnimals.userId, userId), eq(farmAnimals.active, true))).limit(1))[0];
    if (!animal) throw new TRPCError({ code: "BAD_REQUEST", message: "الحيوان غير موجود" });
    if (animal.sickAt) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "الحيوان مريض ولا ينفعه الطعام. ادعُ صديقاً يسجّل ويشتري حيواناً لعلاج مرضاك.",
      });
    }
    const stock = (await tx.select().from(farmCropStock).where(and(eq(farmCropStock.userId, userId), eq(farmCropStock.cropType, cropType))).limit(1))[0];
    if (!stock || stock.quantity < FEED_COST) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `لا يوجد ${CROP_NAMES[cropType] ?? cropType} كافٍ في المخزن. ازرع واحصد أولاً.` });
    }
    await tx.update(farmCropStock).set({ quantity: sql`${farmCropStock.quantity} - ${FEED_COST}` }).where(and(eq(farmCropStock.id, stock.id), gte(farmCropStock.quantity, FEED_COST)));
    await recordMissionAction(tx, userId, "feed");
    const now = new Date();
    await tx.update(farmAnimals).set({ lastFedAt: now }).where(eq(farmAnimals.id, animal.id));
    return {
      success: true,
      animalId: animal.id,
      animalName: animal.displayName,
      cropType,
      cropName: CROP_NAMES[cropType],
      lastFedAt: now.toISOString(),
      feedDeadline: new Date(now.getTime() + FEED_CYCLE_MS).toISOString(),
    };
  });
}

export async function collectFarmProduction(userId: number, productionId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureFarmSchema(db);
  return db.transaction(async (tx) => {
    const production = (await tx.select().from(farmProductions).where(and(eq(farmProductions.id, productionId), eq(farmProductions.userId, userId), sql`${farmProductions.collectedAt} IS NULL`)).limit(1))[0];
    if (!production) throw new TRPCError({ code: "BAD_REQUEST", message: "هذا المنتج غير موجود أو تم جمعه مسبقاً" });
    const now = new Date();
    const claimed = await tx.update(farmProductions).set({ collectedAt: now }).where(and(eq(farmProductions.id, productionId), eq(farmProductions.userId, userId), sql`${farmProductions.collectedAt} IS NULL`)).returning({ id: farmProductions.id });
    if (!claimed.length) throw new TRPCError({ code: "BAD_REQUEST", message: "تم جمع هذا المنتج مسبقاً" });
    const animal = (await tx.select().from(farmAnimals).where(and(eq(farmAnimals.id, production.animalId), eq(farmAnimals.userId, userId))).limit(1))[0];
    if (!animal) throw new TRPCError({ code: "BAD_REQUEST", message: "الحيوان المرتبط بهذا المنتج غير موجود" });
    await tx.update(farmAnimals).set({ nextProductionAt: new Date(now.getTime() + FARM_CYCLE_MS) }).where(eq(farmAnimals.id, animal.id));
    // الجمع يضيف المنتج إلى المخزن فقط — لا تُضاف عملات حتى يبيع المستخدم المنتج من المخزن
    return { success: true, amount: production.amount, productName: production.productName, productType: production.productType, animalName: animal.displayName };
  });
}

/** بيع منتجات من المخزن: يخصم الكمية المطلوبة من المنتجات المجمّعة غير المبيعة ويضيف قيمتها إلى رصيد عملات المزرعة */
export async function sellFarmProducts(userId: number, productType: string, quantity: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  if (!Number.isInteger(quantity) || quantity < 1) throw new TRPCError({ code: "BAD_REQUEST", message: "الكمية يجب أن تكون عدداً صحيحاً أكبر من صفر" });
  await ensureFarmSchema(db);
  return db.transaction(async (tx) => {
    const stock = await tx
      .select()
      .from(farmProductions)
      .where(and(
        eq(farmProductions.userId, userId),
        eq(farmProductions.productType, productType),
        sql`${farmProductions.collectedAt} IS NOT NULL`,
        sql`${farmProductions.soldAt} IS NULL`,
      ))
      .orderBy(farmProductions.collectedAt)
      .limit(quantity);
    if (stock.length < quantity) {
      throw new TRPCError({ code: "BAD_REQUEST", message: stock.length === 0 ? "لا توجد كمية كافية من هذا المنتج في المخزن" : `المتوفر في المخزن ${stock.length} فقط` });
    }
    const now = new Date();
    const ids = stock.map((p) => p.id);
    await tx.update(farmProductions).set({ soldAt: now }).where(and(eq(farmProductions.userId, userId), inArray(farmProductions.id, ids)));
    // جمع المبالغ بدقة عشرية كنصوص numeric
    let total = "0";
    for (const p of stock) {
      total = addDecimalsTo8(total, String(p.amount));
    }
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("update");
    const balance = (await tx.select().from(walletBalances).where(and(eq(walletBalances.userId, userId), eq(walletBalances.currency, FARM_CURRENCY))).limit(1))[0];
    if (balance) {
      await tx.update(walletBalances).set({ amount: sql`${walletBalances.amount} + ${total}`, updatedAt: now }).where(eq(walletBalances.id, balance.id));
    } else {
      await tx.insert(walletBalances).values({ userId, currency: FARM_CURRENCY, amount: total });
    }
    await tx.insert(transactions).values({
      transactionId: `FSALE-${randomUUID().replace(/-/g, "")}`,
      userId,
      type: "farm_earning",
      amount: total,
      currency: FARM_CURRENCY,
      status: "completed",
    });
    return {
      success: true,
      productType,
      productName: stock[0].productName,
      quantity: stock.length,
      amount: total,
    };
  });
}

export async function listFarmAdminOverview() {
  const db = await getDb();
  if (!db) return { catalog: [], animals: [], productions: [] };
  await ensureFarmSchema(db);
  const [catalog, animals, productions] = await Promise.all([
    db.select().from(farmAnimalCatalog).orderBy(farmAnimalCatalog.price),
    db.select().from(farmAnimals).orderBy(desc(farmAnimals.purchasedAt)),
    db.select().from(farmProductions).orderBy(desc(farmProductions.producedAt)),
  ]);
  return { catalog, animals, productions };
}

export async function updateFarmCatalogItem(input: { id: number; price: string; dailyRate: string; active: boolean }) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  await ensureFarmSchema(db);
  if (!/^\d+(\.\d{1,8})?$/.test(input.price) || Number(input.price) <= 0) throw new Error("سعر الحيوان غير صالح");
  if (!/^0(\.\d{1,6})?$/.test(input.dailyRate) || Number(input.dailyRate) <= 0 || Number(input.dailyRate) > 1) throw new Error("نسبة الإنتاج غير صالحة");
  const updated = await db.update(farmAnimalCatalog).set({ price: input.price, dailyRate: input.dailyRate, active: input.active, updatedAt: new Date() }).where(eq(farmAnimalCatalog.id, input.id)).returning();
  if (!updated.length) throw new Error("نوع الحيوان غير موجود");
  return updated[0];
}
