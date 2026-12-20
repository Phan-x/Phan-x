import { describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import { appRouter } from "../server/routers";
import { applyFee, fromScaled8, getWalletConfig, toScaled8, WALLET_CASHOUT } from "../server/wallet";
import type { TrpcContext } from "../server/_core/context";

const user = { id: 7, openId: "u7", name: "U", email: "u@example.com", loginMethod: "local", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() } as TrpcContext["user"];
const ctx = (u: TrpcContext["user"]): TrpcContext => ({ user: u, req: { protocol: "https", headers: {} } as any, res: {} as any });
const KEY = "abcdefghijklmnopqrstuvwxyz012345";

describe("decimal helpers (no floats)", () => {
  it("parses and formats 8-decimals exactly", () => {
    expect(fromScaled8(toScaled8("0.1") + toScaled8("0.2"))).toBe("0.30000000");
    expect(fromScaled8(toScaled8("1000"))).toBe("1000.00000000");
  });
  it("rejects malformed amounts", () => {
    for (const bad of ["", "-1", "1e3", "abc", "1.123456789", "1,5"]) expect(() => toScaled8(bad)).toThrow();
  });
  it("applies the 5% fee: 1000 coins = 10 USDT gross -> 9.5 USDT net", () => {
    const { fee, net } = applyFee(toScaled8("10"), 5);
    expect(fromScaled8(fee)).toBe("0.50000000");
    expect(fromScaled8(net)).toBe("9.50000000");
  });
});

describe("wallet endpoints", () => {
  it("requires login for every wallet action", async () => {
    const c = appRouter.createCaller(ctx(null));
    await expect(c.wallet.history()).rejects.toBeInstanceOf(TRPCError);
    await expect(c.wallet.convertUsdtToCoins({ amount: "1", idempotencyKey: KEY })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("cash-out is enabled and validates inputs before touching the database", async () => {
    expect(WALLET_CASHOUT.enabled).toBe(true);
    const c = appRouter.createCaller(ctx(user));
    // عملات -> USDT
    await expect(c.wallet.convertCoinsToUsdt({ amount: "-1", idempotencyKey: KEY })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.wallet.convertCoinsToUsdt({ amount: "0.5", idempotencyKey: KEY })).rejects.toMatchObject({ code: "BAD_REQUEST" }); // أقل من الحد الأدنى
    // سحب
    await expect(c.wallet.createWithdrawal({ currency: "USDT", amount: 5, network: "TRC20", address: "not-a-real-address-12345" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.wallet.createWithdrawal({ currency: "USDT", amount: 5, network: "NOPE", address: "T".repeat(34) })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.wallet.createWithdrawal({ currency: "USDT", amount: 1, network: "TRC20", address: "T" + "a".repeat(33) })).rejects.toMatchObject({ code: "BAD_REQUEST" }); // أقل من الحد الأدنى
  });

  it("validates inputs before touching the database", async () => {
    const c = appRouter.createCaller(ctx(user));
    await expect(c.wallet.convertUsdtToCoins({ amount: "-5", idempotencyKey: KEY })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.wallet.convertUsdtToCoins({ amount: "5", idempotencyKey: "short" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.wallet.createDeposit({ currency: "USDT", amount: 5, network: "TRC20", txid: "bad id!" } as any)).rejects.toBeTruthy();
  });

  it("only exposes supported networks and rejects TXIDs from another network", async () => {
    const cfg = getWalletConfig();
    const codes = cfg.depositNetworks.map((n: any) => n.code);
    expect(codes).toEqual(expect.arrayContaining(["TRC20", "ERC20", "BEP20"]));
    expect(codes.every((c: string) => ["TRC20", "ERC20", "BEP20", "TON"].includes(c))).toBe(true);
    expect(codes).not.toContain("SOL"); // غير مدعومة في المحفظة
    expect(codes).not.toContain("TON"); // لا يوجد عنوان TON حقيقي → لا تُعرض
    expect(cfg.withdrawNetworks.every((n: any) => !("address" in n))).toBe(true);
    const c = appRouter.createCaller(ctx(user));
    const evmTx = "0x" + "a".repeat(64);
    const tronTx = "b".repeat(64);
    await expect(c.wallet.createDeposit({ currency: "USDT", amount: 5, network: "TRC20", txid: evmTx })).rejects.toMatchObject({ code: "BAD_REQUEST" }); // TXID لشبكة EVM على TRC20
    await expect(c.wallet.createDeposit({ currency: "USDT", amount: 5, network: "ERC20", txid: tronTx })).rejects.toMatchObject({ code: "BAD_REQUEST" }); // TXID لشبكة Tron على ERC20
    await expect(c.wallet.createDeposit({ currency: "USDT", amount: 5, network: "SOL" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.wallet.createDeposit({ currency: "USDT", amount: 5, network: "TON" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(c.wallet.createWithdrawal({ currency: "USDT", amount: 5, network: "SOL", address: "B9Lxvy9AKQkUJ3YmjckHS2ZFHChC4LJMBcami9xq4JNC" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    // عنوان EVM على شبكة TRC20 مرفوض
    await expect(c.wallet.createWithdrawal({ currency: "USDT", amount: 5, network: "TRC20", address: "0xcCe5FD0B5bd7155426a2679Ce962FcAa344fbE1F" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
