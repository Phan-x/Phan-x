-- جداول جديدة فقط (لا تعديل على الجداول القائمة). يُنفَّذ أيضاً تلقائياً عبر ensureWalletSchema في server/wallet.ts.
CREATE TABLE IF NOT EXISTS wallet_conversions (
  id SERIAL PRIMARY KEY, "userId" INTEGER NOT NULL, direction VARCHAR(24) NOT NULL,
  "fromCurrency" VARCHAR(16) NOT NULL, "fromAmount" NUMERIC(24,8) NOT NULL,
  "toCurrency" VARCHAR(16) NOT NULL, "toAmount" NUMERIC(24,8) NOT NULL,
  fee NUMERIC(24,8) NOT NULL DEFAULT 0, rate NUMERIC(24,8) NOT NULL,
  "idempotencyKey" VARCHAR(64) NOT NULL, status VARCHAR(16) NOT NULL DEFAULT 'completed',
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW());
CREATE UNIQUE INDEX IF NOT EXISTS wallet_conv_idem_unique ON wallet_conversions ("userId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS wallet_conv_user_idx ON wallet_conversions ("userId", "createdAt");
CREATE TABLE IF NOT EXISTS deposit_txids (
  "depositRequestId" INTEGER PRIMARY KEY, "userId" INTEGER NOT NULL,
  network VARCHAR(32) NOT NULL, txid VARCHAR(128) NOT NULL, "createdAt" TIMESTAMP NOT NULL DEFAULT NOW());
CREATE UNIQUE INDEX IF NOT EXISTS deposit_txids_unique ON deposit_txids (network, lower(txid));
