import { describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import { appRouter } from "../server/routers";
import { WHEEL_MAX_COINS, WHEEL_PRIZES, WHEEL_TOTAL_WEIGHT, pickWheelPrize, wheelPrizeQuantity } from "../server/wheel-core";
import type { TrpcContext } from "../server/_core/context";

const user = { id: 7, openId: "u7", name: "U", email: "u@example.com", loginMethod: "local", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() } as TrpcContext["user"];
const ctx = (u: TrpcContext["user"]): TrpcContext => ({ user: u, req: { protocol: "https", headers: {} } as any, res: {} as any });

describe("wheel odds (server-side)", () => {
  it("weights are exactly 75 / 6.8 / 6.2 / 5.7 / 5.7 / 0.6 percent", () => {
    expect(WHEEL_TOTAL_WEIGHT).toBe(1000);
    const pct = Object.fromEntries(WHEEL_PRIZES.map((p) => [p.key, p.weight / 10]));
    expect(pct).toEqual({ egg: 75, sheep_milk: 6.8, goat_milk: 6.2, cow_milk: 5.7, coins: 5.7, gift_box: 0.6 });
  });
  it("every roll 0..999 maps to the right prize (exact distribution)", () => {
    const count: Record<string, number> = {};
    for (let r = 0; r < WHEEL_TOTAL_WEIGHT; r++) { const k = pickWheelPrize(() => r); count[k] = (count[k] ?? 0) + 1; }
    expect(count).toEqual({ egg: 750, sheep_milk: 68, goat_milk: 62, cow_milk: 57, coins: 57, gift_box: 6 });
  });
  it("real random draws stay close to the configured odds", () => {
    const N = 200_000; const c: Record<string, number> = {};
    for (let i = 0; i < N; i++) { const k = pickWheelPrize(); c[k] = (c[k] ?? 0) + 1; }
    for (const p of WHEEL_PRIZES) expect(Math.abs(c[p.key] / N - p.weight / 1000)).toBeLessThan(0.006);
  });
  it("coins are 1..200, all other prizes are exactly 1", () => {
    for (let i = 0; i < 5000; i++) { const q = wheelPrizeQuantity("coins"); expect(q).toBeGreaterThanOrEqual(1); expect(q).toBeLessThanOrEqual(WHEEL_MAX_COINS); }
    expect(wheelPrizeQuantity("coins", (a) => a)).toBe(1);
    expect(wheelPrizeQuantity("coins", (_a, b) => b - 1)).toBe(200);
    for (const k of ["egg", "sheep_milk", "goat_milk", "cow_milk", "gift_box"] as const) expect(wheelPrizeQuantity(k)).toBe(1);
  });
});

describe("wheel endpoints", () => {
  it("require login", async () => {
    const c = appRouter.createCaller(ctx(null));
    await expect(c.wheel.state()).rejects.toBeInstanceOf(TRPCError);
    await expect(c.wheel.spin({ requestId: "a".repeat(20) })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("validate the request id before touching the database; client cannot choose a prize", async () => {
    const c = appRouter.createCaller(ctx(user));
    await expect(c.wheel.spin({ requestId: "short" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.wheel.spin({ requestId: "bad id with spaces!!" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    // أي حقل إضافي (مثل prize) يُتجاهل: المخطط لا يقبل إلا requestId
    // @ts-expect-error prize is not an accepted input
    await expect(c.wheel.spin({ requestId: "short", prize: "gift_box" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
