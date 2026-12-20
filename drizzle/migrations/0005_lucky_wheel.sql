-- جداول جديدة فقط (لا تعديل على الجداول القائمة). تُنشأ أيضاً تلقائياً عبر ensureWheelSchema في server/wheel-core.ts.
CREATE TABLE IF NOT EXISTS wheel_spin_balances ("userId" INTEGER PRIMARY KEY, spins INTEGER NOT NULL DEFAULT 0 CHECK (spins >= 0), "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW());
CREATE TABLE IF NOT EXISTS wheel_spin_grants (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, source VARCHAR(24) NOT NULL, "sourceRef" VARCHAR(64) NOT NULL, spins INTEGER NOT NULL DEFAULT 1, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW());
CREATE UNIQUE INDEX IF NOT EXISTS wheel_grants_source_unique ON wheel_spin_grants (source, "sourceRef");
CREATE INDEX IF NOT EXISTS wheel_grants_user_idx ON wheel_spin_grants ("userId", "createdAt");
CREATE TABLE IF NOT EXISTS wheel_spins (id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, "requestId" VARCHAR(64) NOT NULL, "prizeKey" VARCHAR(24) NOT NULL, quantity INTEGER NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(), "seenAt" TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS wheel_spins_request_unique ON wheel_spins ("userId", "requestId");
CREATE INDEX IF NOT EXISTS wheel_spins_user_idx ON wheel_spins ("userId", "createdAt");
