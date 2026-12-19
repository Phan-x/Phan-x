-- عملات المزرعة: 1 USDT = 100 عملة. تُضرب أسعار الكتالوج مرة واحدة فقط.
CREATE TABLE IF NOT EXISTS app_settings (key text PRIMARY KEY, value text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM app_settings WHERE key = 'farm_coin_scale_v1') THEN
    UPDATE farm_animal_catalog SET price = price * 100, "updatedAt" = NOW();
    INSERT INTO app_settings (key, value, updated_at) VALUES ('farm_coin_scale_v1', 'done', NOW());
  END IF;
END $$;
