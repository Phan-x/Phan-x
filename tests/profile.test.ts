import { describe, expect, it } from "vitest";
import { appRouter } from "../server/routers";
import type { TrpcContext } from "../server/_core/context";
import { computeAchievements, levelFromAnimals, sanitizeNickname } from "../lib/profile-progress";

function context(user: TrpcContext["user"]): TrpcContext {
  return { user, req: { protocol: "https", headers: {} } as TrpcContext["req"], res: {} as TrpcContext["res"] };
}
const regular = {
  id: 7, openId: "regular-user", name: "Regular User", email: "user@example.com", loginMethod: "manus", role: "user",
  createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date(),
} as NonNullable<TrpcContext["user"]>;

describe("player profile logic", () => {
  it("uses the same level formula as the farm screen", () => {
    expect(levelFromAnimals(0)).toMatchObject({ level: 1, into: 0 });
    expect(levelFromAnimals(3).level).toBe(2);
    expect(levelFromAnimals(7)).toMatchObject({ level: 3, into: 1 });
  });
  it("derives achievements from real farm data", () => {
    const none = computeAchievements([], []);
    expect(none.every((a) => !a.unlocked)).toBe(true);
    const some = computeAchievements([{ animalType: "cow" }], [{ collectedAt: "2026-01-01" }]);
    expect(some.find((a) => a.id === "cows")?.unlocked).toBe(true);
    expect(some.find((a) => a.id === "harvest")?.current).toBe(1);
  });
  it("sanitizes nicknames", () => {
    expect(sanitizeNickname("  مزارع   مميز ")).toBe("مزارع مميز");
    expect(sanitizeNickname("a")).toBeNull();
    expect(sanitizeNickname("x".repeat(25))).toBeNull();
  });
});

describe("profile router access and validation", () => {
  it("rejects anonymous callers", async () => {
    const caller = appRouter.createCaller(context(null));
    await expect(caller.profile.get()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.profile.snapshot()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("rejects invalid input before touching the database", async () => {
    const caller = appRouter.createCaller(context(regular));
    await expect(caller.profile.update({ nickname: "a" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.profile.update({})).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.profile.update({ avatarKey: "custom" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.profile.update({ avatarKey: "custom", avatarData: "data:text/html;base64,AAAA" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
