ALTER TYPE transaction_type ADD VALUE IF NOT EXISTS 'farm_purchase';
ALTER TYPE transaction_type ADD VALUE IF NOT EXISTS 'farm_earning';

CREATE TABLE IF NOT EXISTS farm_animal_catalog (
  id SERIAL PRIMARY KEY,
  "animalKey" VARCHAR(48) NOT NULL UNIQUE,
  "animalType" VARCHAR(24) NOT NULL,
  tier INTEGER NOT NULL,
  "displayName" VARCHAR(100) NOT NULL,
  "productType" VARCHAR(48) NOT NULL,
  "productName" VARCHAR(100) NOT NULL,
  price NUMERIC(24,8) NOT NULL,
  "dailyRate" NUMERIC(8,6) NOT NULL DEFAULT 0.035000,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS farm_catalog_type_idx ON farm_animal_catalog ("animalType", tier);

CREATE TABLE IF NOT EXISTS farm_animals (
  id SERIAL PRIMARY KEY,
  "userId" INTEGER NOT NULL,
  "catalogId" INTEGER NOT NULL,
  "animalKey" VARCHAR(48) NOT NULL,
  "animalType" VARCHAR(24) NOT NULL,
  "displayName" VARCHAR(100) NOT NULL,
  "productType" VARCHAR(48) NOT NULL,
  "productName" VARCHAR(100) NOT NULL,
  "purchasePrice" NUMERIC(24,8) NOT NULL,
  "dailyRate" NUMERIC(8,6) NOT NULL,
  "purchasedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "nextProductionAt" TIMESTAMP NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS farm_animals_user_idx ON farm_animals ("userId");
CREATE INDEX IF NOT EXISTS farm_animals_due_idx ON farm_animals (active, "nextProductionAt");

CREATE TABLE IF NOT EXISTS farm_productions (
  id SERIAL PRIMARY KEY,
  "userId" INTEGER NOT NULL,
  "animalId" INTEGER NOT NULL,
  "productType" VARCHAR(48) NOT NULL,
  "productName" VARCHAR(100) NOT NULL,
  amount NUMERIC(24,8) NOT NULL,
  "producedAt" TIMESTAMP NOT NULL DEFAULT NOW(),
  "collectedAt" TIMESTAMP
);
CREATE INDEX IF NOT EXISTS farm_productions_user_idx ON farm_productions ("userId");
CREATE INDEX IF NOT EXISTS farm_productions_pending_idx ON farm_productions ("animalId", "collectedAt");
CREATE UNIQUE INDEX IF NOT EXISTS farm_one_pending_product_per_animal ON farm_productions ("animalId") WHERE "collectedAt" IS NULL;

INSERT INTO farm_animal_catalog ("animalKey", "animalType", tier, "displayName", "productType", "productName", price, "dailyRate") VALUES
('chicken_1','chicken',1,'الدجاجة الأولى','egg','بيضة',50,0.035),
('chicken_2','chicken',2,'الدجاجة الثانية','egg','بيضة',75,0.035),
('sheep_1','sheep',1,'الغنمة الأولى','sheep_milk','حليب الأغنام',100,0.035),
('sheep_2','sheep',2,'الغنمة الثانية','sheep_milk','حليب الأغنام',150,0.035),
('goat_1','goat',1,'الماعز الأول','goat_milk','حليب الماعز',200,0.035),
('goat_2','goat',2,'الماعز الثاني','goat_milk','حليب الماعز',250,0.035),
('bee_1','bee',1,'خلية النحل الأولى','honey','العسل',300,0.035),
('bee_2','bee',2,'خلية النحل الثانية','honey','العسل',450,0.035),
('cow_1','cow',1,'البقرة الأولى','cow_milk','حليب الأبقار',600,0.035),
('cow_2','cow',2,'البقرة الثانية','cow_milk','حليب الأبقار',1000,0.035),
('pig_1','pig',1,'الخنزير الأول','pig_product','منتج الخنزير',1500,0.035),
('pig_2','pig',2,'الخنزير الثاني','pig_product','منتج الخنزير',2000,0.035)
ON CONFLICT ("animalKey") DO NOTHING;
