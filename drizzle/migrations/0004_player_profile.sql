-- ملف اللاعب (الاسم المستعار + الصورة). إضافة فقط: لا تعديل ولا حذف لأي جدول موجود.
CREATE TABLE IF NOT EXISTS player_profiles (
  "userId" INTEGER PRIMARY KEY,
  nickname VARCHAR(48),
  "avatarKey" VARCHAR(16) NOT NULL DEFAULT 'boy',
  "avatarData" TEXT,
  "updatedAt" TIMESTAMP NOT NULL DEFAULT NOW()
);
