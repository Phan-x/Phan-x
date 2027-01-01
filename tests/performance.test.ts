import { describe, expect, it } from "vitest";
import { nextFarmRefetch } from "../lib/farm-refetch";
import { rateLimit } from "../worker/rate-limit";

describe("farm polling", () => {
  it("waits for the next event within bounds", () => {
    const now = Date.now();
    const at = (ms: number) => ({ crops: { plots: [{ readyAt: new Date(now + ms).toISOString() }] } });
    expect(nextFarmRefetch(at(2_000), now)).toBe(10_000);
    expect(nextFarmRefetch(at(45_000), now)).toBe(46_000);
    expect(nextFarmRefetch(at(3_600_000), now)).toBe(120_000);
  });
});

describe("rate limit", () => {
  it("returns one error per batched call", async () => {
    const env = { AUTH_LIMITER: { limit: async () => ({ success: false }) } };
    const res = await rateLimit(new Request("https://x/api/trpc/auth.login,auth.login?batch=1", { method: "POST" }), env);
    expect(res?.status).toBe(429);
    expect(await res!.json()).toHaveLength(2);
  });
});
