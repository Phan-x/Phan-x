-- نظام المزرعة: كتالوج أنواع الحيوانات + الحيوانات المملوكة + سجل الجمع
-- طبّق هذا الملف مرة واحدة في Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS "farm_animal_types" (
  "id" serial PRIMARY KEY,
  "key" varchar(40) NOT NULL UNIQUE,
  "name" varchar(80) NOT NULL,
  "category" varchar(24) NOT NULL,
  "productName" varchar(40) NOT NULL,
  "price" numeric(24,8) NOT NULL,
  "dailyRate" numeric(8,6) NOT NULL DEFAULT 0.035000,
  "productionHours" integer NOT NULL DEFAULT 24,
  "active" boolean NOT NULL DEFAULT true,
  "sortOrder" integer NOT NULL DEFAULT 0,
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "farm_animals" (
  "id" serial PRIMARY KEY,
  "userId" integer NOT NULL,
  "typeId" integer NOT NULL,
  "purchasePrice" numeric(24,8) NOT NULL,
  "dailyRate" numeric(8,6) NOT NULL,
  "productionHours" integer NOT NULL DEFAULT 24,
  "purchasedAt" timestamp NOT NULL DEFAULT now(),
  "nextProductAt" timestamp NOT NULL,
  "status" varchar(16) NOT NULL DEFAULT 'active',
  "createdAt" timestamp NOT NULL DEFAULT now(),
  "updatedAt" timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "farm_animals_user_idx" ON "farm_animals" ("userId");
CREATE INDEX IF NOT EXISTS "farm_animals_due_idx" ON "farm_animals" ("userId", "nextProductAt");

CREATE TABLE IF NOT EXISTS "farm_collections" (
  "id" serial PRIMARY KEY,
  "animalId" integer NOT NULL,
  "userId" integer NOT NULL,
  "typeId" integer NOT NULL,
  "productName" varchar(40) NOT NULL,
  "amount" numeric(24,8) NOT NULL,
  "currency" varchar(16) NOT NULL DEFAULT 'USDT',
  "collectedAt" timestamp NOT NULL DEFAULT now()
);

-- كتالوج الحيوانات الـ12 (الأسعار والأرباح كما في المتطلبات: 3.5% يومياً)
INSERT INTO "farm_animal_types" ("key","name","category","productName","price","dailyRate","sortOrder") VALUES
  ('chicken_1', 'الدجاجة الأولى', 'chicken', 'بيضة', 50,   0.035, 1),
  ('chicken_2', 'الدجاجة الثانية', 'chicken', 'بيضة', 75,   0.035, 2),
  ('sheep_1',   'الغنمة الأولى',   'sheep',   'حليب',  100,  0.035, 3),
  ('sheep_2',   'الغنمة الثانية',  'sheep',   'حليب',  150,  0.035, 4),
  ('goat_1',    'الماعز الأول',    'goat',    'حليب',  200,  0.035, 5),
  ('goat_2',    'الماعز الثاني',   'goat',    'حليب',  250,  0.035, 6),
  ('bee_1',     'خلية النحل الأولى','bee',    'عسل',   300,  0.035, 7),
  ('bee_2',     'خلية النحل الثانية','bee',   'عسل',   450,  0.035, 8),
  ('cow_1',     'البقرة الأولى',   'cow',     'حليب',  600,  0.035, 9),
  ('cow_2',     'البقرة الثانية',  'cow',     'حليب',  1000, 0.035, 10),
  ('pig_1',     'الخنزير الأول',   'pig',     'منتج',  1500, 0.035, 11),
  ('pig_2',     'الخنزير الثاني',  'pig',     'منتج',  2000, 0.035, 12)
ON CONFLICT ("key") DO NOTHING;
