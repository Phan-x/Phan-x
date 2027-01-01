/** مهام المزرعة: التحقق والمكافآت في الخادم فقط. */
import { TRPCError } from "@trpc/server";
import { sql } from "drizzle-orm";
import { getDb, ensureFarmTables } from "./db";
import { rowsOf } from "./wheel-core";

export const REWARDS = { starter: 500, invite5: 1000 } as const;
export type MissionKey = keyof typeof REWARDS;
const INVITES = 5;

let missionSchemaReady = false;
export async function ensureMissionSchema(db: any) {
  if (missionSchemaReady) return;
  await db.execute(sql`CREATE TABLE IF NOT EXISTS farm_mission_claims ("userId" INTEGER NOT NULL, mission VARCHAR(32) NOT NULL, "claimedAt" TIMESTAMP NOT NULL DEFAULT NOW(), PRIMARY KEY ("userId", mission))`);
  await db.execute(sql`CREATE TABLE IF NOT EXISTS farm_mission_actions ("userId" INTEGER NOT NULL, action VARCHAR(16) NOT NULL, "doneAt" TIMESTAMP NOT NULL DEFAULT NOW(), PRIMARY KEY ("userId", action))`);
  missionSchemaReady = true;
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
  // استعلام واحد بدل خمسة. الإطعام والزراعة يُحتسبان بعد استلام مكافأة المجموعة الأولى
  const r = rowsOf(await q.execute(sql`SELECT
    ARRAY_TO_STRING(ARRAY(SELECT mission FROM farm_mission_claims WHERE "userId" = ${userId}), ',') AS claims,
    (SELECT COUNT(*)::int FROM farm_animals WHERE "userId" = ${userId}) AS animals,
    (SELECT COUNT(*)::int FROM farm_productions WHERE "userId" = ${userId} AND "animalId" > 0 AND "collectedAt" IS NOT NULL) AS collected,
    ARRAY_TO_STRING(ARRAY(SELECT a.action FROM farm_mission_actions a JOIN farm_mission_claims c ON c."userId" = a."userId" AND c.mission = 'starter'
      WHERE a."userId" = ${userId} AND a."doneAt" >= c."claimedAt"), ',') AS actions,
    (SELECT COUNT(*)::int FROM users u WHERE u."referredById" = ${userId} AND u.id <> ${userId} AND u."isBanned" IS NOT TRUE
      AND EXISTS (SELECT 1 FROM farm_animals f WHERE f."userId" = u.id)) AS invites`))[0];
  const claims = String(r?.claims ?? "").split(",");
  const actions = String(r?.actions ?? "").split(",");
  const animals = Number(r?.animals ?? 0), collected = Number(r?.collected ?? 0), invites = Number(r?.invites ?? 0);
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
