CREATE TABLE IF NOT EXISTS farm_balances (
  id serial PRIMARY KEY,
  "userId" integer NOT NULL UNIQUE,
  amount numeric(24,8) NOT NULL DEFAULT 0,
  "updatedAt" timestamp NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS farm_animals (
  id serial PRIMARY KEY,
  "userId" integer NOT NULL,
  "animalKey" varchar(40) NOT NULL,
  "animalName" varchar(80) NOT NULL,
  "purchasePrice" numeric(24,8) NOT NULL,
  "dailyRate" numeric(8,6) NOT NULL DEFAULT 0.035,
  "dailyReward" numeric(24,8) NOT NULL,
  "purchasedAt" timestamp NOT NULL DEFAULT now(),
  "nextProductionAt" timestamp NOT NULL,
  "lastClaimedAt" timestamp,
  status varchar(16) NOT NULL DEFAULT 'active'
);
CREATE INDEX IF NOT EXISTS farm_animals_user_idx ON farm_animals("userId");
CREATE INDEX IF NOT EXISTS farm_animals_due_idx ON farm_animals(status, "nextProductionAt");
CREATE TABLE IF NOT EXISTS farm_ledger (
  id serial PRIMARY KEY,
  "userId" integer NOT NULL,
  "animalId" integer,
  kind varchar(32) NOT NULL,
  amount numeric(24,8) NOT NULL,
  description text,
  "createdAt" timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS farm_ledger_user_idx ON farm_ledger("userId", "createdAt");
