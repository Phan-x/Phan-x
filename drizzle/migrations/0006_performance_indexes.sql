-- شغّل كل سطر منفرداً (CONCURRENTLY لا يعمل داخل معاملة). لا يغيّر أي بيانات.
CREATE INDEX CONCURRENTLY IF NOT EXISTS users_referred_by_idx ON users ("referredById");
CREATE INDEX CONCURRENTLY IF NOT EXISTS users_created_idx ON users ("createdAt" DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS transactions_user_created_idx ON transactions ("userId", "createdAt" DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS deposits_user_created_idx ON deposit_requests ("userId", "createdAt" DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS withdrawals_user_created_idx ON withdrawal_requests ("userId", "createdAt" DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS notifications_user_created_idx ON notifications ("userId", "createdAt" DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS notification_reads_user_idx ON notification_reads ("userId", "notificationId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS referral_rewards_referrer_idx ON referral_rewards ("referrerId", level);
CREATE INDEX CONCURRENTLY IF NOT EXISTS wallet_balances_user_currency_idx ON wallet_balances ("userId", currency);
