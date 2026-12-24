/** مهام المزرعة: التحقق والمكافآت في الخادم فقط. */
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { getDb, ensureFarmTables } from "./db";
import { rowsOf } from "./wheel-core";

export const REWARDS = { starter: 500, invite5: 1000 } as const;
export type MissionKey = keyof typeof REWARDS;
const INVITES = 5;

export async function ensureMissionSchema(db: any) {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS farm_mission_claims ("userId" INTEGER NOT NULL, mission VARCHAR(32) NOT NULL, "claimedAt" TIMESTAMP NOT NULL DEFAULT NOW(), PRIMARY KEY ("userId", mission))`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS farm_mission_actions ("userId" INTEGER NOT NULL, action VARCHAR(16) NOT NULL, "doneAt" TIMESTAMP NOT NULL DEFAULT NOW(), PRIMARY KEY ("userId", action))`);
}

/** يُستدعى داخل معاملة الإطعام/الزراعة الناجحة. */
export async function recordMissionAction(tx: any, userId: number, action: "feed" | "plant") {
  await tx.execute(sql`INSERT INTO farm_mission_actions ("userId", action, "doneAt") VALUES (${userId}, ${action}, NOW())
    ON CONFLICT ("userId", action) DO UPDATE SET "doneAt" = NOW()`);
}

async function prepare() {
  const db: any = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "قاعدة البيانات غير متاحة" });
  await ensureFarmTables(db);
  await ensureMissionSchema(db);
  return db;
}

async function progress(q: any, userId: number) {
  const one = async (query: any) => Number(rowsOf(await q.execute(query))[0]?.c ?? 0);
  const claims = rowsOf(await q.execute(sql`SELECT mission FROM farm_mission_claims WHERE "userId" = ${userId}`)).map((r: any) => r.mission);
  const animals = await one(sql`SELECT COUNT(*)::int AS c FROM farm_animals WHERE "userId" = ${userId}`);
  const collected = await one(sql`SELECT COUNT(*)::int AS c FROM farm_productions WHERE "userId" = ${userId} AND "animalId" > 0 AND "collectedAt" IS NOT NULL`);
  // الإطعام والزراعة يُحتسبان بعد استلام مكافأة المجموعة الأولى
  const actions = rowsOf(await q.execute(sql`SELECT a.action FROM farm_mission_actions a JOIN farm_mission_claims c ON c."userId" = a."userId" AND c.mission = 'starter'
    WHERE a."userId" = ${userId} AND a."doneAt" >= c."claimedAt"`)).map((r: any) => r.action);
  // صديق مسجَّل برابط الدعوة، غير محظور، واشترى حيواناً واحداً على الأقل
  const invites = await one(sql`SELECT COUNT(*)::int AS c FROM users u WHERE u."referredById" = ${userId} AND u.id <> ${userId} AND u."isBanned" IS NOT TRUE
    AND EXISTS (SELECT 1 FROM farm_animals f WHERE f."userId" = u.id)`);
  return {
    starterClaimed: claims.includes("starter"),
    inviteClaimed: claims.includes("invite5"),
    bought: animals >= 1, owns: animals >= 1, collected: collected >= 1,
    fed: actions.includes("feed"), planted: actions.includes("plant"),
    invites: Math.min(invites, INVITES),
  };
}

export async function getMissions(userId: number) {
  return progress(await prepare(), userId);
}

export async function claimMission(userId: number, mission: MissionKey) {
  const db = await prepare();
  return db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`);
    const p = await progress(tx, userId);
    const ok = mission === "starter" ? p.bought && p.owns && p.collected : p.starterClaimed && p.invites >= INVITES;
    if (!ok) throw new TRPCError({ code: "BAD_REQUEST", message: "لم تكتمل شروط المهمة بعد" });
    // المفتاح الأساسي يضمن منح المكافأة مرة واحدة فقط
    const ins = rowsOf(await tx.execute(sql`INSERT INTO farm_mission_claims ("userId", mission) VALUES (${userId}, ${mission}) ON CONFLICT DO NOTHING RETURNING mission`));
    if (!ins.length) throw new TRPCError({ code: "BAD_REQUEST", message: "استلمت هذه المكافأة من قبل" });
    const amount = String(REWARDS[mission]);
    await tx.execute(sql`INSERT INTO wallet_balances ("userId", currency, amount, "updatedAt")
      SELECT ${userId}::integer, 'COIN'::varchar, 0, NOW() WHERE NOT EXISTS (SELECT 1 FROM wallet_balances WHERE "userId" = ${userId} AND currency = 'COIN')`);
    await tx.execute(sql`UPDATE wallet_balances SET amount = amount + ${amount}, "updatedAt" = NOW() WHERE "userId" = ${userId} AND currency = 'COIN'`);
    await tx.execute(sql`INSERT INTO transactions ("transactionId", "userId", type, amount, currency, status) VALUES (${`MISSION-${mission}-${userId}`}, ${userId}, 'farm_earning', ${amount}, 'COIN', 'completed')`);
    return { amount: REWARDS[mission] };
  });
}
