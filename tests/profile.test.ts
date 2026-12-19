import { describe, expect, it } from "vitest";
import { computeAchievements, levelFromAnimals, sanitizeNickname } from "../lib/profile-progress";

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
