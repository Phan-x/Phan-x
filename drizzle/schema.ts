import {
  boolean,
  integer,
  index,
  uniqueIndex,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

/* =========================
   ENUMS
========================= */

export const roleEnum = pgEnum("role", [
  "user",
  "admin",
]);

export const requestStatusEnum = pgEnum("request_status", [
  "pending",
  "approved",
  "rejected",
]);

export const transactionTypeEnum = pgEnum("transaction_type", [
  "deposit",
  "withdrawal",
  "trade",
  "transfer",
  "farm_purchase",
  "farm_earning",
]);

export const transactionStatusEnum = pgEnum(
  "transaction_status",
  [
    "pending",
    "completed",
    "failed",
  ],
);

/* =========================
   USERS
========================= */

export const users = pgTable("users", {
  id: serial("id").primaryKey(),

  openId: varchar("openId", {
    length: 64,
  })
    .notNull()
    .unique(),

  name: text("name"),

  username: varchar("username", {
    length: 64,
  }).unique(),

  email: varchar("email", {
    length: 320,
  }),

  phone: varchar("phone", {
    length: 32,
  }),

  loginMethod: varchar("loginMethod", {
    length: 64,
  }),

  passwordHash: text("passwordHash"),

  role: roleEnum("role")
    .default("user")
    .notNull(),

  referralCode: varchar("referralCode", {
    length: 32,
  }).unique(),

  referredById: integer("referredById"),

  isBanned: boolean("isBanned")
    .default(false)
    .notNull(),

  withdrawalLocked: boolean("withdrawalLocked")
    .default(false)
    .notNull(),

  bannedReason: text("bannedReason"),

  bannedAt: timestamp("bannedAt"),

  createdAt: timestamp("createdAt")
    .defaultNow()
    .notNull(),

  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull(),

  lastSignedIn: timestamp("lastSignedIn")
    .defaultNow()
    .notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/* =========================
   WALLET BALANCES
========================= */

export const walletBalances = pgTable(
  "wallet_balances",
  {
    id: serial("id").primaryKey(),

    userId: integer("userId")
      .notNull(),

    currency: varchar("currency", {
      length: 16,
    }).notNull(),

    amount: numeric("amount", {
      precision: 24,
      scale: 8,
    })
      .default("0")
      .notNull(),

    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull(),
  },
);

export type WalletBalance =
  typeof walletBalances.$inferSelect;

/* =========================
   DEPOSIT REQUESTS
========================= */

export const depositRequests = pgTable(
  "deposit_requests",
  {
    id: serial("id").primaryKey(),

    userId: integer("userId")
      .notNull(),

    currency: varchar("currency", {
      length: 16,
    }).notNull(),

    amount: numeric("amount", {
      precision: 24,
      scale: 8,
    }).notNull(),

    network: varchar("network", {
      length: 32,
    }),

    paymentMethod: varchar("paymentMethod", {
      length: 64,
    }),

    status: requestStatusEnum("status")
      .default("pending")
      .notNull(),

    approvedBy: integer("approvedBy"),

    approvedAt: timestamp("approvedAt"),

    createdAt: timestamp("createdAt")
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull(),
  },
);

export type DepositRequest =
  typeof depositRequests.$inferSelect;

/* =========================
   WITHDRAWAL REQUESTS
========================= */

export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: serial("id").primaryKey(),

    userId: integer("userId")
      .notNull(),

    currency: varchar("currency", {
      length: 16,
    }).notNull(),

    amount: numeric("amount", {
      precision: 24,
      scale: 8,
    }).notNull(),

    address: text("address")
      .notNull(),

    network: varchar("network", {
      length: 32,
    }),

    status: requestStatusEnum("status")
      .default("pending")
      .notNull(),

    approvedBy: integer("approvedBy"),

    approvedAt: timestamp("approvedAt"),

    createdAt: timestamp("createdAt")
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull(),
  },
);

export type WithdrawalRequest =
  typeof withdrawalRequests.$inferSelect;

/* =========================
   TRANSACTIONS
========================= */

export const transactions = pgTable(
  "transactions",
  {
    id: serial("id").primaryKey(),

    transactionId: varchar("transactionId", {
      length: 40,
    })
      .notNull()
      .unique(),

    userId: integer("userId")
      .notNull(),

    type: transactionTypeEnum("type")
      .notNull(),

    amount: numeric("amount", {
      precision: 24,
      scale: 8,
    }).notNull(),

    currency: varchar("currency", {
      length: 16,
    }).notNull(),

    status: transactionStatusEnum(
      "status",
    ).notNull(),

    adminId: integer("adminId"),

    createdAt: timestamp("createdAt")
      .defaultNow()
      .notNull(),

    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull(),
  },
);

export type Transaction =
  typeof transactions.$inferSelect;


/* =========================
   TRADE CONTRACTS
========================= */

export const tradeContracts = pgTable(
  "trade_contracts",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    currency: varchar("currency", { length: 16 }).notNull(),
    principal: numeric("principal", { precision: 24, scale: 8 }).notNull(),
    dailyRate: numeric("dailyRate", { precision: 8, scale: 6 }).notNull(),
    durationDays: integer("durationDays").notNull(),
    totalProfitPaid: numeric("totalProfitPaid", { precision: 24, scale: 8 }).default("0").notNull(),
    payoutCount: integer("payoutCount").default(0).notNull(),
    startedAt: timestamp("startedAt").defaultNow().notNull(),
    nextPayoutAt: timestamp("nextPayoutAt").notNull(),
    endsAt: timestamp("endsAt").notNull(),
    status: varchar("status", { length: 16 }).default("active").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("trade_contracts_user_idx").on(table.userId),
    dueIdx: index("trade_contracts_due_idx").on(table.status, table.nextPayoutAt),
    activePlanUnique: uniqueIndex("trade_contracts_user_plan_active_unique").on(table.userId, table.principal).where(sql`status = 'active'`),
  }),
);

export type TradeContract = typeof tradeContracts.$inferSelect;

export const tradePayouts = pgTable(
  "trade_payouts",
  {
    id: serial("id").primaryKey(),
    contractId: integer("contractId").notNull(),
    userId: integer("userId").notNull(),
    payoutNumber: integer("payoutNumber").notNull(),
    amount: numeric("amount", { precision: 24, scale: 8 }).notNull(),
    currency: varchar("currency", { length: 16 }).notNull(),
    paidAt: timestamp("paidAt").defaultNow().notNull(),
  },
);

export type TradePayout = typeof tradePayouts.$inferSelect;

/* =========================
   REFERRAL REWARDS
========================= */

// Every time a deposit is approved, up to 3 ancestor referrers get credited
// a percentage of that deposit (level 1 = direct inviter, level 2 = their
// inviter, level 3 = that person's inviter). One row per credited level per
// deposit, so history and per-level totals can be reconstructed exactly.
export const referralRewards = pgTable(
  "referral_rewards",
  {
    id: serial("id").primaryKey(),

    referrerId: integer("referrerId")
      .notNull(),

    sourceUserId: integer("sourceUserId")
      .notNull(),

    depositRequestId: integer("depositRequestId")
      .notNull(),

    level: integer("level")
      .notNull(),

    depositAmount: numeric("depositAmount", {
      precision: 24,
      scale: 8,
    }).notNull(),

    commission: numeric("commission", {
      precision: 24,
      scale: 8,
    }).notNull(),

    currency: varchar("currency", {
      length: 16,
    }).notNull(),

    createdAt: timestamp("createdAt")
      .defaultNow()
      .notNull(),
  },
);

export type ReferralReward =
  typeof referralRewards.$inferSelect;

/* =========================
   AUDIT LOGS
========================= */

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),

    adminId: integer("adminId")
      .notNull(),

    action: varchar("action", {
      length: 80,
    }).notNull(),

    entity: varchar("entity", {
      length: 40,
    }).notNull(),

    entityId: integer("entityId")
      .notNull(),

    metadata: text("metadata"),

    createdAt: timestamp("createdAt")
      .defaultNow()
      .notNull(),
  },
);

/* =========================
   NOTIFICATIONS
========================= */

// userId = null means a broadcast notification shown to every user.
export const notifications = pgTable(
  "notifications",
  {
    id: serial("id").primaryKey(),

    userId: integer("userId"),

    title: varchar("title", {
      length: 160,
    }).notNull(),

    message: text("message").notNull(),

    sentBy: integer("sentBy"),

    createdAt: timestamp("createdAt")
      .defaultNow()
      .notNull(),
  },
);

export type Notification =
  typeof notifications.$inferSelect;

/* =========================
   NOTIFICATION READS
========================= */

// One row per (user, notification) once that user has read it. Kept
// separate from `notifications` itself so a single broadcast row can be
// read/unread independently per user.
export const notificationReads = pgTable(
  "notification_reads",
  {
    id: serial("id").primaryKey(),

    notificationId: integer("notificationId")
      .notNull(),

    userId: integer("userId")
      .notNull(),

    readAt: timestamp("readAt")
      .defaultNow()
      .notNull(),
  },
);

export type NotificationRead =
  typeof notificationReads.$inferSelect;


/* =========================
   FARM GAME
========================= */

export const farmAnimalCatalog = pgTable(
  "farm_animal_catalog",
  {
    id: serial("id").primaryKey(),
    animalKey: varchar("animalKey", { length: 48 }).notNull().unique(),
    animalType: varchar("animalType", { length: 24 }).notNull(),
    tier: integer("tier").notNull(),
    displayName: varchar("displayName", { length: 100 }).notNull(),
    productType: varchar("productType", { length: 48 }).notNull(),
    productName: varchar("productName", { length: 100 }).notNull(),
    price: numeric("price", { precision: 24, scale: 8 }).notNull(),
    dailyRate: numeric("dailyRate", { precision: 8, scale: 6 }).default("0.035000").notNull(),
    active: boolean("active").default(true).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  },
  (table) => ({ typeIdx: index("farm_catalog_type_idx").on(table.animalType, table.tier) }),
);

export const farmAnimals = pgTable(
  "farm_animals",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    catalogId: integer("catalogId").notNull(),
    animalKey: varchar("animalKey", { length: 48 }).notNull(),
    animalType: varchar("animalType", { length: 24 }).notNull(),
    displayName: varchar("displayName", { length: 100 }).notNull(),
    productType: varchar("productType", { length: 48 }).notNull(),
    productName: varchar("productName", { length: 100 }).notNull(),
    purchasePrice: numeric("purchasePrice", { precision: 24, scale: 8 }).notNull(),
    dailyRate: numeric("dailyRate", { precision: 8, scale: 6 }).notNull(),
    purchasedAt: timestamp("purchasedAt").defaultNow().notNull(),
    nextProductionAt: timestamp("nextProductionAt").notNull(),
    active: boolean("active").default(true).notNull(),
    /** آخر إطعام — إن مرّت 10 ساعات دون إطعام يمرض الحيوان */
    lastFedAt: timestamp("lastFedAt"),
    /** تاريخ المرض — null = سليم */
    sickAt: timestamp("sickAt"),
  },
  (table) => ({ userIdx: index("farm_animals_user_idx").on(table.userId), dueIdx: index("farm_animals_due_idx").on(table.active, table.nextProductionAt) }),
);

/** مخزون المحاصيل (قمح، ذرة، …) المستخدم لإطعام الحيوانات */
export const farmCropStock = pgTable(
  "farm_crop_stock",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    cropType: varchar("cropType", { length: 32 }).notNull(),
    quantity: integer("quantity").default(0).notNull(),
  },
  (table) => ({ userCropUnique: uniqueIndex("farm_crop_stock_user_crop").on(table.userId, table.cropType) }),
);

/** حقول الزراعة: دورة 10 ساعات من الزراعة حتى الحصاد */
export const farmCropFields = pgTable(
  "farm_crop_fields",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    cropType: varchar("cropType", { length: 32 }).notNull(),
    plantedAt: timestamp("plantedAt"),
    readyAt: timestamp("readyAt"),
  },
  (table) => ({ userCropUnique: uniqueIndex("farm_crop_fields_user_crop").on(table.userId, table.cropType) }),
);

/** منح علاج: صديق مدعو اشترى أول حيوان → يُعالج مرضى المدعِي مرة واحدة */
export const farmCureGrants = pgTable(
  "farm_cure_grants",
  {
    userId: integer("userId").notNull(),
    sourceUserId: integer("sourceUserId").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({ pk: primaryKey({ columns: [table.userId, table.sourceUserId] }) }),
);

export const farmProductions = pgTable(
  "farm_productions",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    animalId: integer("animalId").notNull(),
    productType: varchar("productType", { length: 48 }).notNull(),
    productName: varchar("productName", { length: 100 }).notNull(),
    amount: numeric("amount", { precision: 24, scale: 8 }).notNull(),
    producedAt: timestamp("producedAt").defaultNow().notNull(),
    collectedAt: timestamp("collectedAt"),
    /** تاريخ البيع من المخزن — null يعني المنتج ما زال في المخزن */
    soldAt: timestamp("soldAt"),
  },
  (table) => ({ userIdx: index("farm_productions_user_idx").on(table.userId), pendingIdx: index("farm_productions_pending_idx").on(table.animalId, table.collectedAt), pendingAnimalUnique: uniqueIndex("farm_one_pending_product_per_animal").on(table.animalId).where(sql`${table.collectedAt} IS NULL`) }),
);

/* =========================
   LUCKY WHEEL (عجلة الحظ)
   الجداول تُنشأ أيضاً تلقائياً عبر ensureWheelSchema في server/wheel-core.ts
========================= */

export const wheelSpinBalances = pgTable("wheel_spin_balances", {
  userId: integer("userId").primaryKey(),
  spins: integer("spins").default(0).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
});

// كل دورة مجانية مُنحت: إحالة (sourceRef = معرّف الصديق) أو صندوق هدية (sourceRef = معرّف الدوران).
// الفهرس الفريد على (source, sourceRef) يضمن دورة واحدة فقط لكل صديق.
export const wheelSpinGrants = pgTable(
  "wheel_spin_grants",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    source: varchar("source", { length: 24 }).notNull(),
    sourceRef: varchar("sourceRef", { length: 64 }).notNull(),
    spins: integer("spins").default(1).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => ({
    sourceUnique: uniqueIndex("wheel_grants_source_unique").on(t.source, t.sourceRef),
    userIdx: index("wheel_grants_user_idx").on(t.userId, t.createdAt),
  }),
);

export const wheelSpins = pgTable(
  "wheel_spins",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    requestId: varchar("requestId", { length: 64 }).notNull(),
    prizeKey: varchar("prizeKey", { length: 24 }).notNull(),
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    seenAt: timestamp("seenAt"),
  },
  (t) => ({
    requestUnique: uniqueIndex("wheel_spins_request_unique").on(t.userId, t.requestId),
    userIdx: index("wheel_spins_user_idx").on(t.userId, t.createdAt),
  }),
);
